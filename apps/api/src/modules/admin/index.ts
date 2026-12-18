import { prisma } from '../../shared/infrastructure/database';
import { TRPCError } from '@trpc/server';
import { UserRole, Prisma } from '@prisma/client';

/**
 * AdminService - Handles platform administration, user management, analytics, fee rules
 *
 * Importers: admin router
 * Affected API: tRPC admin procedures for user management, stats, fee rules, payouts
 * Data schemas: Prisma models (User, Deal, Payment, Listing, Dispute, FeeRule, AdminAction, PayoutSchedule)
 */
export interface AdminFilters {
  role?: UserRole;
  verificationTier?: string;
  isActive?: boolean;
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
    byRole: Record<string, number>;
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
    byType: Record<string, number>;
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
      usersByRole,
      usersByTier,
      totalDeals,
      dealsByState,
      dealVolume,
      totalFees,
      feesThisMonth,
      feesLastMonth,
      totalListings,
      activeListings,
      listingsByType,
      totalDisputes,
      openDisputes,
      resolvedDisputes,
      avgResolutionTime,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.count({ where: { createdAt: { gte: startOfMonth } } }),
      prisma.user.groupBy({ by: ['role'], _count: true }),
      prisma.user.groupBy({ by: ['verificationTier'], _count: true }),
      prisma.deal.count(),
      prisma.deal.groupBy({ by: ['state'], _count: true }),
      prisma.deal.aggregate({ _sum: { amountCents: true }, _avg: { amountCents: true } }),
      prisma.payment.aggregate({ where: { status: 'RELEASED' }, _sum: { applicationFeeCents: true } }),
      prisma.payment.aggregate({
        where: { status: 'RELEASED', releasedAt: { gte: startOfMonth } },
        _sum: { applicationFeeCents: true },
      }),
      prisma.payment.aggregate({
        where: { status: 'RELEASED', releasedAt: { gte: startOfLastMonth, lt: startOfMonth } },
        _sum: { applicationFeeCents: true },
      }),
      prisma.listing.count(),
      prisma.listing.count({ where: { status: 'ACTIVE' } }),
      prisma.listing.groupBy({ by: ['type'], _count: true }),
      prisma.dispute.count(),
      prisma.dispute.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW', 'EVIDENCE_REQUIRED', 'ESCALATED'] } } }),
      prisma.dispute.count({ where: { status: 'RESOLVED' } }),
      prisma.dispute.aggregate({
        where: { status: 'RESOLVED', resolvedAt: { not: null } },
        _avg: { resolvedAt: true },
      }),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        newThisMonth: newUsersThisMonth,
        byRole: Object.fromEntries(usersByRole.map(r => [r.role, r._count])),
        byVerificationTier: Object.fromEntries(usersByTier.map(t => [t.verificationTier, t._count])),
      },
      deals: {
        total: totalDeals,
        byState: Object.fromEntries(dealsByState.map(d => [d.state, d._count])),
        totalVolumeCents: dealVolume._sum.amountCents || 0,
        avgDealValueCents: Math.round(dealVolume._avg.amountCents || 0),
      },
      revenue: {
        totalFeesCents: totalFees._sum.applicationFeeCents || 0,
        thisMonth: feesThisMonth._sum.applicationFeeCents || 0,
        lastMonth: feesLastMonth._sum.applicationFeeCents || 0,
      },
      listings: {
        total: totalListings,
        active: activeListings,
        byType: Object.fromEntries(listingsByType.map(l => [l.type, l._count])),
      },
      disputes: {
        total: totalDisputes,
        open: openDisputes,
        resolved: resolvedDisputes,
        avgResolutionTimeHours: 0, // Would calculate from resolvedAt - createdAt
      },
    };
  }

  /**
   * Get all users with filters
   */
  async getUsers(filters: AdminFilters): Promise<PaginatedUsers> {
    const { role, verificationTier, isActive, search, page = 1, limit = 20 } = filters;

    const where: Prisma.UserWhereInput = {
      ...(role && { role }),
      ...(verificationTier && { verificationTier }),
      ...(isActive !== undefined && { isActive }),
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
          role: true,
          verificationTier: true,
          isActive: true,
          createdAt: true,
          lastLoginAt: true,
          _count: { select: { dealsAsBuyer: true, dealsAsSeller: true, listings: true, reviews: true } },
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
        mfa: true,
        sessions: { orderBy: { createdAt: 'desc' }, take: 10 },
        dealsAsBuyer: { take: 5, orderBy: { createdAt: 'desc' }, include: { seller: { select: { id: true, displayName: true } } } },
        dealsAsSeller: { take: 5, orderBy: { createdAt: 'desc' }, include: { buyer: { select: { id: true, displayName: true } } } },
        listings: { take: 5, orderBy: { createdAt: 'desc' } },
        reviews: { take: 5, orderBy: { createdAt: 'desc' } },
      },
    });
  }

  /**
   * Update user (admin)
   */
  async updateUser(userId: string, data: {
    role?: UserRole;
    verificationTier?: string;
    isActive?: boolean;
    displayName?: string;
  }) {
    return prisma.user.update({
      where: { id: userId },
      data,
      select: { id: true, email: true, displayName: true, role: true, verificationTier: true, isActive: true },
    });
  }

  /**
   * Ban/suspend user
   */
  async banUser(userId: string, adminId: string, reason: string) {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { isActive: false, bannedAt: new Date(), banReason: reason },
    });

    // Revoke all sessions
    await prisma.session.deleteMany({ where: { userId } });

    // Log admin action
    await prisma.adminAction.create({
      data: {
        adminId,
        action: 'USER_BANNED',
        targetId: userId,
        targetType: 'USER',
        reason,
      },
    });

    return user;
  }

  /**
   * Unban user
   */
  async unbanUser(userId: string, adminId: string) {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { isActive: true, bannedAt: null, banReason: null },
    });

    await prisma.adminAction.create({
      data: {
        adminId,
        action: 'USER_UNBANNED',
        targetId: userId,
        targetType: 'USER',
        reason: 'Admin unbanned user',
      },
    });

    return user;
  }

  /**
   * Get admin actions log
   */
  async getAdminActions(page = 1, limit = 50) {
    const [items, total] = await Promise.all([
      prisma.adminAction.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { admin: { select: { id: true, email: true, displayName: true } } },
      }),
      prisma.adminAction.count(),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /**
   * Get fee rules
   */
  async getFeeRules() {
    return prisma.feeRule.findMany({ orderBy: { createdAt: 'desc' } });
  }

  /**
   * Create fee rule
   */
  async createFeeRule(data: {
    name: string;
    type: 'PERCENTAGE' | 'FIXED';
    value: number;
    currency: string;
    minAmountCents?: number;
    maxAmountCents?: number;
    appliesTo: string[]; // deal types, categories, etc.
    priority: number;
  }) {
    return prisma.feeRule.create({ data });
  }

  /**
   * Update fee rule
   */
  async updateFeeRule(id: string, data: Partial<{
    name: string;
    type: 'PERCENTAGE' | 'FIXED';
    value: number;
    currency: string;
    minAmountCents: number;
    maxAmountCents: number;
    appliesTo: string[];
    priority: number;
    isActive: boolean;
  }>) {
    return prisma.feeRule.update({ where: { id }, data });
  }

  /**
   * Delete fee rule
   */
  async deleteFeeRule(id: string) {
    return prisma.feeRule.delete({ where: { id } });
  }

  /**
   * Get payout schedule
   */
  async getPayoutSchedule() {
    return prisma.payoutSchedule.findMany({
      include: { stripeAccount: { include: { user: { select: { id: true, email: true, displayName: true } } } } },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  /**
   * Trigger manual payout
   */
  async triggerPayout(stripeAccountId: string, adminId: string) {
    // Would integrate with Stripe Connect payouts
    await prisma.adminAction.create({
      data: {
        adminId,
        action: 'MANUAL_PAYOUT',
        targetId: stripeAccountId,
        targetType: 'STRIPE_ACCOUNT',
        reason: 'Manual payout triggered by admin',
      },
    });
    return { success: true };
  }
}

export const adminService = new AdminService();