/**
 * Stripe Webhook Processor
 *
 * Provides:
 * - Event-ID deduplication via WebhookEvent table
 * - Retry attempt tracking & DEAD_LETTER transition after MAX_WEBHOOK_ATTEMPTS
 * - Monotonic state transitions (late events never downgrade RELEASED/REFUNDED)
 * - Correct manual-capture escrow lifecycle (amount_capturable_updated vs succeeded)
 * - Absolute charge.amount_refunded handling (prevents partial-refund double-counting)
 * - Charge ID -> PaymentIntent resolution for transfer.created
 */

import Stripe from 'stripe';
import { PaymentState, Prisma, StripeAccountStatus } from '../../generated/prisma';
import { prisma } from '../../shared/infrastructure/database';
import { extractStripeId, getStripeClient } from './stripe-client';
import { appendLedgerEntry } from './ledger';
import {
  handleDisputeClosed,
  handleDisputeCreated,
  handleDisputeUpdated,
} from './chargebacks';

export const MAX_WEBHOOK_ATTEMPTS = 5;

const TERMINAL_OR_POST_CAPTURE_STATES: ReadonlySet<PaymentState> = new Set([
  'RELEASED',
  'SETTLED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'DISPUTED',
]);

/**
 * Derives accurate Connect account status from Stripe's flags & requirements.
 */
export function deriveStripeAccountStatus(account: Stripe.Account): StripeAccountStatus {
  const disabledReason = account.requirements?.disabled_reason ?? null;
  if (disabledReason?.startsWith('rejected.')) {
    return 'REJECTED';
  }
  if (account.details_submitted && account.charges_enabled && account.payouts_enabled) {
    return 'ACTIVE';
  }
  if (account.details_submitted) {
    return 'RESTRICTED';
  }
  return 'PENDING';
}

export async function handleStripeWebhookEvent(
  event: Stripe.Event
): Promise<{ received: true; duplicate?: boolean; eventId: string }> {
  // Claim event row atomically for deduplication & retry tracking.
  let record = await prisma.webhookEvent.findUnique({
    where: { eventId: event.id },
  });

  if (record?.status === 'PROCESSED' || record?.status === 'DEAD_LETTER') {
    return { received: true, duplicate: true, eventId: event.id };
  }

  if (!record) {
    try {
      record = await prisma.webhookEvent.create({
        data: {
          provider: 'STRIPE',
          eventId: event.id,
          eventType: event.type,
          payload: event as unknown as Prisma.InputJsonValue,
          status: 'PROCESSING',
          attempts: 1,
        },
      });
    } catch (err: unknown) {
      // Concurrent delivery of the same event ID: re-read and bail if already processed.
      const code = (err as { code?: string })?.code;
      if (code === 'P2002') {
        const existing = await prisma.webhookEvent.findUnique({ where: { eventId: event.id } });
        if (existing?.status === 'PROCESSED' || existing?.status === 'PROCESSING') {
          return { received: true, duplicate: true, eventId: event.id };
        }
        record = existing;
      } else {
        throw err;
      }
    }
  } else {
    record = await prisma.webhookEvent.update({
      where: { id: record.id },
      data: {
        status: 'PROCESSING',
        attempts: { increment: 1 },
      },
    });
  }

  try {
    await dispatchEvent(event);

    if (record) {
      await prisma.webhookEvent.update({
        where: { id: record.id },
        data: {
          status: 'PROCESSED',
          processedAt: new Date(),
          lastError: null,
        },
      });
    }

    return { received: true, eventId: event.id };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown webhook error';
    if (record) {
      const nextStatus = record.attempts >= MAX_WEBHOOK_ATTEMPTS ? 'DEAD_LETTER' : 'FAILED';
      await prisma.webhookEvent.update({
        where: { id: record.id },
        data: {
          status: nextStatus,
          lastError: message,
        },
      });
      if (nextStatus === 'DEAD_LETTER') {
        console.error(`[webhooks] Event ${event.id} (${event.type}) moved to DEAD_LETTER: ${message}`);
      }
    }
    throw err;
  }
}

async function dispatchEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'payment_intent.amount_capturable_updated':
      await handleAmountCapturableUpdated(event.data.object as Stripe.PaymentIntent);
      break;
    case 'payment_intent.succeeded':
      await handlePaymentSucceeded(event.data.object as Stripe.PaymentIntent);
      break;
    case 'payment_intent.payment_failed':
      await handlePaymentFailed(event.data.object as Stripe.PaymentIntent);
      break;
    case 'payment_intent.canceled':
      await handlePaymentCanceled(event.data.object as Stripe.PaymentIntent);
      break;
    case 'charge.refunded':
      await handleChargeRefunded(event.data.object as Stripe.Charge);
      break;
    case 'charge.dispute.created':
      await handleDisputeCreated(event.data.object as Stripe.Dispute);
      break;
    case 'charge.dispute.updated':
      await handleDisputeUpdated(event.data.object as Stripe.Dispute);
      break;
    case 'charge.dispute.closed':
      await handleDisputeClosed(event.data.object as Stripe.Dispute);
      break;
    case 'account.updated':
      await handleAccountUpdated(event.data.object as Stripe.Account);
      break;
    case 'transfer.created':
      await handleTransferCreated(event.data.object as Stripe.Transfer);
      break;
    case 'transfer.reversed':
      await handleTransferReversed(event.data.object as Stripe.Transfer);
      break;
    case 'payout.paid':
      await handlePayoutPaid(event.data.object as Stripe.Payout);
      break;
    case 'payout.failed':
      await handlePayoutFailed(event.data.object as Stripe.Payout);
      break;
    case 'radar.early_fraud_warning.created':
      await handleEarlyFraudWarning(event.data.object as Stripe.Radar.EarlyFraudWarning);
      break;
    default:
      // Unhandled event types are acknowledged cleanly.
      break;
  }
}

/**
 * Manual-capture escrow hold confirmed by buyer (funds reserved, NOT yet captured).
 */
async function handleAmountCapturableUpdated(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  if ((paymentIntent.amount_capturable ?? 0) <= 0) return;

  const payment = await prisma.payment.findFirst({
    where: { provider: 'STRIPE', providerPaymentId: paymentIntent.id },
    include: { deal: true },
  });
  if (!payment) return;

  if (TERMINAL_OR_POST_CAPTURE_STATES.has(payment.state)) return;

  const chargeId = extractStripeId(paymentIntent.latest_charge);

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        state: 'AUTHORIZED',
        authorizedAt: payment.authorizedAt ?? new Date(),
        stripeChargeId: payment.stripeChargeId ?? chargeId,
      },
    });

    if (payment.deal.state === 'ACCEPTED' || payment.deal.state === 'PAYMENT_PENDING') {
      await tx.deal.update({
        where: { id: payment.dealId },
        data: { state: 'PAYMENT_AUTHORIZED' },
      });

      await tx.dealTimelineEvent.create({
        data: {
          dealId: payment.dealId,
          eventType: 'PAYMENT_AUTHORIZED',
          eventData: {
            paymentIntentId: paymentIntent.id,
            amountCapturable: paymentIntent.amount_capturable,
          },
        },
      });
    }
  });

  try {
    await prisma.notification.createMany({
      data: [payment.deal.buyerId, payment.deal.sellerId].map((userId) => ({
        userId,
        type: 'PAYMENT_AUTHORIZED',
        title: 'Funds Secured in Escrow',
        body: 'Payment has been authorized and is now held in escrow.',
        dataJson: { dealId: payment.dealId, paymentIntentId: paymentIntent.id },
      })),
    });
  } catch (err) {
    console.warn('[webhooks] Failed to send payment authorized notification:', err);
  }
}

/**
 * Fires after capture (or immediate-capture payment).
 * Never downgrades a payment already in RELEASED, SETTLED, PARTIALLY_REFUNDED,
 * REFUNDED, or DISPUTED.
 */
async function handlePaymentSucceeded(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  const payment = await prisma.payment.findFirst({
    where: { provider: 'STRIPE', providerPaymentId: paymentIntent.id },
    include: { deal: true },
  });
  if (!payment) return;

  const chargeId = extractStripeId(paymentIntent.latest_charge);

  if (TERMINAL_OR_POST_CAPTURE_STATES.has(payment.state)) {
    // Only backfill stripeChargeId if missing — do NOT overwrite state.
    if (chargeId && !payment.stripeChargeId) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { stripeChargeId: chargeId },
      });
    }
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        state: 'CAPTURED',
        capturedAt: payment.capturedAt ?? new Date(),
        stripeChargeId: payment.stripeChargeId ?? chargeId,
      },
    });

    if (payment.deal.state === 'ACCEPTED' || payment.deal.state === 'PAYMENT_PENDING') {
      await tx.deal.update({
        where: { id: payment.dealId },
        data: { state: 'PAYMENT_AUTHORIZED' },
      });
    }
  });
}

async function handlePaymentFailed(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  const payment = await prisma.payment.findFirst({
    where: { provider: 'STRIPE', providerPaymentId: paymentIntent.id },
    include: { deal: true },
  });
  if (!payment) return;

  if (TERMINAL_OR_POST_CAPTURE_STATES.has(payment.state)) return;

  const reason = paymentIntent.last_payment_error?.message ?? 'Payment failed';

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      state: 'FAILED',
      failedAt: new Date(),
      failureReason: reason,
    },
  });

  try {
    await prisma.notification.create({
      data: {
        userId: payment.deal.buyerId,
        type: 'PAYMENT_FAILED',
        title: 'Payment Failed',
        body: `Your escrow payment could not be completed: ${reason}`,
        dataJson: { dealId: payment.dealId, paymentIntentId: paymentIntent.id },
      },
    });
  } catch (err) {
    console.warn('[webhooks] Failed to send payment failed notification:', err);
  }
}

async function handlePaymentCanceled(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  const payment = await prisma.payment.findFirst({
    where: { provider: 'STRIPE', providerPaymentId: paymentIntent.id },
    include: { deal: true },
  });
  if (!payment) return;

  if (payment.state === 'REFUNDED' || payment.state === 'RELEASED' || payment.state === 'SETTLED') {
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: { state: 'VOIDED' },
    });

    if (payment.deal.state === 'PAYMENT_AUTHORIZED' || payment.deal.state === 'PAYMENT_PENDING') {
      await tx.deal.update({
        where: { id: payment.dealId },
        data: { state: 'ACCEPTED' },
      });

      await tx.dealTimelineEvent.create({
        data: {
          dealId: payment.dealId,
          eventType: 'PAYMENT_VOIDED',
          eventData: {
            paymentIntentId: paymentIntent.id,
            reason: paymentIntent.cancellation_reason ?? 'canceled',
          },
        },
      });
    }
  });
}

/**
 * Stripe's charge.amount_refunded is CUMULATIVE across all refunds on the charge.
 * We store the absolute value (never increment) and write a LedgerEntry only for
 * the newly refunded delta.
 */
async function handleChargeRefunded(charge: Stripe.Charge): Promise<void> {
  const paymentIntentId = extractStripeId(charge.payment_intent);
  if (!paymentIntentId) return;

  const payment = await prisma.payment.findFirst({
    where: { provider: 'STRIPE', providerPaymentId: paymentIntentId },
    include: { deal: true },
  });
  if (!payment) return;

  const totalRefunded = BigInt(charge.amount_refunded);
  const delta = totalRefunded - payment.refundedAmountCents;
  const isFullRefund = charge.refunded || totalRefunded >= payment.amountCents;

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        state: isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        refundedAmountCents: totalRefunded,
        refundedAt: payment.refundedAt ?? new Date(),
        stripeChargeId: payment.stripeChargeId ?? charge.id,
      },
    });

    if (delta > 0n) {
      await appendLedgerEntry(tx, {
        dealId: payment.dealId,
        paymentId: payment.id,
        entryType: 'BUYER_REFUND',
        amountCents: -delta,
        currency: charge.currency.toUpperCase(),
        description: isFullRefund ? 'Full buyer refund processed' : 'Partial buyer refund processed',
        metadata: {
          chargeId: charge.id,
          refundDeltaCents: delta.toString(),
          totalRefundedCents: totalRefunded.toString(),
        },
      });
    }

    if (isFullRefund && payment.deal.state !== 'REFUNDED') {
      await tx.deal.update({
        where: { id: payment.dealId },
        data: { state: 'REFUNDED' },
      });

      await tx.payout.updateMany({
        where: { paymentId: payment.id, state: { in: ['PENDING', 'SCHEDULED'] } },
        data: { state: 'CANCELLED', failureReason: 'Payment fully refunded' },
      });

      await tx.dealTimelineEvent.create({
        data: {
          dealId: payment.dealId,
          eventType: 'PAYMENT_REFUNDED',
          eventData: {
            chargeId: charge.id,
            refundAmountCents: totalRefunded.toString(),
          },
        },
      });
    }
  });
}

async function handleAccountUpdated(account: Stripe.Account): Promise<void> {
  const existing = await prisma.stripeAccount.findUnique({
    where: { stripeAccountId: account.id },
  });

  if (!existing) {
    // Do not crash on unrelated connected accounts.
    console.warn(`[webhooks] Received account.updated for unknown account ${account.id}`);
    return;
  }

  await prisma.stripeAccount.update({
    where: { id: existing.id },
    data: {
      status: deriveStripeAccountStatus(account),
      detailsSubmitted: account.details_submitted,
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled,
      disabledReason: account.requirements?.disabled_reason ?? null,
      capabilities: (account.capabilities ?? {}) as Prisma.InputJsonValue,
      requirements: (account.requirements ?? {}) as Prisma.InputJsonValue,
    },
  });
}

/**
 * transfer.source_transaction is a Charge ID (ch_...), NOT a PaymentIntent ID.
 * Resolve via DB stripeChargeId first, falling back to Stripe charges.retrieve().
 */
async function handleTransferCreated(transfer: Stripe.Transfer): Promise<void> {
  const chargeId = extractStripeId(transfer.source_transaction);
  if (!chargeId) return;

  let payment = await prisma.payment.findFirst({
    where: { provider: 'STRIPE', stripeChargeId: chargeId },
  });

  if (!payment) {
    try {
      const stripe = getStripeClient();
      const charge = await stripe.charges.retrieve(chargeId);
      const paymentIntentId = extractStripeId(charge.payment_intent);
      if (paymentIntentId) {
        payment = await prisma.payment.findFirst({
          where: { provider: 'STRIPE', providerPaymentId: paymentIntentId },
        });
      }
    } catch (err) {
      console.warn(`[webhooks] Could not retrieve charge ${chargeId} for transfer ${transfer.id}:`, err);
    }
  }

  if (payment) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        stripeTransferId: transfer.id,
        stripeChargeId: payment.stripeChargeId ?? chargeId,
      },
    });
  }
}

async function handleTransferReversed(transfer: Stripe.Transfer): Promise<void> {
  const payment = await prisma.payment.findFirst({
    where: { provider: 'STRIPE', stripeTransferId: transfer.id },
  });
  if (!payment) return;

  await prisma.$transaction(async (tx) => {
    await appendLedgerEntry(tx, {
      dealId: payment.dealId,
      paymentId: payment.id,
      entryType: 'ADJUSTMENT',
      amountCents: -BigInt(transfer.amount_reversed),
      currency: transfer.currency.toUpperCase(),
      description: `Stripe transfer reversed: ${transfer.id}`,
      metadata: { transferId: transfer.id, amountReversed: transfer.amount_reversed },
    });
  });
}

async function handlePayoutPaid(stripePayout: Stripe.Payout): Promise<void> {
  const payout = await prisma.payout.findFirst({
    where: { providerPayoutId: stripePayout.id },
    include: { deal: true },
  });
  if (!payout || payout.state === 'COMPLETED') return;

  await prisma.$transaction(async (tx) => {
    await tx.payout.update({
      where: { id: payout.id },
      data: {
        state: 'COMPLETED',
        processedAt: new Date(),
      },
    });

    await appendLedgerEntry(tx, {
      dealId: payout.dealId,
      paymentId: payout.paymentId,
      payoutId: payout.id,
      entryType: 'SELLER_PAYOUT',
      amountCents: -payout.netCents,
      currency: payout.currency,
      description: `Seller payout paid: ${stripePayout.id}`,
      metadata: { stripePayoutId: stripePayout.id },
    });

    if (payout.deal.state === 'RELEASED') {
      await tx.deal.update({
        where: { id: payout.dealId },
        data: { state: 'COMPLETED', completedAt: new Date() },
      });
    }

    await tx.dealTimelineEvent.create({
      data: {
        dealId: payout.dealId,
        eventType: 'PAYOUT_COMPLETED',
        eventData: { payoutId: payout.id, stripePayoutId: stripePayout.id },
      },
    });
  });

  try {
    await prisma.notification.create({
      data: {
        userId: payout.sellerId,
        type: 'PAYOUT_COMPLETED',
        title: 'Payout Completed',
        body: 'Your escrow payout has been sent to your bank account.',
        dataJson: { dealId: payout.dealId, payoutId: payout.id },
      },
    });
  } catch (err) {
    console.warn('[webhooks] Failed to send payout completed notification:', err);
  }
}

async function handlePayoutFailed(stripePayout: Stripe.Payout): Promise<void> {
  const payout = await prisma.payout.findFirst({
    where: { providerPayoutId: stripePayout.id },
  });
  if (!payout) return;

  await prisma.payout.update({
    where: { id: payout.id },
    data: {
      state: 'FAILED',
      failedAt: new Date(),
      failureReason: stripePayout.failure_message ?? stripePayout.failure_code ?? 'Payout failed',
    },
  });
}

async function handleEarlyFraudWarning(warning: Stripe.Radar.EarlyFraudWarning): Promise<void> {
  const chargeId = extractStripeId(warning.charge);
  const payment = chargeId
    ? await prisma.payment.findFirst({ where: { stripeChargeId: chargeId } })
    : null;

  await prisma.auditLog.create({
    data: {
      action: 'RADAR_EARLY_FRAUD_WARNING',
      resource: 'PAYMENT',
      resourceId: payment?.id ?? chargeId ?? warning.id,
      metadata: {
        warningId: warning.id,
        fraudType: warning.fraud_type,
        actionable: warning.actionable,
        chargeId,
      },
    },
  });
}
