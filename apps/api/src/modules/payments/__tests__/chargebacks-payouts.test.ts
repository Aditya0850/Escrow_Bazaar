import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockPrisma = vi.hoisted(() => {
  const db: any = {
    payment: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    deal: {
      update: vi.fn(),
    },
    payout: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    stripeAccount: {
      findFirst: vi.fn(),
    },
    dispute: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    ledgerEntry: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
    },
    dealTimelineEvent: {
      create: vi.fn(),
    },
    notification: {
      createMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(async (cb: any) => cb(db)),
  };
  return db;
});

vi.mock('../../../shared/infrastructure/database', () => ({
  prisma: mockPrisma,
  disconnectPrisma: vi.fn(),
}));

import {
  handleDisputeCreated,
  handleDisputeClosed,
  submitChargebackEvidence,
} from '../chargebacks';
import {
  calculateScheduledPayoutDate,
  executeManualPayout,
  executeSinglePayout,
  processDuePayouts,
} from '../payouts';
import { setStripeClientForTesting } from '../stripe-client';
import { resetConfig } from '../../../config/schema';

function configureEnv() {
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
    PAYOUT_DELAY_DAYS_DOMESTIC: '2',
    PAYOUT_DELAY_DAYS_INTERNATIONAL: '7',
    MIN_PAYOUT_AMOUNT_CENTS: '2500',
  });
}

describe('Chargebacks & Payouts', () => {
  let mockStripe: any;

  beforeEach(() => {
    vi.clearAllMocks();
    resetConfig();
    configureEnv();
    mockPrisma.ledgerEntry.findFirst.mockResolvedValue(null);

    mockStripe = {
      balance: { retrieve: vi.fn() },
      payouts: { create: vi.fn() },
      disputes: { update: vi.fn() },
    };
    setStripeClientForTesting(mockStripe);
  });

  afterEach(() => {
    setStripeClientForTesting(null);
    resetConfig();
  });

  it('freezes payouts, upserts dispute, and records negative CHARGEBACK ledger entry on dispute.created', async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      stripeChargeId: 'ch_1',
      deal: { buyerId: 'b1', sellerId: 's1' },
    });

    await handleDisputeCreated({
      id: 'dp_1',
      payment_intent: 'pi_1',
      charge: 'ch_1',
      amount: 10000,
      currency: 'usd',
      reason: 'product_not_received',
      status: 'needs_response',
      evidence_details: { due_by: Math.floor(Date.now() / 1000) + 7 * 86400 },
    } as any);

    expect(mockPrisma.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ state: 'DISPUTED' }) })
    );
    expect(mockPrisma.payout.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { state: 'FROZEN' } })
    );
    expect(mockPrisma.dispute.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ reasonCategory: 'CHARGEBACK', providerDisputeId: 'dp_1' }),
      })
    );
    expect(mockPrisma.ledgerEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ entryType: 'CHARGEBACK', amountCents: -10000n }),
      })
    );
  });

  it('restores state and unfreezes payout when chargeback is won; cancels payout when lost', async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      amountCents: 10000n,
      releasedAt: new Date(),
      capturedAt: new Date(),
    });
    await handleDisputeClosed({
      id: 'dp_1',
      payment_intent: 'pi_1',
      amount: 10000,
      currency: 'usd',
      status: 'won',
    } as any);
    expect(mockPrisma.payout.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { state: 'SCHEDULED' } })
    );
    expect(mockPrisma.ledgerEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ entryType: 'ADJUSTMENT', amountCents: 10000n }),
      })
    );

    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_2',
      dealId: 'deal_2',
      amountCents: 10000n,
      releasedAt: new Date(),
      capturedAt: new Date(),
    });
    await handleDisputeClosed({
      id: 'dp_2',
      payment_intent: 'pi_2',
      amount: 10000,
      currency: 'usd',
      status: 'lost',
    } as any);
    expect(mockPrisma.payout.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: 'CANCELLED' }),
      })
    );
    expect(mockPrisma.deal.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { state: 'REFUNDED' } })
    );
  });

  it('submits assembled representment evidence to Stripe and writes AuditLog', async () => {
    mockPrisma.dispute.findUnique.mockResolvedValueOnce({
      id: 'disp_uuid',
      dealId: 'deal_1',
      providerDisputeId: 'dp_1',
      deal: {
        buyer: { email: 'buyer@example.com', displayName: 'Buyer' },
        seller: { email: 'seller@example.com', displayName: 'Seller' },
        agreements: [{ version: 1, contentHash: 'abc', buyerAccepted: true, sellerAccepted: true }],
        evidence: [{ party: 'SELLER', text: 'Delivered files', submittedAt: new Date('2026-01-01') }],
      },
    });
    mockStripe.disputes.update.mockResolvedValueOnce({
      id: 'dp_1',
      status: 'under_review',
      evidence_details: { submission_count: 1 },
    });

    const res = await submitChargebackEvidence({ disputeId: 'disp_uuid', adminId: 'admin_1' });
    expect(res.status).toBe('under_review');
    expect(mockStripe.disputes.update).toHaveBeenCalledWith(
      'dp_1',
      expect.objectContaining({ submit: true })
    );
    expect(mockPrisma.auditLog.create).toHaveBeenCalled();
  });

  it('schedules T+2 domestic (US) and T+7 international payouts', () => {
    const base = new Date('2026-06-01T12:00:00Z');
    const us = calculateScheduledPayoutDate('US', base);
    const intl = calculateScheduledPayoutDate('IN', base);

    expect((us.getTime() - base.getTime()) / 86400000).toBe(2);
    expect((intl.getTime() - base.getTime()) / 86400000).toBe(7);
  });

  it('skips FROZEN, below-threshold, and insufficient-balance payouts; executes mature payouts', async () => {
    // Frozen
    mockPrisma.payout.findUnique.mockResolvedValueOnce({
      id: 'po_frozen',
      state: 'FROZEN',
      netCents: 10000n,
      payment: { state: 'DISPUTED' },
      seller: { stripeAccount: { payoutsEnabled: true, stripeAccountId: 'acct_1' } },
    });
    expect((await executeSinglePayout('po_frozen')).status).toBe('skipped');

    // Below threshold (1000 < 2500)
    mockPrisma.payout.findUnique.mockResolvedValueOnce({
      id: 'po_small',
      state: 'SCHEDULED',
      netCents: 1000n,
      payment: { state: 'RELEASED' },
      seller: { stripeAccount: { payoutsEnabled: true, stripeAccountId: 'acct_1' } },
    });
    expect((await executeSinglePayout('po_small')).status).toBe('skipped');

    // Insufficient settled balance -> reverted to SCHEDULED
    mockPrisma.payout.findUnique.mockResolvedValueOnce({
      id: 'po_lowbal',
      state: 'SCHEDULED',
      netCents: 5000n,
      currency: 'USD',
      payment: { state: 'RELEASED' },
      seller: { stripeAccount: { payoutsEnabled: true, stripeAccountId: 'acct_1' } },
    });
    mockPrisma.payout.updateMany.mockResolvedValueOnce({ count: 1 });
    mockStripe.balance.retrieve.mockResolvedValueOnce({
      available: [{ currency: 'usd', amount: 1000 }],
    });
    expect((await executeSinglePayout('po_lowbal')).status).toBe('skipped');
    expect(mockPrisma.payout.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ state: 'SCHEDULED' }) })
    );

    // Mature executable payout
    mockPrisma.payout.findMany.mockResolvedValueOnce([{ id: 'po_ok' }]);
    mockPrisma.payout.findUnique.mockResolvedValueOnce({
      id: 'po_ok',
      dealId: 'deal_1',
      paymentId: 'pay_1',
      sellerId: 's1',
      state: 'SCHEDULED',
      netCents: 10000n,
      currency: 'USD',
      metadataJson: {},
      payment: { state: 'RELEASED' },
      seller: { stripeAccount: { payoutsEnabled: true, stripeAccountId: 'acct_1' } },
    });
    mockPrisma.payout.updateMany.mockResolvedValueOnce({ count: 1 });
    mockStripe.balance.retrieve.mockResolvedValueOnce({
      available: [{ currency: 'usd', amount: 25000 }],
    });
    mockStripe.payouts.create.mockResolvedValueOnce({ id: 'po_stripe_1', status: 'in_transit' });

    const batch = await processDuePayouts(10);
    expect(batch.succeeded).toBe(1);
    expect(mockStripe.payouts.create).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 10000, currency: 'usd' }),
      expect.objectContaining({
        stripeAccount: 'acct_1',
        idempotencyKey: expect.stringMatching(/^ep_/),
      })
    );
  });

  it('executeManualPayout bypasses threshold and records AuditLog', async () => {
    mockPrisma.payout.findUnique
      .mockResolvedValueOnce({ id: 'po_manual' }) // lookup in executeManualPayout
      .mockResolvedValueOnce({
        id: 'po_manual',
        dealId: 'deal_1',
        paymentId: 'pay_1',
        sellerId: 's1',
        state: 'SCHEDULED',
        netCents: 500n, // below 2500 threshold, allowed manually
        currency: 'USD',
        metadataJson: {},
        payment: { state: 'RELEASED' },
        seller: { stripeAccount: { payoutsEnabled: true, stripeAccountId: 'acct_1' } },
      });
    mockPrisma.payout.updateMany.mockResolvedValueOnce({ count: 1 });
    mockStripe.balance.retrieve.mockResolvedValueOnce({
      available: [{ currency: 'usd', amount: 5000 }],
    });
    mockStripe.payouts.create.mockResolvedValueOnce({ id: 'po_manual_stripe', status: 'pending' });

    const res = await executeManualPayout('po_manual', 'admin_1');
    expect(res.success).toBe(true);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'MANUAL_PAYOUT', userId: 'admin_1' }),
      })
    );
  });
});
