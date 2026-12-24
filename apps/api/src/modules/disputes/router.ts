import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure, adminProcedure } from '../../shared/api/middleware';
import { disputesService, DisputeFilters } from './index';
import { DisputeState, DisputeDecision, DisputeReason } from '@prisma/client';

/**
 * disputesRouter - tRPC procedures for dispute management
 *
 * Importers: root API router (apps/api/src/shared/api/router.ts)
 * Affected API: tRPC procedures for dispute CRUD, evidence, escalation, resolution (protected + admin)
 * Data schemas: Zod input validation, Prisma models (Dispute, DisputeEvidence, Deal), DisputeState enum
 */
export const disputesRouter = router({
  /**
   * Create a new dispute
   */
  create: protectedProcedure
    .input(
      z.object({
        dealId: z.string().cuid(),
        reasonCategory: z.nativeEnum(DisputeReason),
        reasonDescription: z.string().min(5).max(2000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;
      return disputesService.createDispute({ ...input, openedById: user.id });
    }),

  /**
   * Get dispute by ID
   */
  getById: protectedProcedure
    .input(z.object({ id: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.user;
      const dispute = await disputesService.getDispute(input.id);
      if (!dispute) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
      }
      // Verify user is part of the deal or admin
      const isParticipant = dispute.deal.buyerId === user.id || dispute.deal.sellerId === user.id;
      const isAdmin = user.verificationTier === 'BUSINESS';
      if (!isParticipant && !isAdmin) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to view this dispute' });
      }
      return dispute;
    }),

  /**
   * Get my disputes
   */
  getMyDisputes: protectedProcedure
    .input(
      z.object({
        state: z.nativeEnum(DisputeState).optional(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const user = ctx.user;
      return disputesService.getDisputes({ ...input, openedById: user.id } as DisputeFilters);
    }),

  /**
   * Add evidence to dispute
   */
  addEvidence: protectedProcedure
    .input(
      z.object({
        disputeId: z.string().cuid(),
        type: z.string().min(1).max(50),
        text: z.string().max(10000).optional(),
        filesJson: z.array(z.string()).default([]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;
      return disputesService.addEvidence({ ...input, submittedBy: user.id });
    }),

  /**
   * Escalate dispute
   */
  escalate: protectedProcedure
    .input(
      z.object({
        disputeId: z.string().cuid(),
        reason: z.string().min(10).max(1000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;
      return disputesService.escalateDispute(input.disputeId, user.id, input.reason);
    }),

  // ============================================================================
  // Admin / Reviewer Procedures
  // ============================================================================

  /**
   * Get all disputes (admin)
   */
  list: adminProcedure
    .input(
      z.object({
        state: z.nativeEnum(DisputeState).optional(),
        dealId: z.string().cuid().optional(),
        openedById: z.string().cuid().optional(),
        assignedReviewerId: z.string().cuid().optional(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
      })
    )
    .query(async ({ input }) => {
      return disputesService.getDisputes(input as DisputeFilters);
    }),

  /**
   * Assign dispute to reviewer (admin)
   */
  assignReviewer: adminProcedure
    .input(
      z.object({
        disputeId: z.string().cuid(),
        reviewerId: z.string().cuid(),
      })
    )
    .mutation(async ({ input }) => {
      return disputesService.assignReviewer(input.disputeId, input.reviewerId);
    }),

  /**
   * Resolve dispute (reviewer/admin)
   */
  resolve: adminProcedure
    .input(
      z.object({
        disputeId: z.string().cuid(),
        decision: z.nativeEnum(DisputeDecision),
        decisionRationale: z.string().max(5000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;
      return disputesService.resolveDispute({ ...input, resolverId: user.id });
    }),

  /**
   * Get dispute statistics (admin)
   */
  getStats: adminProcedure.query(async () => {
    return disputesService.getStats();
  }),
});
