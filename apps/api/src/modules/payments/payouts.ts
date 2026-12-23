/**
 * Payout Scheduling & Execution Service
 *
 * Handles settlement-aware automatic seller payouts (T+2 US / T+7 international),
 * atomic claiming to prevent duplicate payouts, available balance verification,
 * and admin manual payout triggers.
 */

import { PaymentState, PayoutState, Prisma } from '../../generated/prisma';
import { getConfig } from '../../config/schema';
import { prisma } from '../../shared/infrastructure/database';
import { toStripeAmount } from '@escrow-pigeon/shared';
import { buildIdempotencyKey, getStripeClient } from './stripe-client';

export interface PayoutBatchResult {
  processed: number;
  succeeded: number;
  skipped: number;
  failed: number;
  errors: Array<{ payoutId: string; reason: string }>;
}

/**
 * Calculates settlement-aware payout date based on seller country.
 */
export function calculateScheduledPayoutDate(sellerCountry: string, fromDate: Date = new Date()): Date {
  const config = getConfig();
  const isDomestic = sellerCountry.trim().toUpperCase() === 'US';
  const delayDays = isDomestic
    ? config.platform.payoutDelayDaysDomestic
    : config.platform.payoutDelayDaysInternational;

  const scheduled = new Date(fromDate);
  scheduled.setUTCDate(scheduled.getUTCDate() + delayDays);
  return scheduled;
}

/**
 * Schedules a seller payout inside an existing DB transaction when funds are released.
 * Idempotent per payment via unique idempotencyKey.
 */
export async function schedulePayoutForPayment(
  tx: Prisma.TransactionClient,
  params: {
    dealId: string;
    sellerId: string;
    paymentId: string;
    amountCents: bigint;
    feeCents: bigint;
    netCents: bigint;
    currency: string;
    sellerCountry: string;
    stripeAccountId: string;
    fromDate?: Date;
  }
) {
  const idempotencyKey = buildIdempotencyKey('payout_schedule', params.paymentId);
  const existing = await tx.payout.findUnique({ where: { idempotencyKey } });
  if (existing) return existing;

  const scheduledFor = calculateScheduledPayoutDate(params.sellerCountry, params.fromDate);

  return tx.payout.create({
    data: {
      dealId: params.dealId,
      sellerId: params.sellerId,
      paymentId: params.paymentId,
      provider: 'STRIPE',
      amountCents: params.amountCents,
      feeCents: params.feeCents,
      netCents: params.netCents,
      currency: params.currency.trim().toUpperCase(),
      state: 'SCHEDULED',
      idempotencyKey,
      scheduledFor,
      metadataJson: {
        stripeAccountId: params.stripeAccountId,
        sellerCountry: params.sellerCountry.trim().toUpperCase(),
      },
    },
  });
}

export async function executeSinglePayout(
  payoutId: string,
  options: { skipThreshold?: boolean; actorId?: string } = {}
): Promise<{ status: 'submitted' | 'skipped' | 'failed'; providerPayoutId?: string; reason?: string }> {
  const config = getConfig();
  const stripe = getStripeClient();

  const payout = await prisma.payout.findUnique({
    where: { id: payoutId },
    include: {
      payment: true,
      seller: { include: { stripeAccount: true } },
    },
  });

  if (!payout) {
    return { status: 'failed', reason: 'Payout not found' };
  }

  if (payout.state === 'FROZEN' || payout.payment.state === PaymentState.DISPUTED) {
    return { status: 'skipped', reason: 'Payout is frozen due to active dispute/chargeback' };
  }

  if (payout.state !== 'SCHEDULED' && payout.state !== 'PENDING' && payout.state !== 'FAILED') {
    return { status: 'skipped', reason: `Payout in non-executable state: ${payout.state}` };
  }

  const stripeAccount = payout.seller.stripeAccount;
  if (!stripeAccount || !stripeAccount.payoutsEnabled) {
    return { status: 'skipped', reason: 'Seller Stripe Connect payouts not enabled' };
  }

  if (!options.skipThreshold && payout.netCents < BigInt(config.platform.minPayoutAmountCents)) {
    return {
      status: 'skipped',
      reason: `Below minimum payout threshold (${config.platform.minPayoutAmountCents})`,
    };
  }

  if (payout.netCents <= 0n) {
    return { status: 'skipped', reason: 'Net payout amount must be positive' };
  }

  // Atomic claim so concurrent workers cannot submit the same payout twice.
  const claim = await prisma.payout.updateMany({
    where: { id: payout.id, state: payout.state },
    data: { state: 'PROCESSING' },
  });

  if (claim.count === 0) {
    return { status: 'skipped', reason: 'Payout already claimed by another worker' };
  }

  try {
    const currencyLower = payout.currency.trim().toLowerCase();
    const balance = await stripe.balance.retrieve({
      stripeAccount: stripeAccount.stripeAccountId,
    });
    const available = balance.available.find((b) => b.currency.toLowerCase() === currencyLower);
    const availableAmount = BigInt(available?.amount ?? 0);

    if (availableAmount < payout.netCents) {
      // Revert to SCHEDULED so the next cron cycle retries once funds settle.
      await prisma.payout.update({
        where: { id: payout.id },
        data: {
          state: 'SCHEDULED',
          failureReason: `Insufficient available balance (${availableAmount} < ${payout.netCents})`,
        },
      });
      return { status: 'skipped', reason: 'Insufficient settled balance on connected account' };
    }

    const idempotencyKey = buildIdempotencyKey('stripe_payout', payout.id, payout.netCents);
    const stripePayout = await stripe.payouts.create(
      {
        amount: toStripeAmount(payout.netCents),
        currency: currencyLower,
        metadata: {
          payoutId: payout.id,
          dealId: payout.dealId,
          paymentId: payout.paymentId,
          sellerId: payout.sellerId,
          ...(options.actorId ? { triggeredByAdminId: options.actorId } : {}),
        },
      },
      {
        stripeAccount: stripeAccount.stripeAccountId,
        idempotencyKey,
      }
    );

    await prisma.payout.update({
      where: { id: payout.id },
      data: {
        providerPayoutId: stripePayout.id,
        failureReason: null,
        metadataJson: {
          ...(typeof payout.metadataJson === 'object' && payout.metadataJson !== null
            ? (payout.metadataJson as Record<string, unknown>)
            : {}),
          stripePayoutStatus: stripePayout.status,
          stripeAccountId: stripeAccount.stripeAccountId,
        },
      },
    });

    return { status: 'submitted', providerPayoutId: stripePayout.id };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown payout error';
    await prisma.payout.update({
      where: { id: payout.id },
      data: {
        state: 'FAILED',
        failedAt: new Date(),
        failureReason: message,
      },
    });
    return { status: 'failed', reason: message };
  }
}

/**
 * Processes all due SCHEDULED payouts whose scheduledFor timestamp has passed.
 */
export async function processDuePayouts(limit: number = 50): Promise<PayoutBatchResult> {
  const now = new Date();
  const duePayouts = await prisma.payout.findMany({
    where: {
      state: 'SCHEDULED',
      scheduledFor: { lte: now },
    },
    orderBy: { scheduledFor: 'asc' },
    take: limit,
    select: { id: true },
  });

  const result: PayoutBatchResult = {
    processed: duePayouts.length,
    succeeded: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };

  for (const row of duePayouts) {
    const outcome = await executeSinglePayout(row.id);
    if (outcome.status === 'submitted') {
      result.succeeded++;
    } else if (outcome.status === 'skipped') {
      result.skipped++;
    } else {
      result.failed++;
      result.errors.push({ payoutId: row.id, reason: outcome.reason ?? 'Unknown error' });
    }
  }

  return result;
}

/**
 * Admin manual payout trigger. Accepts either a Payout.id, StripeAccount.id,
 * or Stripe Connect acct_xxx ID.
 */
export async function executeManualPayout(targetId: string, adminId: string) {
  let payout = await prisma.payout.findUnique({ where: { id: targetId } });

  if (!payout) {
    const account = await prisma.stripeAccount.findFirst({
      where: {
        OR: [{ id: targetId }, { stripeAccountId: targetId }],
      },
    });

    if (!account) {
      throw new Error(`No payout or Stripe account found for ID: ${targetId}`);
    }

    payout = await prisma.payout.findFirst({
      where: {
        sellerId: account.userId,
        state: { in: [PayoutState.SCHEDULED, PayoutState.PENDING, PayoutState.FAILED] },
      },
      orderBy: { scheduledFor: 'asc' },
    });

    if (!payout) {
      throw new Error(`No eligible pending payout found for account ${account.stripeAccountId}`);
    }
  }

  const outcome = await executeSinglePayout(payout.id, {
    skipThreshold: true,
    actorId: adminId,
  });

  await prisma.auditLog.create({
    data: {
      userId: adminId,
      action: 'MANUAL_PAYOUT',
      resource: 'PAYOUT',
      resourceId: payout.id,
      metadata: {
        targetId,
        status: outcome.status,
        providerPayoutId: outcome.providerPayoutId ?? null,
        reason: outcome.reason ?? null,
      },
    },
  });

  return {
    success: outcome.status === 'submitted',
    payoutId: payout.id,
    ...outcome,
  };
}

export async function getSellerPayouts(sellerId: string, limit: number = 20) {
  const payouts = await prisma.payout.findMany({
    where: { sellerId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      deal: { select: { id: true, state: true, currency: true } },
    },
  });

  return payouts.map((p) => ({
    id: p.id,
    dealId: p.dealId,
    paymentId: p.paymentId,
    provider: p.provider,
    providerPayoutId: p.providerPayoutId,
    amountCents: p.amountCents.toString(),
    feeCents: p.feeCents.toString(),
    netCents: p.netCents.toString(),
    currency: p.currency,
    state: p.state,
    scheduledFor: p.scheduledFor,
    processedAt: p.processedAt,
    failedAt: p.failedAt,
    failureReason: p.failureReason,
    createdAt: p.createdAt,
  }));
}
