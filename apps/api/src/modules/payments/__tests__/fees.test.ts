import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../../shared/infrastructure/database', () => ({
  prisma: { feeRule: { findMany: vi.fn().mockResolvedValue([]) } },
  disconnectPrisma: vi.fn(),
}));

import {
  buildConfigFallbackRule,
  calculateFee,
  computeFeeFromRule,
  FeeRuleRecord,
  selectMatchingFeeRule,
} from '../fees';
import { resetConfig } from '../../../config/schema';

const makeRule = (overrides: Partial<FeeRuleRecord> = {}): FeeRuleRecord => ({
  id: 'rule-1',
  name: 'Standard Rule',
  type: 'PERCENTAGE',
  percentageBps: 400, // 4%
  fixedCents: 30n, // $0.30
  currency: 'USD',
  minFeeCents: 50n,
  maxFeeCents: 10000n,
  minAmountCents: null,
  maxAmountCents: null,
  appliesTo: [],
  priority: 10,
  isActive: true,
  effectiveFrom: new Date('2025-01-01T00:00:00Z'),
  effectiveTo: null,
  ...overrides,
});

function setMinimalEnv(extra: Record<string, string> = {}) {
  Object.assign(process.env, {
    NODE_ENV: 'development',
    API_URL: 'http://localhost:3000',
    APP_URL: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    REDIS_URL: 'redis://localhost:6379',
    MINIO_ENDPOINT: 'localhost',
    MINIO_PORT: '9000',
    MINIO_ACCESS_KEY: 'a',
    MINIO_SECRET_KEY: 's',
    MINIO_BUCKET: 'b',
    MINIO_USE_SSL: 'false',
    AUTH_SECRET: 'a'.repeat(32),
    RESEND_API_KEY: 're_test_123',
    EMAIL_FROM: 'test@example.com',
    STRIPE_SECRET_KEY: 'sk_test_123',
    STRIPE_PUBLISHABLE_KEY: 'pk_test_123',
    STRIPE_WEBHOOK_SECRET: 'whsec_test_123',
    PLATFORM_FEE_PERCENT: '4.0',
    PLATFORM_FIXED_FEE_CENTS: '30',
    PLATFORM_MIN_FEE_CENTS: '50',
    PLATFORM_MAX_FEE_CENTS: '10000',
    PLATFORM_CURRENCY: 'USD',
    ...extra,
  });
}

describe('Platform Fee Engine', () => {
  beforeEach(() => {
    resetConfig();
    setMinimalEnv();
  });

  afterEach(() => {
    resetConfig();
  });

  it('calculates percentage + fixed fee for BUYER fee payer', () => {
    const res = computeFeeFromRule(
      { amountCents: 10000n, currency: 'USD', feePayer: 'BUYER' },
      makeRule()
    );
    expect(res.platformFeeCents).toBe(430n);
    expect(res.buyerFeeCents).toBe(430n);
    expect(res.sellerFeeCents).toBe(0n);
    expect(res.buyerChargeCents).toBe(10430n);
    expect(res.sellerNetCents).toBe(10000n);
    expect(res.applicationFeeCents).toBe(430n);
  });

  it('calculates fee for SELLER fee payer', () => {
    const res = computeFeeFromRule(
      { amountCents: 10000n, currency: 'USD', feePayer: 'SELLER' },
      makeRule()
    );
    expect(res.platformFeeCents).toBe(430n);
    expect(res.buyerChargeCents).toBe(10000n);
    expect(res.sellerNetCents).toBe(9570n);
  });

  it('splits odd-cent fees deterministically for SPLIT fee payer', () => {
    const res = computeFeeFromRule(
      { amountCents: 1000n, currency: 'USD', feePayer: 'SPLIT' },
      makeRule({ percentageBps: 350, fixedCents: 10n, minFeeCents: 0n }) // 35 + 10 = 45 (odd)
    );
    expect(res.platformFeeCents).toBe(45n);
    expect(res.buyerFeeCents).toBe(22n);
    expect(res.sellerFeeCents).toBe(23n);
    expect(res.buyerFeeCents + res.sellerFeeCents).toBe(res.platformFeeCents);
  });

  it('clamps fees to minFeeCents and maxFeeCents and never exceeds deal amount', () => {
    const minClamped = computeFeeFromRule(
      { amountCents: 200n, currency: 'USD' },
      makeRule({ percentageBps: 100, fixedCents: 0n, minFeeCents: 50n })
    );
    expect(minClamped.platformFeeCents).toBe(50n);

    const maxClamped = computeFeeFromRule(
      { amountCents: 1000000n, currency: 'USD' },
      makeRule({ percentageBps: 500, fixedCents: 30n, maxFeeCents: 10000n })
    );
    expect(maxClamped.platformFeeCents).toBe(10000n);

    const amountCapped = computeFeeFromRule(
      { amountCents: 30n, currency: 'USD' },
      makeRule({ type: 'FIXED', fixedCents: 100n, minFeeCents: null, maxFeeCents: null })
    );
    expect(amountCapped.platformFeeCents).toBe(30n);
  });

  it('supports FIXED rules and rounds half-up on percentage basis points', () => {
    const fixed = computeFeeFromRule(
      { amountCents: 5000n, currency: 'USD' },
      makeRule({ type: 'FIXED', fixedCents: 250n, minFeeCents: null, maxFeeCents: null })
    );
    expect(fixed.platformFeeCents).toBe(250n);

    // 100 * 250 bps = 2.5 cents -> rounds half-up to 3 cents
    const rounded = computeFeeFromRule(
      { amountCents: 100n, currency: 'USD' },
      makeRule({ percentageBps: 250, fixedCents: 0n, minFeeCents: null, maxFeeCents: null })
    );
    expect(rounded.platformFeeCents).toBe(3n);
  });

  it('selects highest-priority matching rule respecting active window, currency, bounds, and scope', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    const rules: FeeRuleRecord[] = [
      makeRule({ id: 'global', priority: 1, currency: null }),
      makeRule({ id: 'expired', priority: 100, effectiveTo: new Date('2025-12-31T00:00:00Z') }),
      makeRule({ id: 'future', priority: 100, effectiveFrom: new Date('2027-01-01T00:00:00Z') }),
      makeRule({ id: 'inactive', priority: 100, isActive: false }),
      makeRule({ id: 'cat-specific', priority: 50, appliesTo: ['design'], currency: 'USD' }),
      makeRule({ id: 'eur-only', priority: 80, currency: 'EUR' }),
      makeRule({ id: 'high-value', priority: 60, minAmountCents: 500000n }),
    ];

    expect(
      selectMatchingFeeRule(rules, { amountCents: 10000n, currency: 'USD', categoryId: 'design' }, now)?.id
    ).toBe('cat-specific');
    expect(selectMatchingFeeRule(rules, { amountCents: 10000n, currency: 'EUR' }, now)?.id).toBe(
      'eur-only'
    );
    expect(selectMatchingFeeRule(rules, { amountCents: 600000n, currency: 'USD' }, now)?.id).toBe(
      'high-value'
    );
    expect(selectMatchingFeeRule(rules, { amountCents: 10000n, currency: 'GBP' }, now)?.id).toBe(
      'global'
    );
  });

  it('does not apply USD-denominated fixed/min/max bounds when falling back on zero-decimal JPY', () => {
    const usdFallback = buildConfigFallbackRule('USD');
    expect(usdFallback.fixedCents).toBe(30n);
    expect(usdFallback.minFeeCents).toBe(50n);

    const jpyFallback = buildConfigFallbackRule('JPY');
    expect(jpyFallback.fixedCents).toBe(0n);
    expect(jpyFallback.minFeeCents).toBeNull();
    expect(jpyFallback.maxFeeCents).toBeNull();
    expect(jpyFallback.percentageBps).toBe(400);
  });

  it('falls back to config when DB has no matching FeeRule', async () => {
    const mockDb = {
      feeRule: { findMany: async () => [] },
    } as any;

    const result = await calculateFee({ amountCents: 10000n, currency: 'USD', feePayer: 'BUYER' }, mockDb);
    expect(result.ruleId).toBeNull();
    expect(result.platformFeeCents).toBe(430n);
  });
});
