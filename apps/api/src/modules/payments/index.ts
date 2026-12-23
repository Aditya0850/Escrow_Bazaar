/**
 * PaymentService - Core Stripe Connect escrow operations
 *
 * Aligned with prisma/schema.prisma (UUIDs, BigInt minor units, PaymentState,
 * StripeAccount, FeeRule, LedgerEntry, Payout, DealTimelineEvent, WebhookEvent).
 */

import Stripe from 'stripe';
import { TRPCError } from '@trpc/server';
import {
  FeePayer,
  PaymentState,
  Prisma,
  StripeAccountStatus,
  StripeAccountType,
} from '../../generated/prisma';
import { Currency, toStripeAmount } from '@escrow-pigeon/shared';
import { prisma } from '../../shared/infrastructure/database';
import { getConfig } from '../../config/schema';
import {
  buildIdempotencyKey,
  extractStripeId,
  getStripeClient,
  isSafeRedirectUrl,
} from './stripe-client';
import { calculateFee, FeeBreakdown } from './fees';
import { appendLedgerEntry } from './ledger';
import { schedulePayoutForPayment } from './payouts';
import { deriveStripeAccountStatus, handleStripeWebhookEvent } from './webhooks';

export interface SerializedPayment {
  id: string;
  dealId: string;
  provider: string;
  providerPaymentId: string;
  amountCents: string;
  applicationFeeCents: string;
  refundedAmountCents: string;
  currency: string;
  state: PaymentState;
  stripeAccountId: string | null;
  stripeChargeId: string | null;
  stripeTransferId: string | null;
  authorizedAt: Date | null;
  capturedAt: Date | null;
  releasedAt: Date | null;
  refundedAt: Date | null;
  failedAt: Date | null;
  failureReason: string | null;
  createdAt: Date;
}

export interface ConnectAccountStatusResult {
  accountId: string | null;
  accountType: StripeAccountType | null;
  status: StripeAccountStatus | null;
  onboardingComplete: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  disabledReason: string | null;
  currentlyDue: string[];
  eventuallyDue: string[];
}

export class PaymentService {
  private get stripe(): Stripe {
    return getStripeClient();
  }

  /**
   * Create or retrieve a Stripe Connect account for a seller.
   */
  async createConnectAccount(
    userId: string,
    email: string,
    country: string = 'US',
    accountType: StripeAccountType = 'EXPRESS'
  ): Promise<Stripe.Account> {
    const existing = await prisma.stripeAccount.findUnique({
      where: { userId },
    });

    if (existing) {
      return this.stripe.accounts.retrieve(existing.stripeAccountId);
    }

    const normalizedCountry = country.trim().toUpperCase();
    const idempotencyKey = buildIdempotencyKey('connect_account', userId, normalizedCountry, accountType);

    const createParams: Stripe.AccountCreateParams =
      accountType === 'STANDARD'
        ? {
            type: 'standard',
            email,
            country: normalizedCountry,
            metadata: { userId },
          }
        : {
            type: 'express',
            email,
            country: normalizedCountry,
            capabilities: {
              card_payments: { requested: true },
              transfers: { requested: true },
            },
            business_type: 'individual',
            metadata: { userId },
          };

    const account = await this.stripe.accounts.create(createParams, { idempotencyKey });

    await prisma.stripeAccount.create({
      data: {
        userId,
        stripeAccountId: account.id,
        accountType,
        status: deriveStripeAccountStatus(account),
        country: normalizedCountry,
        defaultCurrency: (account.default_currency ?? 'usd').toUpperCase(),
        capabilities: (account.capabilities ?? {}) as Prisma.InputJsonValue,
        requirements: (account.requirements ?? {}) as Prisma.InputJsonValue,
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        detailsSubmitted: account.details_submitted,
        disabledReason: account.requirements?.disabled_reason ?? null,
      },
    });

    return account;
  }

  /**
   * Create a Stripe Connect onboarding link with open-redirect protection.
   */
  async createAccountLink(
    stripeAccountId: string,
    refreshUrl: string,
    returnUrl: string
  ): Promise<Stripe.AccountLink> {
    const config = getConfig();
    if (
      !isSafeRedirectUrl(refreshUrl, config.appUrl) ||
      !isSafeRedirectUrl(returnUrl, config.appUrl)
    ) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Onboarding redirect URLs must match the configured application origin',
      });
    }

    return this.stripe.accountLinks.create({
      account: stripeAccountId,
      refresh_url: refreshUrl,
      return_url: returnUrl,
      type: 'account_onboarding',
    });
  }

  /**
   * Retrieve and synchronize Connect account onboarding & payout status.
   */
  async getAccountStatus(userId: string): Promise<ConnectAccountStatusResult> {
    const dbAccount = await prisma.stripeAccount.findUnique({
      where: { userId },
    });

    if (!dbAccount) {
      return {
        accountId: null,
        accountType: null,
        status: null,
        onboardingComplete: false,
        chargesEnabled: false,
        payoutsEnabled: false,
        disabledReason: null,
        currentlyDue: [],
        eventuallyDue: [],
      };
    }

    const account = await this.stripe.accounts.retrieve(dbAccount.stripeAccountId);
    const derivedStatus = deriveStripeAccountStatus(account);
    const disabledReason = account.requirements?.disabled_reason ?? null;

    await prisma.stripeAccount.update({
      where: { userId },
      data: {
        status: derivedStatus,
        capabilities: (account.capabilities ?? {}) as Prisma.InputJsonValue,
        requirements: (account.requirements ?? {}) as Prisma.InputJsonValue,
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        detailsSubmitted: account.details_submitted,
        disabledReason,
      },
    });

    return {
      accountId: account.id,
      accountType: dbAccount.accountType,
      status: derivedStatus,
      onboardingComplete: derivedStatus === 'ACTIVE',
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled,
      disabledReason,
      currentlyDue: account.requirements?.currently_due ?? [],
      eventuallyDue: account.requirements?.eventually_due ?? [],
    };
  }

  /**
   * Create (or idempotently reuse) a manual-capture PaymentIntent for escrow.
   */
  async createPaymentIntent(params: {
    dealId: string;
    amountCents: bigint;
    currency: string;
    feePayer?: FeePayer;
    buyerId: string;
    sellerId: string;
    categoryId?: string;
    metadata?: Record<string, string>;
  }): Promise<{ paymentIntent: Stripe.PaymentIntent; fee: FeeBreakdown; paymentId: string; reused: boolean }> {
    const normalizedCurrency = params.currency.trim().toUpperCase();
    if (!Currency.isSupported(normalizedCurrency)) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: `Unsupported currency: ${normalizedCurrency}`,
      });
    }

    const sellerAccount = await prisma.stripeAccount.findUnique({
      where: { userId: params.sellerId },
    });

    if (!sellerAccount || !sellerAccount.chargesEnabled) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Seller has not completed Stripe Connect onboarding',
      });
    }

    const fee = await calculateFee({
      amountCents: params.amountCents,
      currency: normalizedCurrency,
      feePayer: params.feePayer ?? 'BUYER',
      categoryId: params.categoryId,
    });

    // Reuse existing active PaymentIntent for this deal if amount/currency match.
    const existing = await prisma.payment.findFirst({
      where: {
        dealId: params.dealId,
        provider: 'STRIPE',
        state: { in: ['CREATED', 'AUTHORIZED'] },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (
      existing &&
      existing.amountCents === fee.buyerChargeCents &&
      existing.currency.trim().toUpperCase() === normalizedCurrency
    ) {
      const pi = await this.stripe.paymentIntents.retrieve(existing.providerPaymentId);
      if (pi.status !== 'canceled') {
        return { paymentIntent: pi, fee, paymentId: existing.id, reused: true };
      }
    }

    const idempotencyKey = buildIdempotencyKey(
      'pi_create',
      params.dealId,
      fee.buyerChargeCents,
      normalizedCurrency,
      fee.applicationFeeCents
    );

    const paymentIntent = await this.stripe.paymentIntents.create(
      {
        amount: toStripeAmount(fee.buyerChargeCents),
        currency: normalizedCurrency.toLowerCase(),
        payment_method_types: ['card'],
        capture_method: 'manual', // Hold funds in escrow
        application_fee_amount: toStripeAmount(fee.applicationFeeCents),
        transfer_data: {
          destination: sellerAccount.stripeAccountId,
        },
        metadata: {
          dealId: params.dealId,
          buyerId: params.buyerId,
          sellerId: params.sellerId,
          feePayer: fee.feePayer,
          platformFeeCents: fee.platformFeeCents.toString(),
          ...params.metadata,
        },
      },
      { idempotencyKey }
    );

    const payment = await prisma.payment.create({
      data: {
        dealId: params.dealId,
        provider: 'STRIPE',
        providerPaymentId: paymentIntent.id,
        amountCents: fee.buyerChargeCents,
        applicationFeeCents: fee.applicationFeeCents,
        refundedAmountCents: 0n,
        currency: normalizedCurrency,
        state: 'CREATED',
        stripeAccountId: sellerAccount.stripeAccountId,
        idempotencyKey,
        metadataJson: {
          dealAmountCents: fee.amountCents.toString(),
          buyerFeeCents: fee.buyerFeeCents.toString(),
          sellerFeeCents: fee.sellerFeeCents.toString(),
          sellerNetCents: fee.sellerNetCents.toString(),
          feePayer: fee.feePayer,
          feeRuleId: fee.ruleId,
          feeRuleName: fee.ruleName,
        },
      },
    });

    return { paymentIntent, fee, paymentId: payment.id, reused: false };
  }

  /**
   * Confirm a PaymentIntent using a client-tokenized PaymentMethod ID (SAQ A).
   */
  async confirmPaymentIntent(
    paymentIntentId: string,
    paymentMethodId: string
  ): Promise<Stripe.PaymentIntent> {
    const idempotencyKey = buildIdempotencyKey('pi_confirm', paymentIntentId, paymentMethodId);
    return this.stripe.paymentIntents.confirm(
      paymentIntentId,
      { payment_method: paymentMethodId },
      { idempotencyKey }
    );
  }

  /**
   * Capture funds held in escrow (manual capture -> transfer to seller account).
   */
  async capturePayment(
    paymentIntentId: string,
    amountCents?: bigint
  ): Promise<Stripe.PaymentIntent> {
    const idempotencyKey = buildIdempotencyKey(
      'pi_capture',
      paymentIntentId,
      amountCents?.toString() ?? 'full'
    );
    return this.stripe.paymentIntents.capture(
      paymentIntentId,
      amountCents !== undefined ? { amount_to_capture: toStripeAmount(amountCents) } : undefined,
      { idempotencyKey }
    );
  }

  /**
   * Cancel an uncaptured PaymentIntent (releases buyer hold immediately).
   */
  async cancelPayment(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    const idempotencyKey = buildIdempotencyKey('pi_cancel', paymentIntentId);
    return this.stripe.paymentIntents.cancel(paymentIntentId, undefined, { idempotencyKey });
  }

  /**
   * Create a refund on a captured payment.
   */
  async createRefund(params: {
    paymentIntentId: string;
    amountCents?: bigint;
    reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
    reverseTransfer?: boolean;
    refundApplicationFee?: boolean;
    metadata?: Record<string, string>;
  }): Promise<Stripe.Refund> {
    const idempotencyKey = buildIdempotencyKey(
      'refund',
      params.paymentIntentId,
      params.amountCents?.toString() ?? 'full',
      params.reason ?? 'requested_by_customer'
    );

    return this.stripe.refunds.create(
      {
        payment_intent: params.paymentIntentId,
        amount: params.amountCents !== undefined ? toStripeAmount(params.amountCents) : undefined,
        reason: params.reason,
        reverse_transfer: params.reverseTransfer ?? true,
        refund_application_fee: params.refundApplicationFee ?? false,
        metadata: params.metadata,
      },
      { idempotencyKey }
    );
  }

  /**
   * Delegate verified Stripe webhook events to the idempotent webhook processor.
   */
  async handleWebhook(event: Stripe.Event) {
    return handleStripeWebhookEvent(event);
  }

  /**
   * Get most recent payment for a deal.
   */
  async getPaymentByDeal(dealId: string) {
    return prisma.payment.findFirst({
      where: { dealId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Release escrowed funds to seller:
   * 1. Capture manual-hold PaymentIntent in Stripe
   * 2. Atomically update Payment, Deal, Timeline, LedgerEntry(PLATFORM_FEE)
   * 3. Schedule settlement-aware seller Payout (T+2 US / T+7 intl)
   */
  async releaseFunds(dealId: string, actorId?: string): Promise<{ payoutId: string }> {
    const payment = await this.getPaymentByDeal(dealId);
    if (!payment) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Payment not found for deal' });
    }

    if (payment.state !== 'AUTHORIZED') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: `Cannot release funds when payment is in state ${payment.state}`,
      });
    }

    const deal = await prisma.deal.findUnique({
      where: { id: dealId },
      include: { seller: { include: { stripeAccount: true } } },
    });
    if (!deal) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
    }

    const captured = await this.capturePayment(payment.providerPaymentId);
    const chargeId = extractStripeId(captured.latest_charge);
    const now = new Date();

    const sellerCountry = deal.seller.stripeAccount?.country ?? 'US';
    const stripeAccountId = payment.stripeAccountId ?? deal.seller.stripeAccount?.stripeAccountId ?? '';
    const netSellerCents = payment.amountCents - payment.applicationFeeCents;

    const payout = await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          state: 'RELEASED',
          capturedAt: payment.capturedAt ?? now,
          releasedAt: now,
          stripeChargeId: payment.stripeChargeId ?? chargeId,
        },
      });

      await tx.deal.update({
        where: { id: dealId },
        data: { state: 'RELEASED' },
      });

      if (payment.applicationFeeCents > 0n) {
        await appendLedgerEntry(tx, {
          dealId,
          paymentId: payment.id,
          entryType: 'PLATFORM_FEE',
          amountCents: payment.applicationFeeCents,
          currency: payment.currency,
          description: 'Platform escrow fee recognized on release',
          metadata: { paymentIntentId: payment.providerPaymentId },
        });
      }

      const scheduled = await schedulePayoutForPayment(tx, {
        dealId,
        sellerId: deal.sellerId,
        paymentId: payment.id,
        amountCents: payment.amountCents,
        feeCents: payment.applicationFeeCents,
        netCents: netSellerCents > 0n ? netSellerCents : 0n,
        currency: payment.currency,
        sellerCountry,
        stripeAccountId,
        fromDate: now,
      });

      await tx.dealTimelineEvent.create({
        data: {
          dealId,
          eventType: 'FUNDS_RELEASED',
          eventData: {
            paymentIntentId: payment.providerPaymentId,
            payoutId: scheduled.id,
            actorId: actorId ?? null,
          },
        },
      });

      return scheduled;
    });

    try {
      await prisma.notification.create({
        data: {
          userId: deal.sellerId,
          type: 'FUNDS_RELEASED',
          title: 'Funds Released',
          body: 'Buyer accepted delivery. Your payout has been scheduled.',
          dataJson: { dealId, payoutId: payout.id },
        },
      });
    } catch (err) {
      console.warn('[payments] Failed to send funds released notification:', err);
    }

    return { payoutId: payout.id };
  }

  /**
   * Safely refund or cancel a deal's payment:
   * - If uncaptured (AUTHORIZED): cancels hold (full refund) or rejects partial with clear error.
   * - If captured/released/partially refunded: validates remaining balance and issues refund.
   */
  async refundOrCancelPayment(
    dealId: string,
    params: {
      amountCents?: bigint;
      reason?: string;
      initiatedBy?: string;
      refundApplicationFee?: boolean;
    } = {}
  ): Promise<{ mode: 'canceled' | 'refunded'; amountCents: bigint }> {
    const payment = await this.getPaymentByDeal(dealId);
    if (!payment) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Payment not found for deal' });
    }

    if (payment.state === 'DISPUTED') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Cannot refund a payment with an active chargeback dispute',
      });
    }

    if (payment.state === 'AUTHORIZED') {
      if (params.amountCents !== undefined && params.amountCents < payment.amountCents) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'Partial refund is not supported while funds are only authorized; cancel full hold or capture reduced amount first',
        });
      }

      await this.cancelPayment(payment.providerPaymentId);

      await prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            state: 'VOIDED',
            refundedAt: new Date(),
          },
        });

        await tx.deal.update({
          where: { id: dealId },
          data: { state: 'REFUNDED' },
        });

        await tx.dealTimelineEvent.create({
          data: {
            dealId,
            eventType: 'PAYMENT_VOIDED',
            eventData: {
              paymentIntentId: payment.providerPaymentId,
              reason: params.reason ?? 'refund_requested',
              initiatedBy: params.initiatedBy ?? null,
            },
          },
        });
      });

      return { mode: 'canceled', amountCents: payment.amountCents };
    }

    if (
      payment.state !== 'CAPTURED' &&
      payment.state !== 'RELEASED' &&
      payment.state !== 'PARTIALLY_REFUNDED'
    ) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: `Cannot refund payment in state ${payment.state}`,
      });
    }

    const remainingRefundable = payment.amountCents - payment.refundedAmountCents;
    const refundAmount = params.amountCents ?? remainingRefundable;

    if (refundAmount <= 0n) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Refund amount must be positive' });
    }
    if (refundAmount > remainingRefundable) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: `Refund amount (${refundAmount}) exceeds remaining refundable balance (${remainingRefundable})`,
      });
    }

    await this.createRefund({
      paymentIntentId: payment.providerPaymentId,
      amountCents: refundAmount,
      reason: 'requested_by_customer',
      reverseTransfer: true,
      refundApplicationFee: params.refundApplicationFee ?? false,
      metadata: {
        dealId,
        reason: params.reason ?? 'refund_requested',
        initiatedBy: params.initiatedBy ?? 'system',
      },
    });

    // Authoritative Payment state & LedgerEntry updates happen via charge.refunded webhook;
    // record timeline event now for auditability.
    await prisma.dealTimelineEvent.create({
      data: {
        dealId,
        eventType: 'REFUND_INITIATED',
        eventData: {
          paymentIntentId: payment.providerPaymentId,
          amountCents: refundAmount.toString(),
          reason: params.reason ?? 'refund_requested',
          initiatedBy: params.initiatedBy ?? null,
        },
      },
    });

    return { mode: 'refunded', amountCents: refundAmount };
  }

  /**
   * Convenience wrapper used by admin dispute refund endpoints.
   */
  async disputeRefund(dealId: string, amountCents?: number, adminId?: string) {
    return this.refundOrCancelPayment(dealId, {
      amountCents: amountCents !== undefined ? BigInt(amountCents) : undefined,
      reason: 'dispute_resolution',
      initiatedBy: adminId,
      refundApplicationFee: true,
    });
  }

  /**
   * Create Express Dashboard login link for a seller.
   */
  async createDashboardLink(stripeAccountId: string): Promise<string> {
    const dbAccount = await prisma.stripeAccount.findUnique({
      where: { stripeAccountId },
    });
    if (dbAccount?.accountType === 'STANDARD') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Standard Stripe accounts access their dashboard directly at dashboard.stripe.com',
      });
    }
    const loginLink = await this.stripe.accounts.createLoginLink(stripeAccountId);
    return loginLink.url;
  }

  /**
   * Serializes a Payment Prisma record cleanly for tRPC responses.
   */
  serializePayment(payment: {
    id: string;
    dealId: string;
    provider: string;
    providerPaymentId: string;
    amountCents: bigint;
    applicationFeeCents: bigint;
    refundedAmountCents: bigint;
    currency: string;
    state: PaymentState;
    stripeAccountId: string | null;
    stripeChargeId: string | null;
    stripeTransferId: string | null;
    authorizedAt: Date | null;
    capturedAt: Date | null;
    releasedAt: Date | null;
    refundedAt: Date | null;
    failedAt: Date | null;
    failureReason: string | null;
    createdAt: Date;
  }): SerializedPayment {
    return {
      ...payment,
      amountCents: payment.amountCents.toString(),
      applicationFeeCents: payment.applicationFeeCents.toString(),
      refundedAmountCents: payment.refundedAmountCents.toString(),
    };
  }
}

export const paymentService = new PaymentService();
