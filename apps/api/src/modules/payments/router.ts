/**
 * paymentsRouter - tRPC procedures for Stripe Connect escrow payments
 *
 * Fixed:
 * - Imports from ../../shared/api/middleware (was non-existent ./trpc)
 * - Uses ctx.user (matching context.ts)
 * - Uses z.string().uuid() (matching prisma/schema.prisma)
 * - Adds multi-currency, fee preview, payouts, and chargeback admin endpoints
 */

import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import type { Prisma } from '@prisma/client';
import { Currency, getSupportedCurrencies } from '@escrow-pigeon/shared';
import { router, publicProcedure, protectedProcedure, adminProcedure } from '../../shared/api/middleware';
import { paymentService } from './index';
import { calculateFee } from './fees';
import { getSellerPayouts } from './payouts';
import { listChargebacks, submitChargebackEvidence } from './chargebacks';

export const paymentsRouter = router({
  /**
   * List supported currencies with decimal precision & minimum amounts.
   */
  getSupportedCurrencies: publicProcedure.query(() => {
    return getSupportedCurrencies();
  }),

  /**
   * Preview platform fee breakdown for a deal amount/currency/feePayer.
   */
  calculateFeePreview: protectedProcedure
    .input(
      z.object({
        amountCents: z.number().int().positive(),
        currency: z.string().length(3).refine((c) => Currency.isSupported(c), {
          message: 'Unsupported currency',
        }),
        feePayer: z.enum(['BUYER', 'SELLER', 'SPLIT']).default('BUYER'),
        categoryId: z.string().uuid().optional(),
      })
    )
    .query(async ({ input }) => {
      const breakdown = await calculateFee({
        amountCents: BigInt(input.amountCents),
        currency: input.currency,
        feePayer: input.feePayer,
        categoryId: input.categoryId,
      });

      return {
        amountCents: breakdown.amountCents.toString(),
        currency: breakdown.currency,
        feePayer: breakdown.feePayer,
        platformFeeCents: breakdown.platformFeeCents.toString(),
        buyerFeeCents: breakdown.buyerFeeCents.toString(),
        sellerFeeCents: breakdown.sellerFeeCents.toString(),
        buyerChargeCents: breakdown.buyerChargeCents.toString(),
        sellerNetCents: breakdown.sellerNetCents.toString(),
        ruleId: breakdown.ruleId,
        ruleName: breakdown.ruleName,
      };
    }),

  /**
   * Create or retrieve Stripe Connect account for the current seller.
   */
  createConnectAccount: protectedProcedure
    .input(
      z.object({
        country: z.string().length(2).default('US'),
        accountType: z.enum(['EXPRESS', 'STANDARD']).default('EXPRESS'),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const account = await paymentService.createConnectAccount(
        ctx.user.id,
        ctx.user.email,
        input.country,
        input.accountType
      );
      return { accountId: account.id };
    }),

  /**
   * Generate Stripe Connect onboarding link (origin-validated).
   */
  getOnboardingLink: protectedProcedure
    .input(
      z.object({
        refreshUrl: z.string().url(),
        returnUrl: z.string().url(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const dbAccount = await ctx.prisma.stripeAccount.findUnique({
        where: { userId: ctx.user.id },
      });

      if (!dbAccount) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Stripe Connect account not found. Create one first.',
        });
      }

      const accountLink = await paymentService.createAccountLink(
        dbAccount.stripeAccountId,
        input.refreshUrl,
        input.returnUrl
      );

      return { url: accountLink.url, expiresAt: accountLink.expires_at };
    }),

  /**
   * Retrieve & live-sync current user's Connect account status.
   */
  getAccountStatus: protectedProcedure.query(async ({ ctx }) => {
    return paymentService.getAccountStatus(ctx.user.id);
  }),

  /**
   * Get Express Dashboard login link for seller.
   */
  getDashboardLink: protectedProcedure.mutation(async ({ ctx }) => {
    const dbAccount = await ctx.prisma.stripeAccount.findUnique({
      where: { userId: ctx.user.id },
    });

    if (!dbAccount) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Stripe Connect account not found',
      });
    }

    const url = await paymentService.createDashboardLink(dbAccount.stripeAccountId);
    return { url };
  }),

  /**
   * Create (or reuse) a manual-capture PaymentIntent for a deal.
   */
  createPaymentIntent: protectedProcedure
    .input(
      z.object({
        dealId: z.string().uuid(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const deal = await ctx.prisma.deal.findUnique({
        where: { id: input.dealId },
        include: {
          agreements: { orderBy: { version: 'desc' }, take: 1 },
        },
      });

      if (!deal) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
      }

      if (deal.buyerId !== ctx.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the buyer can initiate payment' });
      }

      if (deal.state !== 'ACCEPTED' && deal.state !== 'PAYMENT_PENDING') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Deal must be in ACCEPTED or PAYMENT_PENDING state, current: ${deal.state}`,
        });
      }

      const latestAgreement = deal.agreements[0];
      if (!latestAgreement?.buyerAccepted || !latestAgreement?.sellerAccepted) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Both parties must accept the agreement before payment',
        });
      }

      const { paymentIntent, fee, paymentId, reused } = await paymentService.createPaymentIntent({
        dealId: deal.id,
        amountCents: deal.amountCents,
        currency: deal.currency,
        feePayer: deal.feePayer,
        buyerId: deal.buyerId,
        sellerId: deal.sellerId,
      });

      if (!reused) {
        await ctx.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          await tx.deal.update({
            where: { id: deal.id },
            data: { state: 'PAYMENT_PENDING', platformFeeCents: fee.platformFeeCents },
          });

          await tx.dealTimelineEvent.create({
            data: {
              dealId: deal.id,
              eventType: 'PAYMENT_INITIATED',
              eventData: {
                paymentId,
                paymentIntentId: paymentIntent.id,
                platformFeeCents: fee.platformFeeCents.toString(),
                buyerChargeCents: fee.buyerChargeCents.toString(),
              },
            },
          });
        });
      }

      return {
        paymentId,
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        reused,
        fee: {
          platformFeeCents: fee.platformFeeCents.toString(),
          buyerFeeCents: fee.buyerFeeCents.toString(),
          sellerFeeCents: fee.sellerFeeCents.toString(),
          buyerChargeCents: fee.buyerChargeCents.toString(),
          sellerNetCents: fee.sellerNetCents.toString(),
        },
      };
    }),

  /**
   * Confirm a PaymentIntent with a client-tokenized PaymentMethod ID.
   */
  confirmPayment: protectedProcedure
    .input(
      z.object({
        paymentIntentId: z.string().startsWith('pi_'),
        paymentMethodId: z.string().startsWith('pm_'),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const payment = await ctx.prisma.payment.findFirst({
        where: { provider: 'STRIPE', providerPaymentId: input.paymentIntentId },
        include: { deal: true },
      });

      if (!payment || payment.deal.buyerId !== ctx.user.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Not authorized to confirm this payment',
        });
      }

      const paymentIntent = await paymentService.confirmPaymentIntent(
        input.paymentIntentId,
        input.paymentMethodId
      );

      return {
        status: paymentIntent.status,
        clientSecret: paymentIntent.client_secret,
        nextAction: paymentIntent.next_action ?? null,
      };
    }),

  /**
   * Release escrowed funds to seller (buyer accepts delivery).
   */
  releaseFunds: protectedProcedure
    .input(
      z.object({
        dealId: z.string().uuid(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const deal = await ctx.prisma.deal.findUnique({ where: { id: input.dealId } });
      if (!deal) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
      }
      if (deal.buyerId !== ctx.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the buyer can release funds' });
      }
      if (deal.state !== 'DELIVERED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Funds can only be released when deal is in DELIVERED state',
        });
      }

      const { payoutId } = await paymentService.releaseFunds(deal.id, ctx.user.id);
      return { success: true, payoutId };
    }),

  /**
   * Request refund / cancel payment hold (buyer only, before delivery accepted).
   */
  requestRefund: protectedProcedure
    .input(
      z.object({
        dealId: z.string().uuid(),
        reason: z.string().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const deal = await ctx.prisma.deal.findUnique({ where: { id: input.dealId } });
      if (!deal) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
      }
      if (deal.buyerId !== ctx.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the buyer can request a refund' });
      }
      if (!['PAYMENT_AUTHORIZED', 'IN_PROGRESS'].includes(deal.state)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Refund can only be requested before delivery is accepted',
        });
      }

      const result = await paymentService.refundOrCancelPayment(deal.id, {
        reason: input.reason,
        initiatedBy: ctx.user.id,
      });
      return {
        success: true,
        mode: result.mode,
        amountCents: result.amountCents.toString(),
      };
    }),

  /**
   * Get payment details for a deal (buyer or seller).
   */
  getPayment: protectedProcedure
    .input(
      z.object({
        dealId: z.string().uuid(),
      })
    )
    .query(async ({ ctx, input }) => {
      const deal = await ctx.prisma.deal.findUnique({ where: { id: input.dealId } });
      if (!deal) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
      }
      if (deal.buyerId !== ctx.user.id && deal.sellerId !== ctx.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to view this payment' });
      }

      const payment = await paymentService.getPaymentByDeal(deal.id);
      if (!payment) return null;

      return paymentService.serializePayment(payment);
    }),

  /**
   * Seller payout history.
   */
  getMyPayouts: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).default(20) }).optional())
    .query(async ({ ctx, input }) => {
      return getSellerPayouts(ctx.user.id, input?.limit ?? 20);
    }),

  /**
   * Admin: list payments with cursor pagination and filters.
   */
  listPayments: adminProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(100).default(20),
        cursor: z.string().uuid().optional(),
        state: z
          .enum([
            'CREATED',
            'AUTHORIZED',
            'CAPTURED',
            'HELD',
            'RELEASED',
            'SETTLED',
            'FAILED',
            'VOIDED',
            'PARTIALLY_REFUNDED',
            'REFUNDED',
            'DISPUTED',
          ])
          .optional(),
        dealId: z.string().uuid().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const where: Prisma.PaymentWhereInput = {
        ...(input.state ? { state: input.state } : {}),
        ...(input.dealId ? { dealId: input.dealId } : {}),
      };

      const payments = await ctx.prisma.payment.findMany({
        where,
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        orderBy: { createdAt: 'desc' },
        include: {
          deal: {
            select: {
              id: true,
              state: true,
              buyer: { select: { id: true, email: true } },
              seller: { select: { id: true, email: true } },
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (payments.length > input.limit) {
        nextCursor = payments.pop()!.id;
      }

      return {
        items: payments.map((p: (typeof payments)[number]) => ({
          ...paymentService.serializePayment(p),
          deal: p.deal,
        })),
        nextCursor,
      };
    }),

  /**
   * Admin: manually release funds (e.g., dispute resolved in seller favor).
   */
  adminReleaseFunds: adminProcedure
    .input(z.object({ dealId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { payoutId } = await paymentService.releaseFunds(input.dealId, ctx.user.id);

      await ctx.prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'ADMIN_FUNDS_RELEASED',
          resource: 'DEAL',
          resourceId: input.dealId,
          metadata: { payoutId },
        },
      });

      return { success: true, payoutId };
    }),

  /**
   * Admin: process full or partial dispute refund.
   */
  adminDisputeRefund: adminProcedure
    .input(
      z.object({
        dealId: z.string().uuid(),
        amountCents: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const result = await paymentService.disputeRefund(input.dealId, input.amountCents, ctx.user.id);

      await ctx.prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'ADMIN_DISPUTE_REFUND',
          resource: 'DEAL',
          resourceId: input.dealId,
          metadata: { mode: result.mode, amountCents: result.amountCents.toString() },
        },
      });

      return {
        success: true,
        mode: result.mode,
        amountCents: result.amountCents.toString(),
      };
    }),

  /**
   * Admin: list active/historical Stripe chargebacks.
   */
  listChargebacks: adminProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(100).default(20),
        cursor: z.string().uuid().optional(),
      })
    )
    .query(async ({ input }) => {
      return listChargebacks(input);
    }),

  /**
   * Admin: submit chargeback representment evidence to Stripe.
   */
  submitChargebackEvidence: adminProcedure
    .input(
      z.object({
        disputeId: z.string().uuid(),
        submit: z.boolean().default(true),
        uncategorizedText: z.string().max(20000).optional(),
        serviceDocumentation: z.string().max(20000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return submitChargebackEvidence({
        disputeId: input.disputeId,
        adminId: ctx.user.id,
        submit: input.submit,
        evidenceOverrides: {
          ...(input.uncategorizedText ? { uncategorized_text: input.uncategorizedText } : {}),
          ...(input.serviceDocumentation
            ? { service_documentation: input.serviceDocumentation }
            : {}),
        },
      });
    }),
});
