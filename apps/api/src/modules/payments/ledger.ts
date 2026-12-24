/**
 * Escrow Ledger Helper
 *
 * Appends immutable LedgerEntry records inside transactions while maintaining
 * a running per-deal balanceAfterCents for financial audit & reconciliation.
 */

import { LedgerEntryType, Prisma, PrismaClient } from '../../generated/prisma';
import { prisma } from '../../shared/infrastructure/database';

export type LedgerDbClient = Prisma.TransactionClient | PrismaClient;

export interface AppendLedgerEntryInput {
  dealId: string;
  paymentId?: string | null;
  payoutId?: string | null;
  entryType: LedgerEntryType;
  /** Signed minor-unit delta: positive = credit to escrow/platform, negative = debit out */
  amountCents: bigint;
  currency: string;
  description: string;
  metadata?: Record<string, unknown>;
}

export async function appendLedgerEntry(
  tx: LedgerDbClient,
  input: AppendLedgerEntryInput
) {
  const lastEntry = await tx.ledgerEntry.findFirst({
    where: { dealId: input.dealId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { balanceAfterCents: true },
  });

  const previousBalance = lastEntry?.balanceAfterCents ?? 0n;
  const balanceAfterCents = previousBalance + input.amountCents;

  return tx.ledgerEntry.create({
    data: {
      dealId: input.dealId,
      paymentId: input.paymentId ?? null,
      payoutId: input.payoutId ?? null,
      entryType: input.entryType,
      amountCents: input.amountCents,
      currency: input.currency.trim().toUpperCase(),
      balanceAfterCents,
      description: input.description,
      metadataJson: (input.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });
}

export async function getDealLedgerSummary(dealId: string, db: LedgerDbClient = prisma) {
  const entries = await db.ledgerEntry.findMany({
    where: { dealId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  const totals = {
    platformFeesCents: 0n,
    sellerPayoutsCents: 0n,
    buyerRefundsCents: 0n,
    chargebacksCents: 0n,
    adjustmentsCents: 0n,
    netBalanceCents: 0n,
  };

  for (const entry of entries) {
    totals.netBalanceCents += entry.amountCents;
    switch (entry.entryType) {
      case 'PLATFORM_FEE':
        totals.platformFeesCents += entry.amountCents;
        break;
      case 'SELLER_PAYOUT':
        totals.sellerPayoutsCents += entry.amountCents;
        break;
      case 'BUYER_REFUND':
        totals.buyerRefundsCents += entry.amountCents;
        break;
      case 'CHARGEBACK':
        totals.chargebacksCents += entry.amountCents;
        break;
      case 'ADJUSTMENT':
        totals.adjustmentsCents += entry.amountCents;
        break;
    }
  }

  return { entries, totals };
}
