import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure, adminProcedure } from '../../shared/api/middleware';
import { disputesService, DisputeFilters } from './index';
import { DisputeStatus, DisputeResolution } from '@prisma/client';

/**
 * disputesRouter - tRPC procedures for dispute management
 *
 * Importers: root API router (apps/api/src/shared/api/router.ts)
 * Affected API: tRPC procedures for dispute CRUD, evidence, messages, escalation, resolution (protected + admin)
 * Data schemas: Zod input validation, Prisma models (Dispute, DisputeEvidence, DisputeMessage, Deal), DisputeStatus enum
 */
export const disputesRouter = router({
  /**
   * Create a new dispute
   */
  create: protectedProcedure
    .input(
      z.object({
        dealId: z.string().cuid(),
        reason: z.string().min(5).max(200),
        description: z.string().max(5000).optional(),
        evidence: z.array(z.string().url()).max(10).default([]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return disputesService.createDispute({ ...input, raisedById: user.id });
    }),

  /**
   * Get dispute by ID
   */
  getById: protectedProcedure
    .input(z.object({ id: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user;
      const dispute = await disputesService.getDispute(input.id);
      if (!dispute) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
      }
      // Verify user is part of the deal or admin
      const isParticipant = dispute.deal.buyerId === user.id || dispute.deal.sellerId === user.id;
      const isAdmin = user.role === 'ADMIN' || user.role === 'MODERATOR';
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
        status: z.nativeEnum(DisputeStatus).optional(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return disputesService.getDisputes({ ...input, raisedById: user.id } as DisputeFilters);
    }),

  /**
   * Add evidence to dispute
   */
  addEvidence: protectedProcedure
    .input(
      z.object({
        disputeId: z.string().cuid(),
        type: z.enum(['DOCUMENT', 'SCREENSHOT', 'MESSAGE', 'FILE', 'OTHER']),
        content: z.string().max(10000).optional(),
        fileUrl: z.string().url().optional(),
        fileName: z.string().max(255).optional(),
        fileSize: z.number().max(50 * 1024 * 1024).optional(), // 50MB max
        mimeType: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return disputesService.addEvidence({ ...input, submittedById: user.id });
    }),

  /**
   * Add message to dispute
   */
  addMessage: protectedProcedure
    .input(
      z.object({
        disputeId: z.string().cuid(),
        content: z.string().min(1).max(5000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return disputesService.addMessage({ ...input, senderId: user.id });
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
      const user = ctx.session.user;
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
        status: z.nativeEnum(DisputeStatus).optional(),
        dealId: z.string().cuid().optional(),
        raisedById: z.string().cuid().optional(),
        assignedToId: z.string().cuid().optional(),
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
        resolution: z.nativeEnum(DisputeResolution),
        resolutionNotes: z.string().max(5000).optional(),
        refundAmountCents: z.number().min(0).optional(),
        releaseAmountCents: z.number().min(0).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return disputesService.resolveDispute({ ...input, resolverId: user.id });
    }),

  /**
   * Get dispute statistics (admin)
   */
  getStats: adminProcedure.query(async () => {
    return disputesService.getStats();
  }),
});