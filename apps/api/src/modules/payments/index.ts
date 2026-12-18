import Stripe from 'stripe';
import { prisma } from '../../shared/infrastructure/database';
import { TRPCError } from '@trpc/server';
import { env } from '../../config/schema';
import { DealState, PaymentStatus, Prisma } from '@prisma/client';

/**
 * PaymentService - Handles all Stripe Connect payment operations for escrow
 *
 * Importers: payments router, deals module, webhook handler
 * Stripe API: PaymentIntents, Connect Accounts, Webhooks, Transfers, Refunds
 * Prisma models: Payment, StripeAccount, Deal, DealTimeline
 */
export class PaymentService {
  private stripe: Stripe;

  constructor() {
    this.stripe = new Stripe(env.STRIPE_SECRET_KEY, {
      apiVersion: '2024-12-18.acacia',
      typescript: true,
    });
  }

  /**
   * Create a Stripe Connect account for a user (seller)
   */
  async createConnectAccount(userId: string, email: string, country: string = 'US'): Promise<Stripe.Account> {
    const existingAccount = await prisma.stripeAccount.findUnique({
      where: { userId },
    });

    if (existingAccount) {
      return this.stripe.accounts.retrieve(existingAccount.stripeAccountId);
    }

    const account = await this.stripe.accounts.create({
      type: 'express',
      email,
      country,
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true },
      },
      business_type: 'individual',
      metadata: { userId },
    });

    await prisma.stripeAccount.create({
      data: {
        userId,
        stripeAccountId: account.id,
        status: 'PENDING',
        capabilities: {},
      },
    });

    return account;
  }

  /**
   * Create an account link for onboarding
   */
  async createAccountLink(
    accountId: string,
    refreshUrl: string,
    returnUrl: string
  ): Promise<Stripe.AccountLink> {
    return this.stripe.accountLinks.create({
      account: accountId,
      refresh_url: refreshUrl,
      return_url: returnUrl,
      type: 'account_onboarding',
    });
  }

  /**
   * Get Connect account status
   */
  async getAccountStatus(userId: string): Promise<{
    account: Stripe.Account | null;
    onboardingComplete: boolean;
    chargesEnabled: boolean;
    payoutsEnabled: boolean;
  }> {
    const dbAccount = await prisma.stripeAccount.findUnique({
      where: { userId },
    });

    if (!dbAccount) {
      return { account: null, onboardingComplete: false, chargesEnabled: false, payoutsEnabled: false };
    }

    const account = await this.stripe.accounts.retrieve(dbAccount.stripeAccountId);

    await prisma.stripeAccount.update({
      where: { userId },
      data: {
        status: account.details_submitted ? 'ACTIVE' : 'PENDING',
        capabilities: account.capabilities as Prisma.InputJsonValue,
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        requirements: account.requirements as Prisma.InputJsonValue,
      },
    });

    return {
      account,
      onboardingComplete: account.details_submitted,
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled,
    };
  }

  /**
   * Create a PaymentIntent for escrow (manual capture = funds held)
   */
  async createPaymentIntent(params: {
    dealId: string;
    amountCents: number;
    currency: string;
    buyerId: string;
    sellerId: string;
    applicationFeePercent: number;
    metadata?: Record<string, string>;
  }): Promise<Stripe.PaymentIntent> {
    const sellerAccount = await prisma.stripeAccount.findUnique({
      where: { userId: params.sellerId },
    });

    if (!sellerAccount || !sellerAccount.chargesEnabled) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Seller has not completed Stripe onboarding',
      });
    }

    const applicationFeeAmount = Math.round(
      (params.amountCents * params.applicationFeePercent) / 100
    );

    const paymentIntent = await this.stripe.paymentIntents.create({
      amount: params.amountCents,
      currency: params.currency.toLowerCase(),
      payment_method_types: ['card'],
      capture_method: 'manual', // Hold funds in escrow
      application_fee_amount: applicationFeeAmount,
      transfer_data: {
        destination: sellerAccount.stripeAccountId,
      },
      metadata: {
        dealId: params.dealId,
        buyerId: params.buyerId,
        sellerId: params.sellerId,
        ...params.metadata,
      },
    });

    await prisma.payment.create({
      data: {
        dealId: params.dealId,
        stripePaymentIntentId: paymentIntent.id,
        amountCents: params.amountCents,
        currency: params.currency,
        status: 'REQUIRES_PAYMENT_METHOD',
        applicationFeeCents: applicationFeeAmount,
        stripeAccountId: sellerAccount.stripeAccountId,
      },
    });

    return paymentIntent;
  }

  /**
   * Confirm a PaymentIntent (buyer completes payment)
   */
  async confirmPaymentIntent(
    paymentIntentId: string,
    paymentMethodId: string
  ): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.confirm(paymentIntentId, {
      payment_method: paymentMethodId,
    });
  }

  /**
   * Capture funds (move from authorized to captured - release to seller)
   */
  async capturePayment(paymentIntentId: string, amountCents?: number): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.capture(paymentIntentId, {
      amount_to_capture: amountCents,
    });
  }

  /**
   * Cancel a PaymentIntent (refund to buyer)
   */
  async cancelPayment(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.cancel(paymentIntentId);
  }

  /**
   * Create a refund
   */
  async createRefund(params: {
    paymentIntentId: string;
    amountCents?: number;
    reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
    metadata?: Record<string, string>;
  }): Promise<Stripe.Refund> {
    return this.stripe.refunds.create({
      payment_intent: params.paymentIntentId,
      amount: params.amountCents,
      reason: params.reason,
      metadata: params.metadata,
    });
  }

  /**
   * Handle Stripe webhook events
   */
  async handleWebhook(event: Stripe.Event): Promise<void> {
    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.handlePaymentSucceeded(event.data.object as Stripe.PaymentIntent);
        break;
      case 'payment_intent.payment_failed':
        await this.handlePaymentFailed(event.data.object as Stripe.PaymentIntent);
        break;
      case 'payment_intent.canceled':
        await this.handlePaymentCanceled(event.data.object as Stripe.PaymentIntent);
        break;
      case 'charge.refunded':
        await this.handleChargeRefunded(event.data.object as Stripe.Charge);
        break;
      case 'account.updated':
        await this.handleAccountUpdated(event.data.object as Stripe.Account);
        break;
      case 'transfer.created':
        await this.handleTransferCreated(event.data.object as Stripe.Transfer);
        break;
      case 'transfer.failed':
        await this.handleTransferFailed(event.data.object as Stripe.Transfer);
        break;
    }
  }

  private async handlePaymentSucceeded(paymentIntent: Stripe.PaymentIntent): Promise<void> {
    const payment = await prisma.payment.findUnique({
      where: { stripePaymentIntentId: paymentIntent.id },
      include: { deal: true },
    });

    if (!payment) return;

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'SUCCEEDED',
          capturedAt: new Date(),
        },
      });

      if (payment.deal.state === 'ACCEPTED' || payment.deal.state === 'PAYMENT_PENDING') {
        await tx.deal.update({
          where: { id: payment.dealId },
          data: { state: 'PAYMENT_AUTHORIZED' },
        });

        await tx.dealTimeline.create({
          data: {
            dealId: payment.dealId,
            eventType: 'PAYMENT_AUTHORIZED',
            metadata: { paymentIntentId: paymentIntent.id },
          },
        });
      }
    });
  }

  private async handlePaymentFailed(paymentIntent: Stripe.PaymentIntent): Promise<void> {
    const payment = await prisma.payment.findUnique({
      where: { stripePaymentIntentId: paymentIntent.id },
    });

    if (!payment) return;

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: 'FAILED',
        failureReason: paymentIntent.last_payment_error?.message,
      },
    });
  }

  private async handlePaymentCanceled(paymentIntent: Stripe.PaymentIntent): Promise<void> {
    const payment = await prisma.payment.findUnique({
      where: { stripePaymentIntentId: paymentIntent.id },
      include: { deal: true },
    });

    if (!payment) return;

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'CANCELED' },
      });

      if (payment.deal.state === 'PAYMENT_AUTHORIZED') {
        await tx.deal.update({
          where: { id: payment.dealId },
          data: { state: 'ACCEPTED' },
        });
      }
    });
  }

  private async handleChargeRefunded(charge: Stripe.Charge): Promise<void> {
    const payment = await prisma.payment.findUnique({
      where: { stripePaymentIntentId: charge.payment_intent as string },
      include: { deal: true },
    });

    if (!payment) return;

    const refundAmountCents = charge.amount_refunded;

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: refundAmountCents === payment.amountCents ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          refundedAmountCents: { increment: refundAmountCents },
        },
      });

      if (payment.deal && refundAmountCents === payment.amountCents) {
        await tx.deal.update({
          where: { id: payment.dealId },
          data: { state: 'REFUNDED' },
        });

        await tx.dealTimeline.create({
          data: {
            dealId: payment.dealId,
            eventType: 'PAYMENT_REFUNDED',
            metadata: { refundAmountCents },
          },
        });
      }
    });
  }

  private async handleAccountUpdated(account: Stripe.Account): Promise<void> {
    await prisma.stripeAccount.update({
      where: { stripeAccountId: account.id },
      data: {
        status: account.details_submitted ? 'ACTIVE' : 'PENDING',
        capabilities: account.capabilities as Prisma.InputJsonValue,
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        requirements: account.requirements as Prisma.InputJsonValue,
      },
    });
  }

  private async handleTransferCreated(transfer: Stripe.Transfer): Promise<void> {
    const payment = await prisma.payment.findFirst({
      where: { stripePaymentIntentId: transfer.source_transaction as string },
    });

    if (payment) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { transferId: transfer.id },
      });
    }
  }

  private async handleTransferFailed(transfer: Stripe.Transfer): Promise<void> {
    console.error('Transfer failed:', transfer.id, transfer.failure_message);
  }

  /**
   * Get payment by deal ID
   */
  async getPaymentByDeal(dealId: string) {
    return prisma.payment.findFirst({
      where: { dealId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Release funds to seller (called when buyer accepts delivery)
   */
  async releaseFunds(dealId: string): Promise<void> {
    const payment = await this.getPaymentByDeal(dealId);
    if (!payment || payment.status !== 'SUCCEEDED') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Payment not found or not in correct state',
      });
    }

    await this.capturePayment(payment.stripePaymentIntentId);

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'RELEASED',
          releasedAt: new Date(),
        },
      });

      await tx.deal.update({
        where: { id: dealId },
        data: { state: 'RELEASED' },
      });

      await tx.dealTimeline.create({
        data: {
          dealId,
          eventType: 'FUNDS_RELEASED',
          metadata: { paymentIntentId: payment.stripePaymentIntentId },
        },
      });
    });
  }

  /**
   * Initiate dispute refund (called when dispute resolved in buyer's favor)
   */
  async disputeRefund(dealId: string, amountCents?: number): Promise<void> {
    const payment = await this.getPaymentByDeal(dealId);
    if (!payment || payment.status !== 'SUCCEEDED') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Payment not found or not in correct state',
      });
    }

    await this.createRefund({
      paymentIntentId: payment.stripePaymentIntentId,
      amountCents: amountCents || payment.amountCents,
      reason: 'requested_by_customer',
      metadata: { dealId, reason: 'dispute_resolution' },
    });
  }

  /**
   * Create Express Dashboard link for seller
   */
  async createDashboardLink(accountId: string): Promise<string> {
    const loginLink = await this.stripe.accounts.createLoginLink(accountId);
    return loginLink.url;
  }
}

export const paymentService = new PaymentService();