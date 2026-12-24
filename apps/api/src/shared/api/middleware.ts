/**
 * tRPC Middleware
 * Auth, rate limiting, logging, error handling
 */

import { initTRPC, TRPCError } from '@trpc/server';
import superjson from 'superjson';
import { ZodError } from 'zod';
import { TRPCContext, requireAuth, requireSession } from './context';
import { getConfig } from '../../config/schema';
import { prisma } from '../../shared/infrastructure/database';

// ============================================================================
// tRPC Initialization
// ============================================================================

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    data: {
      ...shape.data,
      zodError: error.cause instanceof ZodError ? error.cause.flatten() : null,
    },
  }),
});

// ============================================================================
// Middleware
// ============================================================================

// Auth middleware
export const authMiddleware = t.middleware(async ({ ctx, next }) => {
  const user = requireAuth(ctx);
  const session = requireSession(ctx);
  return next({ ctx: { ...ctx, user, session } });
});

// Admin middleware
export const adminMiddleware = t.middleware(async ({ ctx, next }) => {
  const user = requireAuth(ctx);
  if (user.verificationTier !== 'BUSINESS') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
  }
  return next({ ctx: { ...ctx, user } });
});

// Rate limiting middleware (placeholder - real implementation uses Fastify rate limit)
export const rateLimitMiddleware = t.middleware(async ({ ctx, next }) => {
  return next();
});

// Logging middleware
export const loggingMiddleware = t.middleware(async ({ path, type, next, ctx }) => {
  const start = Date.now();
  const reqId = ctx.reqId;

  console.log(`[${reqId}] ${type.toUpperCase()} ${path} - START`);

  try {
    const result = await next();
    const duration = Date.now() - start;
    console.log(`[${reqId}] ${type.toUpperCase()} ${path} - ${duration}ms`);
    return result;
  } catch (error) {
    const duration = Date.now() - start;
    console.error(`[${reqId}] ${type.toUpperCase()} ${path} - ${duration}ms - ERROR:`, error);
    throw error;
  }
});

// Error handling middleware
export const errorHandlingMiddleware = t.middleware(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error instanceof TRPCError) throw error;

    console.error('Unexpected tRPC error:', error);

    if (error instanceof ZodError) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Validation error',
        cause: error,
      });
    }

    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
  }
});

// ============================================================================
// Procedures
// ============================================================================

export const publicProcedure = t.procedure.use(errorHandlingMiddleware).use(loggingMiddleware);

export const protectedProcedure = publicProcedure.use(authMiddleware).use(rateLimitMiddleware);

export const adminProcedure = protectedProcedure.use(adminMiddleware);

// ============================================================================
// Router Helpers
// ============================================================================

export const router = t.router;
export const mergeRouters = t.mergeRouters;

// ============================================================================
// Export all
// ============================================================================

export const Middleware = {
  authMiddleware,
  adminMiddleware,
  rateLimitMiddleware,
  loggingMiddleware,
  errorHandlingMiddleware,
} as const;

export const Procedures = {
  publicProcedure,
  protectedProcedure,
  adminProcedure,
} as const;