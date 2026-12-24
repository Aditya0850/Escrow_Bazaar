/**
 * Unified Platform Fee Engine
 *
 * Single source of truth for escrow platform fees across payments & admin.
 * Resolves active FeeRule rows from Postgres by priority, falling back to
 * config.platform defaults. All calculations use BigInt integer arithmetic
 * (no floating-point rounding drift).
 */

import { FeePayer, FeeRuleType, PrismaClient } from '../../generated/prisma';
import { getConfig } from '../../config/schema';
import { prisma } from '../../shared/infrastructure/database';

export interface FeeRuleRecord {
  id: string;
  name: string;
  type: FeeRuleType;
  percentageBps: number | null;
  fixedCents: bigint | null;
  currency: string | null;
  minFeeCents: bigint | null;
  maxFeeCents: bigint | null;
  minAmountCents: bigint | null;
  maxAmountCents: bigint | null;
  appliesTo: string[];
  priority: number;
  isActive: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}

export interface FeeCalculationInput {
  amountCents: bigint;
  currency: string;
  feePayer?: FeePayer;
  categoryId?: string;
  dealType?: string;
}

export interface FeeBreakdown {
  amountCents: bigint;
  currency: string;
  feePayer: FeePayer;
  platformFeeCents: bigint;
  buyerFeeCents: bigint;
  sellerFeeCents: bigint;
  /** Total amount to charge buyer's payment method */
  buyerChargeCents: bigint;
  /** Net amount seller receives (before any Stripe processing fee) */
  sellerNetCents: bigint;
  /** Stripe Connect application_fee_amount */
  applicationFeeCents: bigint;
  ruleId: string | null;
  ruleName: string;
  appliedPercentageBps: number | null;
  appliedFixedCents: bigint;
}

/**
 * Pure rule selector: returns the highest-priority active rule matching the input.
 */
export function selectMatchingFeeRule(
  rules: FeeRuleRecord[],
  input: FeeCalculationInput,
  now: Date = new Date()
): FeeRuleRecord | null {
  const normalizedCurrency = input.currency.trim().toUpperCase();
  const scopes = [input.categoryId, input.dealType].filter((v): v is string => Boolean(v));

  const matching = rules.filter((rule) => {
    if (!rule.isActive) return false;
    if (rule.effectiveFrom > now) return false;
    if (rule.effectiveTo && rule.effectiveTo < now) return false;
    if (rule.currency && rule.currency.trim().toUpperCase() !== normalizedCurrency) return false;
    if (rule.minAmountCents !== null && input.amountCents < rule.minAmountCents) return false;
    if (rule.maxAmountCents !== null && input.amountCents > rule.maxAmountCents) return false;
    if (rule.appliesTo.length > 0) {
      const hasMatch = scopes.some((scope) => rule.appliesTo.includes(scope));
      if (!hasMatch) return false;
    }
    return true;
  });

  if (matching.length === 0) return null;

  // Prefer higher priority; prefer currency-specific over wildcard on tie.
  matching.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const aSpecific = a.currency ? 1 : 0;
    const bSpecific = b.currency ? 1 : 0;
    return bSpecific - aSpecific;
  });

  return matching[0]!;
}

/**
 * Pure fee calculator using BigInt integer arithmetic.
 * Rounds half-up for percentage basis-point calculation.
 */
export function computeFeeFromRule(
  input: FeeCalculationInput,
  rule: Pick<
    FeeRuleRecord,
    'id' | 'name' | 'type' | 'percentageBps' | 'fixedCents' | 'minFeeCents' | 'maxFeeCents'
  >
): FeeBreakdown {
  if (input.amountCents < 0n) {
    throw new Error('Deal amount cannot be negative');
  }

  const currency = input.currency.trim().toUpperCase();
  const feePayer: FeePayer = input.feePayer ?? 'BUYER';
  const fixedCents = rule.fixedCents ?? 0n;

  let rawFee = 0n;
  let appliedPercentageBps: number | null = null;

  if (rule.type === 'FIXED') {
    rawFee = fixedCents;
  } else {
    appliedPercentageBps = rule.percentageBps ?? 0;
    // Half-up rounding: (amount * bps + 5000) / 10000
    const percentageFee = (input.amountCents * BigInt(appliedPercentageBps) + 5000n) / 10000n;
    rawFee = percentageFee + fixedCents;
  }

  let clampedFee = rawFee;
  if (rule.minFeeCents !== null && clampedFee < rule.minFeeCents) {
    clampedFee = rule.minFeeCents;
  }
  if (rule.maxFeeCents !== null && clampedFee > rule.maxFeeCents) {
    clampedFee = rule.maxFeeCents;
  }
  if (clampedFee > input.amountCents) {
    clampedFee = input.amountCents;
  }
  if (clampedFee < 0n) {
    clampedFee = 0n;
  }

  let buyerFeeCents = 0n;
  let sellerFeeCents = 0n;

  switch (feePayer) {
    case 'BUYER':
      buyerFeeCents = clampedFee;
      sellerFeeCents = 0n;
      break;
    case 'SELLER':
      buyerFeeCents = 0n;
      sellerFeeCents = clampedFee;
      break;
    case 'SPLIT':
      buyerFeeCents = clampedFee / 2n;
      sellerFeeCents = clampedFee - buyerFeeCents;
      break;
  }

  return {
    amountCents: input.amountCents,
    currency,
    feePayer,
    platformFeeCents: clampedFee,
    buyerFeeCents,
    sellerFeeCents,
    buyerChargeCents: input.amountCents + buyerFeeCents,
    sellerNetCents: input.amountCents - sellerFeeCents,
    applicationFeeCents: clampedFee,
    ruleId: rule.id === '__config_default__' ? null : rule.id,
    ruleName: rule.name,
    appliedPercentageBps,
    appliedFixedCents: fixedCents,
  };
}

/**
 * Builds the fallback FeeRule from config.platform.
 * Fixed/min/max bounds are denominated in config.platform.currency; for other
 * currencies without a dedicated FeeRule, only the percentage applies so we
 * never accidentally apply USD cents to zero-decimal currencies like JPY.
 */
export function buildConfigFallbackRule(currency: string): FeeRuleRecord {
  const config = getConfig();
  const normalizedCurrency = currency.trim().toUpperCase();
  const sameCurrency = normalizedCurrency === config.platform.currency.trim().toUpperCase();
  const bps = Math.round(config.platform.feePercent * 100);

  return {
    id: '__config_default__',
    name: sameCurrency ? 'Platform Default' : `Platform Default (${normalizedCurrency} %)`,
    type: 'PERCENTAGE',
    percentageBps: bps,
    fixedCents: sameCurrency ? BigInt(config.platform.fixedFeeCents) : 0n,
    currency: normalizedCurrency,
    minFeeCents: sameCurrency ? BigInt(config.platform.minFeeCents) : null,
    maxFeeCents: sameCurrency ? BigInt(config.platform.maxFeeCents) : null,
    minAmountCents: null,
    maxAmountCents: null,
    appliesTo: [],
    priority: -1,
    isActive: true,
    effectiveFrom: new Date(0),
    effectiveTo: null,
  };
}

/**
 * Calculates platform fee using active DB FeeRules with config.platform fallback.
 */
export async function calculateFee(
  input: FeeCalculationInput,
  db: Pick<PrismaClient, 'feeRule'> = prisma
): Promise<FeeBreakdown> {
  const now = new Date();
  const rules = await db.feeRule.findMany({
    where: {
      isActive: true,
      effectiveFrom: { lte: now },
    },
    orderBy: { priority: 'desc' },
  });

  const matched = selectMatchingFeeRule(rules as FeeRuleRecord[], input, now);
  const effectiveRule = matched ?? buildConfigFallbackRule(input.currency);
  return computeFeeFromRule(input, effectiveRule);
}
