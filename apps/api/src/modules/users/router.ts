/**
 * Users Router - tRPC procedures for user profiles, verification, settings
 */

import { z } from 'zod';
import { protectedProcedure, router } from '../../shared/api/middleware';
import { UserService, getVerificationLimits } from '../users';
import { ValidationError } from '@escrow-pigeon/shared';

// ============================================================================
// Input Schemas
// ============================================================================

const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  avatarUrl: z.string().url().optional(),
  locale: z.string().length(2).optional(),
  timezone: z.string().optional(),
  currency: z.string().length(3).optional(),
});

const startVerificationSchema = z.object({
  tier: z.enum(['VERIFIED', 'BUSINESS']),
});

const submitVerificationDocsSchema = z.object({
  verificationId: z.string().uuid(),
  documents: z.array(z.object({
    type: z.string(),
    url: z.string().url(),
    name: z.string(),
    size: z.number().positive(),
    mimeType: z.string(),
  })).min(1),
});

const updateNotificationPreferencesSchema = z.object({
  email: z.boolean().optional(),
  push: z.boolean().optional(),
  inApp: z.boolean().optional(),
  dealUpdates: z.boolean().optional(),
  paymentUpdates: z.boolean().optional(),
  disputeUpdates: z.boolean().optional(),
  marketingEmails: z.boolean().optional(),
});

const deleteAccountSchema = z.object({
  password: z.string(),
});

// ============================================================================
// Users Router
// ============================================================================

export const userRouter = router({
  getProfile: protectedProcedure
    .query(async ({ ctx }) => {
      return UserService.getProfile(ctx.user.id);
    }),

  updateProfile: protectedProcedure
    .input(updateProfileSchema)
    .mutation(async ({ input, ctx }) => {
      return UserService.updateProfile(ctx.user.id, input);
    }),

  getVerificationStatus: protectedProcedure
    .query(async ({ ctx }) => {
      return UserService.getVerificationStatus(ctx.user.id);
    }),

  startVerification: protectedProcedure
    .input(startVerificationSchema)
    .mutation(async ({ input, ctx }) => {
      return UserService.startVerification(ctx.user.id, input.tier);
    }),

  submitVerificationDocs: protectedProcedure
    .input(submitVerificationDocsSchema)
    .mutation(async ({ input, ctx }) => {
      return UserService.submitVerificationDocs(ctx.user.id, input.verificationId, input.documents);
    }),

  getNotificationPreferences: protectedProcedure
    .query(async ({ ctx }) => {
      return UserService.getNotificationPreferences(ctx.user.id);
    }),

  updateNotificationPreferences: protectedProcedure
    .input(updateNotificationPreferencesSchema)
    .mutation(async ({ input, ctx }) => {
      return UserService.updateNotificationPreferences(ctx.user.id, input);
    }),

  deleteAccount: protectedProcedure
    .input(deleteAccountSchema)
    .mutation(async ({ input, ctx }) => {
      await UserService.deleteAccount(ctx.user.id, input.password);
      return { success: true };
    }),

  getVerificationLimits: protectedProcedure
    .query(async ({ ctx }) => {
      const status = await UserService.getVerificationStatus(ctx.user.id);
      return getVerificationLimits(status.tier);
    }),
});

// ============================================================================
// Export all
// ============================================================================

export const UserRouter = { userRouter } as const;