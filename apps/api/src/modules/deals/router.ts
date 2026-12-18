/**
 * Deals Router - tRPC procedures for deal management
 */

import { z } from 'zod';
import { publicProcedure, protectedProcedure, router } from '../../shared/api/middleware';
import { DealService } from '../deals';
import { ValidationError, NotFoundError } from '@escrow-pigeon/shared';

// ============================================================================
// Input Schemas
// ============================================================================

const createDealSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().min(1).max(5000),
  categoryId: z.string().uuid(),
  type: z.enum(['service', 'asset']),
  amountCents: z.number().int().min(1000),
  currency: z.enum(['USD', 'EUR', 'GBP']),
  feePayer: z.enum(['buyer', 'seller', 'split']),
  deliverables: z.array(z.object({
    name: z.string().min(1).max(200),
    description: z.string().max(1000),
    acceptedFileTypes: z.array(z.string()).optional(),
    deadlineDays: z.number().int().positive().optional(),
  })).min(1),
  milestones: z.array(z.object({
    sequence: z.number().int().positive(),
    title: z.string().min(1).max(200),
    description: z.string().max(1000).optional(),
    amountCents: z.number().int().positive(),
    dueAt: z.date(),
  })).optional(),
  acceptanceWindowDays: z.number().int().min(1).max(30).default(7),
  autoAcceptEnabled: z.boolean().default(false),
  invitationExpiresHours: z.number().int().min(1).max(720).default(72),
  invitationMessage: z.string().max(500).optional(),
  counterpartyEmail: z.string().email(),
});

const acceptInvitationSchema = z.object({
  dealId: z.string().uuid(),
  invitationToken: z.string(),
});

const declineInvitationSchema = z.object({
  dealId: z.string().uuid(),
  invitationToken: z.string(),
  reason: z.string().max(500).optional(),
});

const revokeInvitationSchema = z.object({
  dealId: z.string().uuid(),
});

const getDealSchema = z.object({
  dealId: z.string().uuid(),
});

const getMyDealsSchema = z.object({
  state: z.enum(['DRAFT', 'INVITED', 'ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED', 'DISPUTED', 'RESOLVED', 'RELEASED', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REFUNDED']).optional(),
  role: z.enum(['buyer', 'seller']).optional(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
});

const getDealTimelineSchema = z.object({
  dealId: z.string().uuid(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

// ============================================================================
// Deals Router
// ============================================================================

export const dealsRouter = router({
  createDeal: protectedProcedure
    .input(createDealSchema)
    .mutation(async ({ input, ctx }) => {
      return DealService.createDeal(ctx.user.id, input);
    }),

  getDealInvitation: publicProcedure
    .input(z.object({ dealId: z.string().uuid(), token: z.string() }))
    .query(async ({ input }) => {
      return DealService.getDealInvitation(input.dealId, input.token);
    }),

  acceptInvitation: protectedProcedure
    .input(acceptInvitationSchema)
    .mutation(async ({ input, ctx }) => {
      return DealService.acceptInvitation(ctx.user.id, input.dealId, input.invitationToken);
    }),

  declineInvitation: protectedProcedure
    .input(declineInvitationSchema)
    .mutation(async ({ input, ctx }) => {
      await DealService.declineInvitation(ctx.user.id, input.dealId, input.invitationToken, input.reason);
      return { success: true };
    }),

  revokeInvitation: protectedProcedure
    .input(revokeInvitationSchema)
    .mutation(async ({ input, ctx }) => {
      await DealService.revokeInvitation(ctx.user.id, input.dealId);
      return { success: true };
    }),

  getDeal: protectedProcedure
    .input(getDealSchema)
    .query(async ({ input, ctx }) => {
      return DealService.getDeal(ctx.user.id, input.dealId);
    }),

  getMyDeals: protectedProcedure
    .input(getMyDealsSchema)
    .query(async ({ input, ctx }) => {
      return DealService.getMyDeals(ctx.user.id, input);
    }),

  getDealTimeline: protectedProcedure
    .input(getDealTimelineSchema)
    .query(async ({ input, ctx }) => {
      return DealService.getDealTimeline(ctx.user.id, input.dealId, input.cursor, input.limit);
    }),
});

// ============================================================================
// Export all
// ============================================================================

export const DealsRouter = { dealsRouter } as const;