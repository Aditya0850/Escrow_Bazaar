import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Stripe from 'stripe';

const mockPrisma = vi.hoisted(() => {
  const db: any = {
    webhookEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    payment: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    deal: {
      update: vi.fn(),
    },
    payout: {
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    stripeAccount: {
      findUnique: vi.fn(),
      update: vi.fn(),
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

import { handleStripeWebhookEvent, MAX_WEBHOOK_ATTEMPTS } from '../webhooks';
import { setStripeClientForTesting } from '../stripe-client';

function makeEvent(id: string, type: string, object: any): Stripe.Event {
  return {
    id,
    object: 'event',
    type,
    data: { object },
  } as unknown as Stripe.Event;
}

describe('Stripe Webhook Processor', () => {
  let mockStripe: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.ledgerEntry.findFirst.mockResolvedValue(null);
    mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
    mockPrisma.webhookEvent.create.mockImplementation(async ({ data }: any) => ({
      id: 'we_1',
      ...data,
    }));
    mockPrisma.webhookEvent.update.mockImplementation(async ({ data }: any) => ({
      id: 'we_1',
      ...data,
    }));

    mockStripe = {
      charges: { retrieve: vi.fn() },
      webhooks: new Stripe('sk_test_dummy', { apiVersion: '2025-02-24.acacia' }).webhooks,
    };
    setStripeClientForTesting(mockStripe);
  });

  afterEach(() => {
    setStripeClientForTesting(null);
  });

  it('verifies raw-body Stripe signatures and rejects tampered payloads', () => {
    const secret = 'whsec_unit_test_secret';
    const rawPayload = JSON.stringify({ id: 'evt_sig_1', type: 'payment_intent.succeeded' });
    const header = mockStripe.webhooks.generateTestHeaderString({
      payload: rawPayload,
      secret,
    });

    const verified = mockStripe.webhooks.constructEvent(Buffer.from(rawPayload), header, secret);
    expect(verified.id).toBe('evt_sig_1');

    expect(() =>
      mockStripe.webhooks.constructEvent(Buffer.from(rawPayload + ' '), header, secret)
    ).toThrow();
  });

  it('deduplicates already-processed event IDs', async () => {
    mockPrisma.webhookEvent.findUnique.mockResolvedValueOnce({
      id: 'we_existing',
      eventId: 'evt_dup',
      status: 'PROCESSED',
    });

    const res = await handleStripeWebhookEvent(makeEvent('evt_dup', 'payment_intent.succeeded', {}));
    expect(res.duplicate).toBe(true);
    expect(mockPrisma.payment.findFirst).not.toHaveBeenCalled();
  });

  it('marks manual-capture payment AUTHORIZED on amount_capturable_updated', async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      state: 'CREATED',
      authorizedAt: null,
      stripeChargeId: null,
      deal: { state: 'PAYMENT_PENDING', buyerId: 'b1', sellerId: 's1' },
    });

    await handleStripeWebhookEvent(
      makeEvent('evt_auth', 'payment_intent.amount_capturable_updated', {
        id: 'pi_1',
        amount_capturable: 10000,
        latest_charge: 'ch_1',
      })
    );

    expect(mockPrisma.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: 'AUTHORIZED', stripeChargeId: 'ch_1' }),
      })
    );
    expect(mockPrisma.deal.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { state: 'PAYMENT_AUTHORIZED' } })
    );
  });

  it('never downgrades RELEASED payment when delayed payment_intent.succeeded arrives', async () => {
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      state: 'RELEASED',
      stripeChargeId: 'ch_1',
      deal: { state: 'RELEASED' },
    });

    await handleStripeWebhookEvent(
      makeEvent('evt_succ_late', 'payment_intent.succeeded', {
        id: 'pi_1',
        latest_charge: 'ch_1',
      })
    );

    expect(mockPrisma.payment.update).not.toHaveBeenCalled();
  });

  it('handles sequential partial charge.refunded events without double-counting', async () => {
    // First partial refund: 3000 of 10000
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      state: 'RELEASED',
      amountCents: 10000n,
      refundedAmountCents: 0n,
      refundedAt: null,
      stripeChargeId: 'ch_1',
      deal: { state: 'RELEASED' },
    });

    await handleStripeWebhookEvent(
      makeEvent('evt_ref_1', 'charge.refunded', {
        id: 'ch_1',
        payment_intent: 'pi_1',
        amount_refunded: 3000,
        refunded: false,
        currency: 'usd',
      })
    );

    expect(mockPrisma.payment.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          state: 'PARTIALLY_REFUNDED',
          refundedAmountCents: 3000n,
        }),
      })
    );
    expect(mockPrisma.ledgerEntry.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ entryType: 'BUYER_REFUND', amountCents: -3000n }),
      })
    );

    // Second partial refund: cumulative 7000 -> delta MUST be 4000, NOT 7000!
    mockPrisma.payment.findFirst.mockResolvedValueOnce({
      id: 'pay_1',
      dealId: 'deal_1',
      state: 'PARTIALLY_REFUNDED',
      amountCents: 10000n,
      refundedAmountCents: 3000n,
      refundedAt: new Date(),
      stripeChargeId: 'ch_1',
      deal: { state: 'RELEASED' },
    });

    await handleStripeWebhookEvent(
      makeEvent('evt_ref_2', 'charge.refunded', {
        id: 'ch_1',
        payment_intent: 'pi_1',
        amount_refunded: 7000,
        refunded: false,
        currency: 'usd',
      })
    );

    expect(mockPrisma.payment.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          state: 'PARTIALLY_REFUNDED',
          refundedAmountCents: 7000n,
        }),
      })
    );
    expect(mockPrisma.ledgerEntry.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ entryType: 'BUYER_REFUND', amountCents: -4000n }),
      })
    );
  });

  it('resolves transfer.source_transaction Charge ID to PaymentIntent', async () => {
    mockPrisma.payment.findFirst
      .mockResolvedValueOnce(null) // not found by stripeChargeId yet
      .mockResolvedValueOnce({ id: 'pay_1', stripeChargeId: null }); // found by providerPaymentId
    mockStripe.charges.retrieve.mockResolvedValueOnce({ id: 'ch_99', payment_intent: 'pi_99' });

    await handleStripeWebhookEvent(
      makeEvent('evt_tr', 'transfer.created', {
        id: 'tr_99',
        source_transaction: 'ch_99',
      })
    );

    expect(mockStripe.charges.retrieve).toHaveBeenCalledWith('ch_99');
    expect(mockPrisma.payment.update).toHaveBeenCalledWith({
      where: { id: 'pay_1' },
      data: { stripeTransferId: 'tr_99', stripeChargeId: 'ch_99' },
    });
  });

  it('moves failing event to DEAD_LETTER after MAX_WEBHOOK_ATTEMPTS', async () => {
    mockPrisma.webhookEvent.findUnique.mockResolvedValueOnce({
      id: 'we_fail',
      eventId: 'evt_fail',
      status: 'FAILED',
      attempts: MAX_WEBHOOK_ATTEMPTS - 1,
    });
    mockPrisma.webhookEvent.update.mockResolvedValueOnce({
      id: 'we_fail',
      eventId: 'evt_fail',
      status: 'PROCESSING',
      attempts: MAX_WEBHOOK_ATTEMPTS,
    });
    mockPrisma.payment.findFirst.mockRejectedValueOnce(new Error('DB transient error'));

    await expect(
      handleStripeWebhookEvent(makeEvent('evt_fail', 'payment_intent.succeeded', { id: 'pi_x' }))
    ).rejects.toThrow('DB transient error');

    expect(mockPrisma.webhookEvent.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'DEAD_LETTER' }),
      })
    );
  });

  it('ignores unknown account.updated gracefully', async () => {
    mockPrisma.stripeAccount.findUnique.mockResolvedValueOnce(null);
    await expect(
      handleStripeWebhookEvent(
        makeEvent('evt_acc', 'account.updated', { id: 'acct_unknown', details_submitted: true })
      )
    ).resolves.toEqual({ received: true, eventId: 'evt_acc' });
    expect(mockPrisma.stripeAccount.update).not.toHaveBeenCalled();
  });
});
