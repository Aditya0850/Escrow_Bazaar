import { prisma } from '../../shared/infrastructure/database';
import { executeManualPayout } from '../payments/payouts';
import { TRPCError } from '@trpc/server';
import { VerificationTier, Prisma } from '@prisma/client';

/**
 * AdminService - Handles platform administration, user management, analytics, fee rules
 *
 * Importers: admin router
 * Affected API: tRPC admin procedures for user management, stats, fee rules, payouts
 * Data schemas: Prisma models (User, Deal, Payment, Listing, Dispute, FeeRule, Payout, StripeAccount)
 */
export interface AdminFilters {
  verificationTier?: VerificationTier;
  search?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedUsers {
  items: any[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PlatformStats {
  users: {
    total: number;
    active: number;
    newThisMonth: number;
    byVerificationTier: Record<string, number>;
  };
  deals: {
    total: number;
    byState: Record<string, number>;
    totalVolumeCents: number;
    avgDealValueCents: number;
  };
  revenue: {
    totalFeesCents: number;
    thisMonth: number;
    lastMonth: number;
  };
  listings: {
    total: number;
    active: number;
    byState: Record<string, number>;
  };
  disputes: {
    total: number;
    open: number;
    resolved: number;
    avgResolutionTimeHours: number;
  };
}

export class AdminService {
  /**
   * Get platform statistics
   */
  async getStats(): Promise<PlatformStats> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [
      totalUsers,
      activeUsers,
      newUsersThisMonth,
      usersByTier,
      totalDeals,
      dealsByState,
      dealVolume,
      totalFees,
      feesThisMonth,
      feesLastMonth,
      totalListings,
      activeListings,
      listingsByState,
      totalDisputes,
      openDisputes,
      resolvedDisputes,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { createdAt: { gte: startOfMonth } } }),
      prisma.user.groupBy({ by: ['verificationTier'], _count: true }),
      prisma.deal.count(),
      prisma.deal.groupBy({ by: ['state'], _count: true }),
      prisma.deal.aggregate({ _sum: { amountCents: true }, _avg: { amountCents: true } }),
      prisma.payment.aggregate({ where: { state: 'RELEASED' }, _sum: { applicationFeeCents: true } }),
      prisma.payment.aggregate({
        where: { state: 'RELEASED', releasedAt: { gte: startOfMonth } },
        _sum: { applicationFeeCents: true },
      }),
      prisma.payment.aggregate({
        where: { state: 'RELEASED', releasedAt: { gte: startOfLastMonth, lt: startOfMonth } },
        _sum: { applicationFeeCents: true },
      }),
      prisma.listing.count(),
      prisma.listing.count({ where: { state: 'PUBLISHED' } }),
      prisma.listing.groupBy({ by: ['state'], _count: true }),
      prisma.dispute.count(),
      prisma.dispute.count({ where: { state: 'OPEN' } }),
      prisma.dispute.count({ where: { state: 'DECIDED' } }),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        newThisMonth: newUsersThisMonth,
        byVerificationTier: Object.fromEntries(usersByTier.map(t => [t.verificationTier, t._count])),
      },
      deals: {
        total: totalDeals,
        byState: Object.fromEntries(dealsByState.map(d => [d.state, d._count])),
        totalVolumeCents: Number(dealVolume._sum.amountCents || 0),
        avgDealValueCents: Math.round(Number(dealVolume._avg.amountCents || 0)),
      },
      revenue: {
        totalFeesCents: Number(totalFees._sum.applicationFeeCents || 0),
        thisMonth: Number(feesThisMonth._sum.applicationFeeCents || 0),
        lastMonth: Number(feesLastMonth._sum.applicationFeeCents || 0),
      },
      listings: {
        total: totalListings,
        active: activeListings,
        byState: Object.fromEntries(listingsByState.map(l => [l.state, l._count])),
      },
      disputes: {
        total: totalDisputes,
        open: openDisputes,
        resolved: resolvedDisputes,
        avgResolutionTimeHours: 0,
      },
    };
  }

  /**
   * Get all users with filters
   */
  async getUsers(filters: AdminFilters): Promise<PaginatedUsers> {
    const { verificationTier, search, page = 1, limit = 20 } = filters;

    const where: Prisma.UserWhereInput = {
      ...(verificationTier && { verificationTier }),
      ...(search && {
        OR: [
          { email: { contains: search, mode: 'insensitive' } },
          { displayName: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          displayName: true,
          verificationTier: true,
          createdAt: true,
          deletedAt: true,
          _count: { select: { dealsAsBuyer: true, dealsAsSeller: true, listings: true, reviewsAsReviewer: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /**
   * Get user by ID with full details
   */
  async getUserById(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      include: {
        stripeAccount: true,
        sessions: { orderBy: { createdAt: 'desc' }, take: 10 },
        dealsAsBuyer: { take: 5, orderBy: { createdAt: 'desc' }, include: { seller: { select: { id: true, displayName: true } } } },
        dealsAsSeller: { take: 5, orderBy: { createdAt: 'desc' }, include: { buyer: { select: { id: true, displayName: true } } } },
        listings: { take: 5, orderBy: { createdAt: 'desc' } },
        reviewsAsReviewer: { take: 5, orderBy: { createdAt: 'desc' } },
      },
    });
  }

  /**
   * Update user (admin)
   */
  async updateUser(userId: string, data: {
    verificationTier?: string;
    displayName?: string;
  }) {
    return prisma.user.update({
      where: { id: userId },
      data: data as any,
      select: { id: true, email: true, displayName: true, verificationTier: true },
    });
  }

  /**
   * Ban/suspend user (soft delete)
   */
  async banUser(userId: string, adminId: string, reason: string) {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });

    // Revoke all sessions
    await prisma.session.deleteMany({ where: { userId } });

    return user;
  }

  /**
   * Unban user (restore soft delete)
   */
  async unbanUser(userId: string, adminId: string) {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { deletedAt: null },
    });

    return user;
  }

  /**
   * Get fee rules
   */
  async getFeeRules() {
    return prisma.feeRule.findMany({ orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }] });
  }

  /**
   * Create fee rule
   */
  async createFeeRule(data: {
    name: string;
    type: 'PERCENTAGE' | 'FIXED';
    percentageBps?: number;
    fixedCents?: number;
    currency?: string;
    minFeeCents?: number;
    maxFeeCents?: number;
    minAmountCents?: number;
    maxAmountCents?: number;
    appliesTo: string[];
    priority: number;
    effectiveFrom?: Date;
    effectiveTo?: Date;
  }) {
    return prisma.feeRule.create({
      data: {
        name: data.name,
        type: data.type,
        percentageBps: data.percentageBps ?? null,
        fixedCents: data.fixedCents !== undefined ? BigInt(data.fixedCents) : null,
        currency: data.currency ? data.currency.trim().toUpperCase() : null,
        minFeeCents: data.minFeeCents !== undefined ? BigInt(data.minFeeCents) : null,
        maxFeeCents: data.maxFeeCents !== undefined ? BigInt(data.maxFeeCents) : null,
        minAmountCents: data.minAmountCents !== undefined ? BigInt(data.minAmountCents) : null,
        maxAmountCents: data.maxAmountCents !== undefined ? BigInt(data.maxAmountCents) : null,
        appliesTo: data.appliesTo,
        priority: data.priority,
        effectiveFrom: data.effectiveFrom ?? new Date(),
        effectiveTo: data.effectiveTo ?? null,
      },
    });
  }

  /**
   * Update fee rule
   */
  async updateFeeRule(id: string, data: Partial<{
    name: string;
    type: 'PERCENTAGE' | 'FIXED';
    percentageBps: number | null;
    fixedCents: number | null;
    currency: string | null;
    minFeeCents: number | null;
    maxFeeCents: number | null;
    minAmountCents: number | null;
    maxAmountCents: number | null;
    appliesTo: string[];
    priority: number;
    isActive: boolean;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  }>) {
    const updateData: Record<string, unknown> = { ...data };
    for (const key of ['fixedCents', 'minFeeCents', 'maxFeeCents', 'minAmountCents', 'maxAmountCents'] as const) {
      if (key in data) {
        const val = data[key];
        updateData[key] = val === null || val === undefined ? null : BigInt(val);
      }
    }
    if ('currency' in data) {
      updateData.currency = data.currency ? data.currency.trim().toUpperCase() : null;
    }
    return prisma.feeRule.update({ where: { id }, data: updateData });
  }

  /**
   * Delete fee rule
   */
  async deleteFeeRule(id: string) {
    return prisma.feeRule.delete({ where: { id } });
  }

  /**
   * Get payout schedule (pending/scheduled payouts)
   */
  async getPayoutSchedule() {
    return prisma.payout.findMany({
      where: { state: { in: ['PENDING', 'SCHEDULED', 'PROCESSING', 'FAILED'] as const } },
      include: {
        seller: {
          select: {
            id: true,
            email: true,
            displayName: true,
            stripeAccount: { select: { stripeAccountId: true, status: true, payoutsEnabled: true } },
          },
        },
        deal: { select: { id: true, state: true } },
      },
      orderBy: { scheduledFor: 'asc' },
    });
  }

  /**
   * Trigger manual payout (executes real Stripe Connect payout)
   */
  async triggerPayout(targetId: string, adminId: string) {
    return executeManualPayout(targetId, adminId);
  }
}

export const adminService = new AdminService();
