/**
 * Users Module - User profiles, verification, settings
 */

import { prisma } from '../../shared/infrastructure/database';
import { UserId, Email } from '@escrow-pigeon/shared';
import { ValidationError, NotFoundError } from '@escrow-pigeon/shared';

// ============================================================================
// Types
// ============================================================================

export interface UserProfile {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  verificationTier: string;
  kycStatus: string;
  locale: string;
  timezone: string;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface VerificationStatus {
  tier: string;
  kycStatus: string;
  canUpgrade: boolean;
  limits: {
    maxDealAmountCents: number;
    maxMonthlyVolumeCents: number;
  };
}

export interface NotificationPreferences {
  email: boolean;
  push: boolean;
  inApp: boolean;
  dealUpdates: boolean;
  paymentUpdates: boolean;
  disputeUpdates: boolean;
  marketingEmails: boolean;
}

// ============================================================================
// Verification Tiers Configuration
// ============================================================================

const VERIFICATION_LIMITS = {
  BASIC: { maxDealAmountCents: 50000, maxMonthlyVolumeCents: 200000 },
  VERIFIED: { maxDealAmountCents: 1000000, maxMonthlyVolumeCents: 5000000 },
  BUSINESS: { maxDealAmountCents: 5000000, maxMonthlyVolumeCents: 50000000 },
} as const;

export function getVerificationLimits(tier: string) {
  return VERIFICATION_LIMITS[tier as keyof typeof VERIFICATION_LIMITS] || VERIFICATION_LIMITS.BASIC;
}

// ============================================================================
// User Service
// ============================================================================

export class UserService {
  static async getProfile(userId: string): Promise<UserProfile> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        verificationTier: true,
        kycStatus: true,
        locale: true,
        timezone: true,
        currency: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    return user;
  }

  static async updateProfile(
    userId: string,
    data: {
      displayName?: string;
      avatarUrl?: string;
      locale?: string;
      timezone?: string;
      currency?: string;
    }
  ): Promise<UserProfile> {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        displayName: data.displayName?.trim(),
        avatarUrl: data.avatarUrl,
        locale: data.locale,
        timezone: data.timezone,
        currency: data.currency?.toUpperCase(),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        verificationTier: true,
        kycStatus: true,
        locale: true,
        timezone: true,
        currency: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return user;
  }

  static async getVerificationStatus(userId: string): Promise<VerificationStatus> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { verificationTier: true, kycStatus: true },
    });

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    const tiers = ['BASIC', 'VERIFIED', 'BUSINESS'] as const;
    const currentIndex = tiers.indexOf(user.verificationTier as any);
    const canUpgrade = currentIndex < tiers.length - 1 && user.kycStatus !== 'PENDING';

    return {
      tier: user.verificationTier,
      kycStatus: user.kycStatus,
      canUpgrade,
      limits: getVerificationLimits(user.verificationTier),
    };
  }

  static async startVerification(
    userId: string,
    tier: 'VERIFIED' | 'BUSINESS'
  ): Promise<{ verificationId: string; uploadUrls: string[] }> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { verificationTier: true, kycStatus: true },
    });

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    if (user.kycStatus === 'PENDING') {
      throw new ValidationError('Verification already in progress');
    }

    const tiers = ['BASIC', 'VERIFIED', 'BUSINESS'] as const;
    const currentIndex = tiers.indexOf(user.verificationTier as any);
    const targetIndex = tiers.indexOf(tier);

    if (targetIndex <= currentIndex) {
      throw new ValidationError('Invalid tier upgrade');
    }

    const verification = await prisma.verificationRequest.create({
      data: {
        userId,
        tier,
        status: 'PENDING',
        documents: [],
      },
    });

    const uploadUrls = [
      `/api/upload/verification/${verification.id}/id-document`,
      `/api/upload/verification/${verification.id}/selfie`,
    ];

    if (tier === 'BUSINESS') {
      uploadUrls.push(
        `/api/upload/verification/${verification.id}/business-registration`,
        `/api/upload/verification/${verification.id}/tax-document`
      );
    }

    return { verificationId: verification.id, uploadUrls };
  }

  static async submitVerificationDocs(
    userId: string,
    verificationId: string,
    documents: Array<{ type: string; url: string; name: string; size: number; mimeType: string }>
  ): Promise<{ status: string }> {
    const verification = await prisma.verificationRequest.findUnique({
      where: { id: verificationId },
    });

    if (!verification || verification.userId !== userId) {
      throw new NotFoundError('Verification request', verificationId);
    }

    if (verification.status !== 'PENDING') {
      throw new ValidationError('Verification not in pending state');
    }

    await prisma.verificationRequest.update({
      where: { id: verificationId },
      data: {
        documents: documents as any,
        status: 'PENDING',
      },
    });

    return { status: 'submitted' };
  }

  static async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    return {
      email: true,
      push: true,
      inApp: true,
      dealUpdates: true,
      paymentUpdates: true,
      disputeUpdates: true,
      marketingEmails: false,
    };
  }

  static async updateNotificationPreferences(
    userId: string,
    preferences: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const current = await this.getNotificationPreferences(userId);
    return { ...current, ...preferences };
  }

  static async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) {
      throw new ValidationError('User not found');
    }

    const { verifyPassword } = await import('../auth/index.js');
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new ValidationError('Invalid password');
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        deletedAt: new Date(),
        email: `deleted_${userId}@deleted.local`,
        displayName: null,
        avatarUrl: null,
      },
    });

    const { lucia } = await import('../auth/index.js');
    await lucia.invalidateUserSessions(userId);
  }
}

// ============================================================================
// Export all
// ============================================================================

export const Users = {
  UserService,
  getVerificationLimits,
  VERIFICATION_LIMITS,
} as const;