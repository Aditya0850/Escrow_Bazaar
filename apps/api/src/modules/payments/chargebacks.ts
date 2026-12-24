/**
 * Chargeback / Stripe Dispute Management
 *
 * Synchronizes Stripe charge.dispute.* lifecycle events with internal Payment,
 * Deal, Payout, Dispute, and LedgerEntry records, and supports admin evidence
 * submission for chargeback representment.
 */

import Stripe from 'stripe';
import { prisma } from '../../shared/infrastructure/database';
import { extractStripeId, getStripeClient } from './stripe-client';
import { appendLedgerEntry } from './ledger';

const EVIDENCE_BUFFER_HOURS = 48;

async function findPaymentForDispute(dispute: Stripe.Dispute) {
  const paymentIntentId = extractStripeId(dispute.payment_intent);
  const chargeId = extractStripeId(dispute.charge);

  if (paymentIntentId) {
    const byPi = await prisma.payment.findFirst({
      where: { provider: 'STRIPE', providerPaymentId: paymentIntentId },
      include: { deal: { include: { agreements: { orderBy: { version: 'desc' }, take: 1 }, evidence: true } } },
    });
    if (byPi) return byPi;
  }

  if (chargeId) {
    const byCharge = await prisma.payment.findFirst({
      where: { provider: 'STRIPE', stripeChargeId: chargeId },
      include: { deal: { include: { agreements: { orderBy: { version: 'desc' }, take: 1 }, evidence: true } } },
    });
    if (byCharge) return byCharge;
  }

  return null;
}

function computeEvidenceDeadline(dueByUnix: number | null | undefined): Date {
  if (!dueByUnix) {
    return new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  }
  const dueDate = new Date(dueByUnix * 1000);
  const buffered = new Date(dueDate.getTime() - EVIDENCE_BUFFER_HOURS * 60 * 60 * 1000);
  return buffered > new Date() ? buffered : dueDate;
}

export async function handleDisputeCreated(dispute: Stripe.Dispute): Promise<void> {
  const payment = await findPaymentForDispute(dispute);
  if (!payment) {
    console.warn(`[chargebacks] Payment not found for Stripe dispute ${dispute.id}`);
    return;
  }

  const dueBy = dispute.evidence_details?.due_by
    ? new Date(dispute.evidence_details.due_by * 1000)
    : null;
  const evidenceDeadline = computeEvidenceDeadline(dispute.evidence_details?.due_by);
  const chargebackAmount = BigInt(dispute.amount);

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        state: 'DISPUTED',
        stripeChargeId: payment.stripeChargeId ?? extractStripeId(dispute.charge),
      },
    });

    await tx.deal.update({
      where: { id: payment.dealId },
      data: { state: 'DISPUTED' },
    });

    // Freeze any pending or scheduled seller payouts while chargeback is active.
    await tx.payout.updateMany({
      where: {
        paymentId: payment.id,
        state: { in: ['PENDING', 'SCHEDULED'] },
      },
      data: { state: 'FROZEN' },
    });

    // Dispute has @unique([dealId]), so upsert cleanly.
    await tx.dispute.upsert({
      where: { dealId: payment.dealId },
      create: {
        dealId: payment.dealId,
        openedBy: payment.deal.buyerId,
        reasonCategory: 'CHARGEBACK',
        reasonDescription: `Stripe chargeback opened (${dispute.reason}): ${dispute.id}`,
        state: 'OPEN',
        evidenceDeadline,
        providerDisputeId: dispute.id,
        chargebackStatus: dispute.status,
        chargebackDueBy: dueBy,
      },
      update: {
        providerDisputeId: dispute.id,
        chargebackStatus: dispute.status,
        chargebackDueBy: dueBy,
        evidenceDeadline,
        state: 'OPEN',
      },
    });

    await appendLedgerEntry(tx, {
      dealId: payment.dealId,
      paymentId: payment.id,
      entryType: 'CHARGEBACK',
      amountCents: -chargebackAmount,
      currency: dispute.currency.toUpperCase(),
      description: `Chargeback opened: ${dispute.id} (${dispute.reason})`,
      metadata: {
        stripeDisputeId: dispute.id,
        reason: dispute.reason,
        status: dispute.status,
      },
    });

    await tx.dealTimelineEvent.create({
      data: {
        dealId: payment.dealId,
        eventType: 'CHARGEBACK_OPENED',
        eventData: {
          stripeDisputeId: dispute.id,
          reason: dispute.reason,
          amountCents: chargebackAmount.toString(),
          dueBy: dueBy?.toISOString() ?? null,
        },
      },
    });
  });

  // Notify buyer & seller best-effort (never fail webhook on notification error)
  try {
    await prisma.notification.createMany({
      data: [payment.deal.buyerId, payment.deal.sellerId].map((userId) => ({
        userId,
        type: 'CHARGEBACK_OPENED',
        title: 'Chargeback Opened',
        body: `A payment dispute (${dispute.reason}) was opened for your deal. Payouts are temporarily frozen while under review.`,
        dataJson: { dealId: payment.dealId, stripeDisputeId: dispute.id },
      })),
    });
  } catch (err) {
    console.warn('[chargebacks] Failed to create chargeback notifications:', err);
  }
}

export async function handleDisputeUpdated(dispute: Stripe.Dispute): Promise<void> {
  const existing = await prisma.dispute.findUnique({
    where: { providerDisputeId: dispute.id },
  });

  if (!existing) {
    // Out-of-order webhook: treat as creation if not yet recorded.
    await handleDisputeCreated(dispute);
    return;
  }

  const dueBy = dispute.evidence_details?.due_by
    ? new Date(dispute.evidence_details.due_by * 1000)
    : existing.chargebackDueBy;

  await prisma.dispute.update({
    where: { id: existing.id },
    data: {
      chargebackStatus: dispute.status,
      chargebackDueBy: dueBy,
      state: dispute.status === 'under_review' ? 'UNDER_REVIEW' : existing.state,
    },
  });
}

export async function handleDisputeClosed(dispute: Stripe.Dispute): Promise<void> {
  const payment = await findPaymentForDispute(dispute);
  if (!payment) {
    console.warn(`[chargebacks] Payment not found for closed dispute ${dispute.id}`);
    return;
  }

  const won = dispute.status === 'won' || dispute.status === 'warning_closed';
  const lost = dispute.status === 'lost';
  const chargebackAmount = BigInt(dispute.amount);

  await prisma.$transaction(async (tx) => {
    if (won) {
      const restoredPaymentState = payment.releasedAt
        ? 'RELEASED'
        : payment.capturedAt
          ? 'CAPTURED'
          : 'AUTHORIZED';

      await tx.payment.update({
        where: { id: payment.id },
        data: { state: restoredPaymentState },
      });

      await tx.payout.updateMany({
        where: { paymentId: payment.id, state: 'FROZEN' },
        data: { state: 'SCHEDULED' },
      });

      await tx.deal.update({
        where: { id: payment.dealId },
        data: { state: payment.releasedAt ? 'RELEASED' : 'RESOLVED' },
      });

      await appendLedgerEntry(tx, {
        dealId: payment.dealId,
        paymentId: payment.id,
        entryType: 'ADJUSTMENT',
        amountCents: chargebackAmount,
        currency: dispute.currency.toUpperCase(),
        description: `Chargeback won (reversed hold): ${dispute.id}`,
        metadata: { stripeDisputeId: dispute.id, status: dispute.status },
      });
    } else if (lost) {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          state: 'REFUNDED',
          refundedAt: new Date(),
          refundedAmountCents: payment.amountCents,
        },
      });

      await tx.payout.updateMany({
        where: { paymentId: payment.id, state: { in: ['FROZEN', 'PENDING', 'SCHEDULED'] } },
        data: { state: 'CANCELLED', failureReason: `Chargeback lost: ${dispute.id}` },
      });

      await tx.deal.update({
        where: { id: payment.dealId },
        data: { state: 'REFUNDED' },
      });
    }

    await tx.dispute.updateMany({
      where: { providerDisputeId: dispute.id },
      data: {
        chargebackStatus: dispute.status,
        state: 'FINAL',
        decision: won ? 'FULL_RELEASE' : lost ? 'FULL_REFUND' : 'NO_ACTION',
        decisionRationale: `Stripe chargeback closed with status: ${dispute.status}`,
        decidedAt: new Date(),
      },
    });

    await tx.dealTimelineEvent.create({
      data: {
        dealId: payment.dealId,
        eventType: won ? 'CHARGEBACK_WON' : lost ? 'CHARGEBACK_LOST' : 'CHARGEBACK_CLOSED',
        eventData: {
          stripeDisputeId: dispute.id,
          status: dispute.status,
        },
      },
    });
  });
}

/**
 * Builds representment evidence from the deal room and submits it to Stripe.
 */
export async function submitChargebackEvidence(params: {
  disputeId: string;
  adminId: string;
  evidenceOverrides?: Partial<Stripe.DisputeUpdateParams.Evidence>;
  submit?: boolean;
}) {
  const stripe = getStripeClient();

  const dispute = await prisma.dispute.findUnique({
    where: { id: params.disputeId },
    include: {
      deal: {
        include: {
          buyer: { select: { email: true, displayName: true } },
          seller: { select: { email: true, displayName: true } },
          agreements: { orderBy: { version: 'desc' }, take: 1 },
          evidence: { orderBy: { submittedAt: 'asc' } },
        },
      },
    },
  });

  if (!dispute || !dispute.providerDisputeId) {
    throw new Error('Stripe chargeback dispute not found');
  }

  const latestAgreement = dispute.deal.agreements[0];
  const deliveryNotes = dispute.deal.evidence
    .filter((e) => e.party === 'SELLER' && e.text)
    .map((e) => `[${e.submittedAt.toISOString()}] ${e.text}`)
    .join('\n');

  const autoEvidence: Stripe.DisputeUpdateParams.Evidence = {
    customer_email_address: dispute.deal.buyer.email,
    customer_name: dispute.deal.buyer.displayName ?? undefined,
    product_description: latestAgreement
      ? `Escrow agreement v${latestAgreement.version} (SHA-256: ${latestAgreement.contentHash})`
      : `Escrow deal ${dispute.dealId}`,
    service_documentation: deliveryNotes || undefined,
    uncategorized_text: `Deal ID: ${dispute.dealId}. Buyer accepted: ${latestAgreement?.buyerAccepted ?? false}. Seller accepted: ${latestAgreement?.sellerAccepted ?? false}.`,
    ...params.evidenceOverrides,
  };

  const updated = await stripe.disputes.update(dispute.providerDisputeId, {
    evidence: autoEvidence,
    submit: params.submit ?? true,
  });

  await prisma.dispute.update({
    where: { id: dispute.id },
    data: {
      chargebackStatus: updated.status,
      state: 'UNDER_REVIEW',
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: params.adminId,
      action: 'CHARGEBACK_EVIDENCE_SUBMITTED',
      resource: 'DISPUTE',
      resourceId: dispute.id,
      metadata: {
        providerDisputeId: dispute.providerDisputeId,
        submitted: params.submit ?? true,
        status: updated.status,
      },
    },
  });

  return {
    stripeDisputeId: updated.id,
    status: updated.status,
    submissionCount: updated.evidence_details?.submission_count ?? 0,
  };
}

export async function listChargebacks(params: { limit?: number; cursor?: string }) {
  const limit = params.limit ?? 20;
  const items = await prisma.dispute.findMany({
    where: {
      OR: [{ reasonCategory: 'CHARGEBACK' }, { providerDisputeId: { not: null } }],
    },
    take: limit + 1,
    cursor: params.cursor ? { id: params.cursor } : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      deal: {
        select: {
          id: true,
          state: true,
          amountCents: true,
          currency: true,
          buyer: { select: { id: true, email: true } },
          seller: { select: { id: true, email: true } },
        },
      },
    },
  });

  let nextCursor: string | undefined;
  if (items.length > limit) {
    nextCursor = items.pop()!.id;
  }

  return {
    items: items.map((d) => ({
      id: d.id,
      dealId: d.dealId,
      providerDisputeId: d.providerDisputeId,
      chargebackStatus: d.chargebackStatus,
      chargebackDueBy: d.chargebackDueBy,
      evidenceDeadline: d.evidenceDeadline,
      state: d.state,
      deal: {
        ...d.deal,
        amountCents: d.deal.amountCents.toString(),
      },
      createdAt: d.createdAt,
    })),
    nextCursor,
  };
}
