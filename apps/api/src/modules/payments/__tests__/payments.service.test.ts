import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockPrisma = vi.hoisted(() => {
  const db: any = {
    stripeAccount: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    feeRule: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    payment: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    deal: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    payout: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    ledgerEntry: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
    },
    dealTimelineEvent: {
      create: vi.fn(),
    },
    notification: {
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

import { PaymentService } from '../index';
import { setStripeClientForTesting, isSafeRedirectUrl } from '../stripe-client';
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
    PLATFORM_FEE_PERCENT: '4.0',
    PLATFORM_FIXED_FEE_CENTS: '30',
    PLATFORM_MIN_FEE_CENTS: '50',
    PLATFORM_MAX_FEE_CENTS: '10000',
    PLATFORM_CURRENCY: 'USD',
    PAYOUT_DELAY_DAYS_DOMESTIC: '2',
    PAYOUT_DELAY_DAYS_INTERNATIONAL: '7',
  });
}

describe('PaymentService', () => {
  let service: PaymentService;
  let mockStripe: any;

  beforeEach(() => {
    vi.clearAllMocks();
    resetConfig();
    configureEnv();
    mockPrisma.feeRule.findMany.mockResolvedValue([]);
    mockPrisma.ledgerEntry.findFirst.mockResolvedValue(null);
    mockPrisma.payout.findUnique.mockResolvedValue(null);

    mockStripe = {
      accounts: {
        create: vi.fn(),
        retrieve: vi.fn(),
        createLoginLink: vi.fn(),
      },
      accountLinks: {
        create: vi.fn(),
      },
      paymentIntents: {
        create: vi.fn(),
        retrieve: vi.fn(),
        confirm: vi.fn(),
        capture: vi.fn(),
        cancel: vi.fn(),
      },
      refunds: {
        create: vi.fn(),
      },
    };
    setStripeClientForTesting(mockStripe);
    service = new PaymentService();
  });

  afterEach(() => {
    setStripeClientForTesting(null);
    resetConfig();
  });

  it('prevents open redirects in onboarding URLs', async () => {
    expect(isSafeRedirectUrl('http://localhost:5173/settings', 'http://localhost:5173')).toBe(true);
    expect(isSafeRedirectUrl('https://evil.example/phish', 'http://localhost:5173')).toBe(false);
    expect(isSafeRedirectUrl('javascript:alert(1)', 'http://localhost:5173')).toBe(false);

    await expect(
      service.createAccountLink('acct_1', 'https://evil.example/r', 'http://localhost:5173/ok')
    ).rejects.toThrow('origin');
  });

  it('creates Connect account idempotently and derives ACTIVE/RESTRICTED/REJECTED accurately', async () => {
    mockPrisma.stripeAccount.findUnique.mockResolvedValueOnce(null);
    mockStripe.accounts.create.mockResolvedValueOnce({
      id: 'acct_123',
      default_currency: 'usd',
      charges_enabled: false,
      payouts_enabled: false,
      details_submitted: false,
      capabilities: {},
      requirements: {},
    });

    const acc = await service.createConnectAccount('u1', 'seller@example.com', 'us');
    expect(acc.id).toBe('acct_123');
    expect(mockStripe.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'express', country: 'US' }),
      expect.objectContaining({ idempotencyKey: expect.stringMatching(/^ep_/) })
    );

    // RESTRICTED: details_submitted=true, charges_enabled=false
    mockPrisma.stripeAccount.findUnique.mockResolvedValueOnce({
      userId: 'u1',
      stripeAccountId: 'acct_123',
      accountType: 'EXPRESS',
    });
    mockStripe.accounts.retrieve.mockResolvedValueOnce({
      id: 'acct_123',
      details_submitted: true,
      charges_enabled: false,
      payouts_enabled: false,
      capabilities: {},
      requirements: { currently_due: ['external_account'], disabled_reason: 'requirements.past_due' },
    });
    const restricted = await service.getAccountStatus('u1');
    expect(restricted.status).toBe('RESTRICTED');
    expect(restricted.onboardingComplete).toBe(false);
    expect(restricted.currentlyDue).toEqual(['external_account']);

    // REJECTED
    mockPrisma.stripeAccount.findUnique.mockResolvedValueOnce({
      userId: 'u1',
      stripeAccountId: 'acct_123',
      accountType: 'EXPRESS',
    });
    mockStripe.accounts.retrieve.mockResolvedValueOnce({
      id: 'acct_123',
      details_submitted: true,
      charges_enabled: false,
      payouts_enabled: false,
      capabilities: {},
      requirements: { disabled_reason: 'rejected.fraud' },
    });
    const rejected = await service.getAccountStatus('u1');
    expect(rejected.status).toBe('REJECTED');
  });

  it('rejects PaymentIntent creation for unsupported currency or un-onboarded seller', async () => {
    await expect(
      service.createPaymentIntent({
        dealId: 'd1',
        amountCents: 10000n,
        currency: 'BTC',
        buyerId: 'b1',
        sellerId: 's1',
      })
    ).rejects.toThrow('Unsupported currency');

    mockPrisma.stripeAccount.findUnique.mockResolvedValueOnce({ chargesEnabled: false });
    await expect(
      service.createPaymentIntent({
        dealId: 'd1',
        amountCents: 10000n,
        currency: 'USD',
        buyerId: 'b1',
        sellerId: 's1',
      })
    ).rejects.toThrow('onboarding');
  });

  it('creates manual-capture PaymentIntent with fee breakdown and idempotently reuses it', async () => {
    mockPrisma.stripeAccount.findUnique.mockResolvedValue({
      stripeAccountId: 'acct_seller',
      chargesEnabled: true,
    });
    mockPrisma.payment.findFirst.mockResolvedValueOnce(null);
    mockStripe.paymentIntents.create.mockResolvedValueOnce({
      id: 'pi_1',
      client_secret: 'sec_1',
      status: 'requires_payment_method',
    });
    mockPrisma.payment.create.mockResolvedValueOnce({ id: 'pay_1' });

    const created = await service.createPaymentIntent({
      dealId: 'deal_1',
      amountCents: 10000n,
      currency: 'USD',
      feePayer: 'BUYER',
      buyerId: 'b1',
      sellerId: 's1',
    });

    expect(created.reused).toBe(false);
    expect(mockStripe.paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 10430,
        currency: 'usd',
        capture_method: 'manual',
        application_fee_amount: 430,
        transfer_data: { destination: 'acct_seller' },
      }),
      expect.objectContaining({ idempotencyKey: expect.stringMatching(/^ep_/) })
    );

    // Second call reuses existing PaymentIntent instead of creating duplicate row
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      providerPaymentId: 'pi_1',
      amountCents: 10430n,
      currency: 'USD',
    });
    mockStripe.paymentIntents.retrieve.mockResolvedValueOnce({ id: 'pi_1', status: 'requires_payment_method' });

    const reused = await service.createPaymentIntent({
      dealId: 'deal_1',
      amountCents: 10000n,
      currency: 'USD',
      feePayer: 'BUYER',
      buyerId: 'b1',
      sellerId: 's1',
    });
    expect(reused.reused).toBe(true);
    expect(mockStripe.paymentIntents.create).toHaveBeenCalledTimes(1);
  });

  it('releaseFunds captures, updates state, writes PLATFORM_FEE ledger entry, and schedules payout', async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      providerPaymentId: 'pi_1',
      state: 'AUTHORIZED',
      amountCents: 10430n,
      applicationFeeCents: 430n,
      currency: 'USD',
      stripeAccountId: 'acct_seller',
      stripeChargeId: null,
      capturedAt: null,
    });
    mockPrisma.deal.findUnique.mockResolvedValueOnce({
      id: 'deal_1',
      sellerId: 's1',
      seller: { stripeAccount: { country: 'US', stripeAccountId: 'acct_seller' } },
    });
    mockStripe.paymentIntents.capture.mockResolvedValueOnce({ id: 'pi_1', latest_charge: 'ch_1' });
    mockPrisma.payout.create.mockResolvedValueOnce({ id: 'payout_1' });

    const res = await service.releaseFunds('deal_1', 'buyer_1');
    expect(res.payoutId).toBe('payout_1');
    expect(mockStripe.paymentIntents.capture).toHaveBeenCalledWith(
      'pi_1',
      undefined,
      expect.objectContaining({ idempotencyKey: expect.stringMatching(/^ep_/) })
    );
    expect(mockPrisma.ledgerEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ entryType: 'PLATFORM_FEE', amountCents: 430n }),
      })
    );
    expect(mockPrisma.payout.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: 'SCHEDULED', netCents: 10000n }),
      })
    );
  });

  it('cancels uncaptured holds instead of calling refund, and validates partial refund bounds', async () => {
    // Uncaptured full cancel
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      providerPaymentId: 'pi_1',
      state: 'AUTHORIZED',
      amountCents: 10000n,
      refundedAmountCents: 0n,
    });
    mockStripe.paymentIntents.cancel.mockResolvedValueOnce({ id: 'pi_1', status: 'canceled' });
    const cancelRes = await service.refundOrCancelPayment('deal_1', { reason: 'changed_mind' });
    expect(cancelRes.mode).toBe('canceled');
    expect(mockStripe.refunds.create).not.toHaveBeenCalled();

    // Uncaptured partial refund rejected cleanly
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      providerPaymentId: 'pi_1',
      state: 'AUTHORIZED',
      amountCents: 10000n,
      refundedAmountCents: 0n,
    });
    await expect(
      service.refundOrCancelPayment('deal_1', { amountCents: 5000n })
    ).rejects.toThrow('Partial refund');

    // Over-refund rejected
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      providerPaymentId: 'pi_1',
      state: 'PARTIALLY_REFUNDED',
      amountCents: 10000n,
      refundedAmountCents: 7000n,
    });
    await expect(
      service.refundOrCancelPayment('deal_1', { amountCents: 4000n })
    ).rejects.toThrow('remaining refundable');

    // Valid partial refund reverses transfer
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      providerPaymentId: 'pi_1',
      state: 'PARTIALLY_REFUNDED',
      amountCents: 10000n,
      refundedAmountCents: 7000n,
    });
    mockStripe.refunds.create.mockResolvedValueOnce({ id: 're_1' });
    const refRes = await service.refundOrCancelPayment('deal_1', { amountCents: 3000n });
    expect(refRes.mode).toBe('refunded');
    expect(mockStripe.refunds.create).toHaveBeenCalledWith(
      expect.objectContaining({ payment_intent: 'pi_1', amount: 3000, reverse_transfer: true }),
      expect.any(Object)
    );
  });

  it('rejects Express login links for Standard accounts', async () => {
    mockPrisma.stripeAccount.findUnique.mockResolvedValueOnce({ accountType: 'STANDARD' });
    await expect(service.createDashboardLink('acct_std')).rejects.toThrow('Standard');
  });
});
