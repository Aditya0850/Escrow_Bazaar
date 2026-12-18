/**
 * Auth Router - tRPC procedures for authentication
 */

import { z } from 'zod';
import { publicProcedure, protectedProcedure, router } from '../../shared/api/middleware';
import { AuthService, lucia } from '../auth';
import { ValidationError } from '@escrow-pigeon/shared';
import { Email } from '@escrow-pigeon/shared';

// ============================================================================
// Input Schemas
// ============================================================================

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12).max(128),
  displayName: z.string().min(1).max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  mfaCode: z.string().length(6).optional(),
});

const verifyEmailSchema = z.object({
  token: z.string().uuid(),
});

const requestPasswordResetSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().uuid(),
  password: z.string().min(12).max(128),
});

const verifyMFASchema = z.object({
  code: z.string().length(6),
});

const disableMFASchema = z.object({
  password: z.string(),
});

// ============================================================================
// Auth Router
// ============================================================================

export const authRouter = router({
  register: publicProcedure
    .input(registerSchema)
    .mutation(async ({ input }) => {
      const user = await AuthService.register(input.email, input.password, input.displayName);
      return { user };
    }),

  login: publicProcedure
    .input(loginSchema)
    .mutation(async ({ input, ctx }) => {
      const { user, session } = await AuthService.login(input.email, input.password, input.mfaCode);

      const sessionCookie = lucia.createSessionCookie(session.id);
      ctx.headers.append('Set-Cookie', sessionCookie.serialize());

      return { user, session };
    }),

  logout: protectedProcedure
    .mutation(async ({ ctx }) => {
      const sessionCookie = lucia.createBlankSessionCookie();
      ctx.headers.append('Set-Cookie', sessionCookie.serialize());
      await AuthService.logout(ctx.session.id);
      return { success: true };
    }),

  verifyEmail: publicProcedure
    .input(verifyEmailSchema)
    .mutation(async ({ input }) => {
      await AuthService.verifyEmail(input.token);
      return { success: true };
    }),

  requestPasswordReset: publicProcedure
    .input(requestPasswordResetSchema)
    .mutation(async ({ input }) => {
      await AuthService.requestPasswordReset(input.email);
      return { success: true };
    }),

  resetPassword: publicProcedure
    .input(resetPasswordSchema)
    .mutation(async ({ input }) => {
      await AuthService.resetPassword(input.token, input.password);
      return { success: true };
    }),

  enableMFA: protectedProcedure
    .mutation(async ({ ctx }) => {
      const result = await AuthService.enableMFA(ctx.user.id);
      return result;
    }),

  verifyMFA: protectedProcedure
    .input(verifyMFASchema)
    .mutation(async ({ input, ctx }) => {
      await AuthService.verifyMFA(ctx.user.id, input.code);
      return { success: true };
    }),

  disableMFA: protectedProcedure
    .input(disableMFASchema)
    .mutation(async ({ input, ctx }) => {
      await AuthService.disableMFA(ctx.user.id, input.password);
      return { success: true };
    }),

  getSession: publicProcedure
    .query(async ({ ctx }) => {
      if (!ctx.session) return { user: null, session: null };

      const result = await lucia.validateSession(ctx.session.id);
      if (!result.session || !result.user) {
        return { user: null, session: null };
      }

      return {
        user: {
          id: result.user.id,
          email: result.user.email,
          emailVerified: result.user.emailVerified,
          verificationTier: result.user.verificationTier,
          mfaEnabled: result.user.mfaEnabled,
        },
        session: {
          id: result.session.id,
          userId: result.session.userId,
          expiresAt: result.session.expiresAt,
        },
      };
    }),
});

// ============================================================================
// Export all
// ============================================================================

export const AuthRouter = { authRouter } as const;