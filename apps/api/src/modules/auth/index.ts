/**
 * Auth Module - Lucia Authentication
 * Session-based auth with Argon2 password hashing and MFA support
 */

import { Lucia, DatabaseSession, DatabaseUser, TimeSpan } from 'lucia';
import { argon2id, hash, verify } from 'argon2';
import { prisma } from '../../shared/infrastructure/database';
import { redis } from '../../shared/infrastructure/cache';
import { getConfig } from '../../config/schema';
import { UserId, Email } from '@escrow-pigeon/shared';
import { AppError, UnauthorizedError, ValidationError } from '@escrow-pigeon/shared';
import * as otp from 'otplib';

// ============================================================================
// Lucia type augmentation
// ============================================================================

interface LuciaUserAttributes {
  email: string;
  emailVerified: boolean;
  verificationTier: string;
  mfaEnabled: boolean;
}

declare module 'lucia' {
  interface Register {
    Lucia: Lucia<SessionData, LuciaUserAttributes>;
    DatabaseUserAttributes: LuciaUserAttributes;
    DatabaseSessionAttributes: SessionData;
  }
}

// ============================================================================
// Types
// ============================================================================

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  verificationTier: string;
  mfaEnabled: boolean;
}

export interface SessionData {
  userId: string;
  createdAt: Date;
  expiresAt: Date;
}

// ============================================================================
// Password Hashing
// ============================================================================

export async function hashPassword(password: string): Promise<string> {
  return hash(password, {
    type: argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await verify(hash, password);
  } catch {
    return false;
  }
}

// ============================================================================
// MFA (TOTP)
// ============================================================================

otp.authenticator.options = {
  digits: 6,
  step: 30,
  window: 1,
};

export function generateMFASecret(): string {
  return otp.authenticator.generateSecret();
}

export function getMFAUri(secret: string, email: string): string {
  return otp.authenticator.keyuri(email, 'Escrow Pigeon', secret);
}

export function verifyMFAToken(secret: string, token: string): boolean {
  return otp.authenticator.check(token, secret);
}

export function generateMFARecoveryCodes(count: number = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    codes.push(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase());
  }
  return codes;
}

// ============================================================================
// Email Verification Tokens
// ============================================================================

const VERIFICATION_TOKEN_PREFIX = 'verify:';
const VERIFICATION_TOKEN_TTL = 60 * 60 * 24;

export async function createEmailVerificationToken(userId: string): Promise<string> {
  const token = crypto.randomUUID();
  const key = `${VERIFICATION_TOKEN_PREFIX}${token}`;
  await redis.setex(key, VERIFICATION_TOKEN_TTL, userId);
  return token;
}

export async function verifyEmailToken(token: string): Promise<string | null> {
  const key = `${VERIFICATION_TOKEN_PREFIX}${token}`;
  const userId = await redis.get(key);
  if (!userId) return null;
  await redis.del(key);
  return userId;
}

// ============================================================================
// Password Reset Tokens
// ============================================================================

const RESET_TOKEN_PREFIX = 'reset:';
const RESET_TOKEN_TTL = 60 * 60;

export async function createPasswordResetToken(userId: string): Promise<string> {
  const token = crypto.randomUUID();
  const key = `${RESET_TOKEN_PREFIX}${token}`;
  await redis.setex(key, RESET_TOKEN_TTL, userId);
  return token;
}

export async function verifyPasswordResetToken(token: string): Promise<string | null> {
  const key = `${RESET_TOKEN_PREFIX}${token}`;
  const userId = await redis.get(key);
  if (!userId) return null;
  await redis.del(key);
  return userId;
}

// ============================================================================
// Lucia Setup
// ============================================================================

function createLucia() {
  const config = getConfig();

  const adapter = {
    async getSessionAndUser(sessionId: string): Promise<[DatabaseSession | null, DatabaseUser | null]> {
      const session = await prisma.session.findUnique({
        where: { id: sessionId },
        include: { user: true },
      });

      if (!session) return [null, null];
      if (session.expiresAt < new Date()) {
        await prisma.session.delete({ where: { id: sessionId } });
        return [null, null];
      }

      const dbSession: DatabaseSession = {
        id: session.id,
        userId: session.userId,
        expiresAt: session.expiresAt,
        attributes: { userId: session.userId, createdAt: session.createdAt, expiresAt: session.expiresAt },
      };
      const dbUser: DatabaseUser = {
        id: session.user.id,
        attributes: {
          email: session.user.email,
          emailVerified: session.user.emailVerified,
          verificationTier: session.user.verificationTier,
          mfaEnabled: session.user.mfaEnabled,
        },
      };
      return [dbSession, dbUser];
    },

    async getUserSessions(userId: string) {
      const sessions = await prisma.session.findMany({
        where: { userId },
        select: { id: true, userId: true, expiresAt: true, createdAt: true },
      });
      return sessions.map((s) => ({
        id: s.id,
        userId: s.userId,
        expiresAt: s.expiresAt,
        attributes: { userId: s.userId, createdAt: s.createdAt, expiresAt: s.expiresAt },
      }));
    },

    async setSession(session: { id: string; userId: string; expiresAt: Date; attributes: SessionData }) {
      await prisma.session.create({
        data: {
          id: session.id,
          userId: session.userId,
          expiresAt: session.expiresAt,
        },
      });
    },

    async updateSessionExpiration(sessionId: string, expiresAt: Date) {
      await prisma.session.update({
        where: { id: sessionId },
        data: { expiresAt },
      });
    },

    async deleteSession(sessionId: string) {
      await prisma.session.delete({ where: { id: sessionId } });
    },

    async deleteUserSessions(userId: string) {
      await prisma.session.deleteMany({ where: { userId } });
    },

    async deleteExpiredSessions() {
      await prisma.session.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
    },
  };

  return new Lucia<SessionData, LuciaUserAttributes>(adapter, {
    sessionCookie: {
      name: config.auth.cookieName,
      attributes: {
        secure: config.auth.cookieSecure,
        sameSite: 'lax',
        domain: config.auth.cookieDomain,
        path: '/',
      },
    },
    sessionExpiresIn: new TimeSpan(config.auth.sessionTtlDays, 'd'),
    getSessionAttributes: (attributes) => attributes,
    getUserAttributes: (attributes) => attributes,
  });
}

export const lucia = createLucia();

// ============================================================================
// Auth Service
// ============================================================================

export class AuthService {
  static async register(email: string, password: string, displayName?: string): Promise<AuthUser> {
    const emailVO = new Email(email);

    const existing = await prisma.user.findUnique({
      where: { email: emailVO.getValue() },
    });

    if (existing) {
      throw new ValidationError('Email already registered', { email });
    }

    const passwordHash = await hashPassword(password);

    const userId = UserId.create().getValue();
    const user = await prisma.user.create({
      data: {
        id: userId,
        email: emailVO.getValue(),
        passwordHash,
        displayName: displayName?.trim(),
        verificationTier: 'BASIC',
        kycStatus: 'NONE',
      },
    });

    await createEmailVerificationToken(user.id);

    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      verificationTier: user.verificationTier,
      mfaEnabled: user.mfaEnabled,
    };
  }

  static async login(email: string, password: string, mfaCode?: string): Promise<{ user: AuthUser; session: any }> {
    const emailVO = new Email(email);
    const user = await prisma.user.findUnique({
      where: { email: emailVO.getValue() },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedError('Invalid credentials');
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid credentials');
    }

    if (user.mfaEnabled) {
      if (!mfaCode) {
        throw new UnauthorizedError('MFA code required', { mfaRequired: true });
      }
      if (!user.mfaSecret || !verifyMFAToken(user.mfaSecret, mfaCode)) {
        throw new UnauthorizedError('Invalid MFA code');
      }
    }

    const session = await lucia.createSession(user.id, {
      userId: user.id,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * getConfig().auth.sessionTtlDays),
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
        verificationTier: user.verificationTier,
        mfaEnabled: user.mfaEnabled,
      },
      session,
    };
  }

  static async logout(sessionId: string): Promise<void> {
    await lucia.invalidateSession(sessionId);
  }

  static async verifyEmail(token: string): Promise<void> {
    const userId = await verifyEmailToken(token);
    if (!userId) {
      throw new ValidationError('Invalid or expired verification token');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { emailVerified: true },
    });
  }

  static async requestPasswordReset(email: string): Promise<void> {
    const emailVO = new Email(email);
    const user = await prisma.user.findUnique({
      where: { email: emailVO.getValue() },
    });

    if (!user) return;

    const token = await createPasswordResetToken(user.id);
    console.log(`Password reset token for ${email}: ${token}`);
  }

  static async resetPassword(token: string, password: string): Promise<void> {
    const userId = await verifyPasswordResetToken(token);
    if (!userId) {
      throw new ValidationError('Invalid or expired reset token');
    }

    const passwordHash = await hashPassword(password);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await lucia.invalidateUserSessions(userId);
  }

  static async enableMFA(userId: string): Promise<{ secret: string; qrCode: string; recoveryCodes: string[] }> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ValidationError('User not found');

    const secret = generateMFASecret();
    const qrCode = getMFAUri(secret, user.email);
    const recoveryCodes = generateMFARecoveryCodes();

    await prisma.user.update({
      where: { id: userId },
      data: {
        mfaSecret: secret,
        mfaEnabled: false,
      },
    });

    return { secret, qrCode, recoveryCodes };
  }

  static async verifyMFA(userId: string, code: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaSecret) {
      throw new ValidationError('MFA not set up');
    }

    if (!verifyMFAToken(user.mfaSecret, code)) {
      throw new UnauthorizedError('Invalid MFA code');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
  }

  static async disableMFA(userId: string, password: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ValidationError('User not found');

    const valid = await verifyPassword(password, user.passwordHash!);
    if (!valid) {
      throw new UnauthorizedError('Invalid password');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecret: null },
    });
  }

  static async getSession(sessionId: string) {
    const result = await lucia.validateSession(sessionId);
    return result;
  }
}

// ============================================================================
// Export all
// ============================================================================

export const Auth = {
  hashPassword,
  verifyPassword,
  lucia,
  generateMFASecret,
  getMFAUri,
  verifyMFAToken,
  generateMFARecoveryCodes,
  createEmailVerificationToken,
  verifyEmailToken,
  createPasswordResetToken,
  verifyPasswordResetToken,
  AuthService,
} as const;