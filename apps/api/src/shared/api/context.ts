/**
 * tRPC Context
 * Request context with user, session, and request ID
 */

import { lucia } from '../../modules/auth';
import { prisma } from '../../shared/infrastructure/database';
import { getConfig } from '../../config/schema';

// ============================================================================
// Context Types
// ============================================================================

export interface TRPCContext {
  user: {
    id: string;
    email: string;
    emailVerified: boolean;
    verificationTier: string;
    mfaEnabled: boolean;
  } | null;
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
  } | null;
  reqId: string;
  config: ReturnType<typeof getConfig>;
  prisma: typeof prisma;
}

// ============================================================================
// Context Creation
// ============================================================================

export async function createContext(opts: {
  headers: Headers;
  reqId: string;
}): Promise<TRPCContext> {
  const config = getConfig();
  const sessionCookie = opts.headers.get('cookie');
  const sessionId = lucia.readSessionCookie(sessionCookie ?? '');

  let user = null;
  let session = null;

  if (sessionId) {
    const result = await lucia.validateSession(sessionId);
    if (result.session && result.user) {
      session = {
        id: result.session.id,
        userId: result.session.userId,
        expiresAt: result.session.expiresAt,
      };
      user = {
        id: result.user.id,
        email: result.user.email,
        emailVerified: result.user.emailVerified,
        verificationTier: result.user.verificationTier,
        mfaEnabled: result.user.mfaEnabled,
      };
    }
  }

  return {
    user,
    session,
    reqId: opts.reqId,
    config,
    prisma,
  };
}

// ============================================================================
// Authenticated Context
// ============================================================================

export function requireAuth(ctx: TRPCContext): NonNullable<TRPCContext['user']> {
  if (!ctx.user) {
    throw new Error('UNAUTHENTICATED');
  }
  return ctx.user;
}

export function requireSession(ctx: TRPCContext): NonNullable<TRPCContext['session']> {
  if (!ctx.session) {
    throw new Error('UNAUTHENTICATED');
  }
  return ctx.session;
}

// ============================================================================
// Role Checking
// ============================================================================

export function requireRole(ctx: TRPCContext, roles: string[]): void {
  if (!ctx.user) {
    throw new Error('UNAUTHENTICATED');
  }
  const isAdmin = ctx.user.verificationTier === 'BUSINESS';
  if (roles.includes('admin') && !isAdmin) {
    throw new Error('UNAUTHORIZED');
  }
}

// ============================================================================
// Export all
// ============================================================================

export const Context = {
  createContext,
  requireAuth,
  requireSession,
  requireRole,
} as const;