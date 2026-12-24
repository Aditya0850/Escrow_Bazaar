import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, adminProcedure } from '../../shared/api/middleware';
import { adminService, AdminFilters } from './index';
import { UserRole } from '@prisma/client';

/**
 * adminRouter - tRPC procedures for platform administration
 *
 * Importers: root API router (apps/api/src/shared/api/router.ts)
 * Affected API: tRPC admin procedures for user management, stats, fee rules, payouts, admin actions log
 * Data schemas: Zod input validation, Prisma models (User, Deal, Payment, Listing, Dispute, FeeRule, AdminAction, PayoutSchedule), UserRole enum
 */
export const adminRouter = router({
  /**
   * Get platform statistics
   */
  getStats: adminProcedure.query(async () => {
    return adminService.getStats();
  }),

  /**
   * Get all users with filters
   */
  getUsers: adminProcedure
    .input(
      z.object({
        role: z.nativeEnum(UserRole).optional(),
        verificationTier: z.string().optional(),
        isActive: z.boolean().optional(),
        search: z.string().optional(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
      })
    )
    .query(async ({ input }) => {
      return adminService.getUsers(input as AdminFilters);
    }),

  /**
   * Get user by ID with full details
   */
  getUserById: adminProcedure
    .input(z.object({ userId: z.string().cuid() }))
    .query(async ({ input }) => {
      const user = await adminService.getUserById(input.userId);
      if (!user) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }
      return user;
    }),

  /**
   * Update user
   */
  updateUser: adminProcedure
    .input(
      z.object({
        userId: z.string().cuid(),
        role: z.nativeEnum(UserRole).optional(),
        verificationTier: z.string().optional(),
        isActive: z.boolean().optional(),
        displayName: z.string().min(1).max(100).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { userId, ...data } = input;
      return adminService.updateUser(userId, data);
    }),

  /**
   * Ban user
   */
  banUser: adminProcedure
    .input(
      z.object({
        userId: z.string().cuid(),
        reason: z.string().min(10).max(500),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return adminService.banUser(input.userId, ctx.session.user.id, input.reason);
    }),

  /**
   * Unban user
   */
  unbanUser: adminProcedure
    .input(z.object({ userId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      return adminService.unbanUser(input.userId, ctx.session.user.id);
    }),

  /**
   * Get admin actions log
   */
  getAdminActions: adminProcedure
    .input(
      z.object({
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(50),
      })
    )
    .query(async ({ input }) => {
      return adminService.getAdminActions(input.page, input.limit);
    }),

  /**
   * Get fee rules
   */
  getFeeRules: adminProcedure.query(async () => {
    return adminService.getFeeRules();
  }),

  /**
   * Create fee rule
   */
  createFeeRule: adminProcedure
    .input(
      z.object({
        name: z.string().min(1).max(100),
        type: z.enum(['PERCENTAGE', 'FIXED']),
        percentageBps: z.number().int().min(0).max(5000).optional(),
        fixedCents: z.number().int().min(0).optional(),
        currency: z.string().length(3).optional(),
        minFeeCents: z.number().int().min(0).optional(),
        maxFeeCents: z.number().int().min(0).optional(),
        minAmountCents: z.number().int().min(0).optional(),
        maxAmountCents: z.number().int().min(0).optional(),
        appliesTo: z.array(z.string()).default([]),
        priority: z.number().int().default(0),
        effectiveFrom: z.date().optional(),
        effectiveTo: z.date().optional(),
      })
    )
    .mutation(async ({ input }) => {
      return adminService.createFeeRule(input);
    }),

  /**
   * Update fee rule
   */
  updateFeeRule: adminProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1).max(100).optional(),
        type: z.enum(['PERCENTAGE', 'FIXED']).optional(),
        percentageBps: z.number().int().min(0).max(5000).nullable().optional(),
        fixedCents: z.number().int().min(0).nullable().optional(),
        currency: z.string().length(3).nullable().optional(),
        minFeeCents: z.number().int().min(0).nullable().optional(),
        maxFeeCents: z.number().int().min(0).nullable().optional(),
        minAmountCents: z.number().int().min(0).nullable().optional(),
        maxAmountCents: z.number().int().min(0).nullable().optional(),
        appliesTo: z.array(z.string()).optional(),
        priority: z.number().int().optional(),
        isActive: z.boolean().optional(),
        effectiveFrom: z.date().optional(),
        effectiveTo: z.date().nullable().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      return adminService.updateFeeRule(id, data);
    }),

  /**
   * Delete fee rule
   */
  deleteFeeRule: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ input }) => {
      return adminService.deleteFeeRule(input.id);
    }),

  /**
   * Get payout schedule
   */
  getPayoutSchedule: adminProcedure.query(async () => {
    return adminService.getPayoutSchedule();
  }),

  /**
   * Trigger manual payout (accepts Payout UUID, StripeAccount UUID, or Stripe acct_xxx ID)
   */
  triggerPayout: adminProcedure
    .input(z.object({ stripeAccountId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      return adminService.triggerPayout(input.stripeAccountId, ctx.user.id);
    }),
});