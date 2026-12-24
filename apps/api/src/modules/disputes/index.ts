import { prisma } from '../../shared/infrastructure/database';
import { TRPCError } from '@trpc/server';
import { DisputeState, DisputeReason, DisputeDecision, Prisma } from '@prisma/client';

/**
 * DisputesService - Handles dispute creation, evidence, resolution, and management
 *
 * Importers: disputes router, deals module (when dispute affects deal state)
 * Affected API: tRPC procedures for dispute CRUD, evidence, messages, resolution
 * Data schemas: Prisma models (Dispute, DisputeEvidence, Deal, DealTimelineEvent), Zod validation
 */
export interface DisputeFilters {
  state?: DisputeState;
  dealId?: string;
  openedById?: string;
  assignedReviewerId?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedDisputes {
  items: any[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export class DisputesService {
  /**
   * Create a new dispute
   */
  async createDispute(params: {
    dealId: string;
    openedById: string;
    reasonCategory: DisputeReason;
    reasonDescription: string;
  }) {
    const deal = await prisma.deal.findUnique({
      where: { id: params.dealId },
      include: { buyer: true, seller: true },
    });

    if (!deal) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
    }

    // Verify user is part of the deal
    if (deal.buyerId !== params.openedById && deal.sellerId !== params.openedById) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only deal participants can raise disputes' });
    }

    // Check if deal is in a state where dispute can be raised
    if (!['PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED'].includes(deal.state)) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Dispute can only be raised during active deal phases',
      });
    }

    // Check for existing open dispute
    const existingDispute = await prisma.dispute.findFirst({
      where: { dealId: params.dealId, state: { in: ['OPEN', 'EVIDENCE_PERIOD', 'UNDER_REVIEW'] } },
    });
    if (existingDispute) {
      throw new TRPCError({ code: 'CONFLICT', message: 'An open dispute already exists for this deal' });
    }

    const dispute = await prisma.dispute.create({
      data: {
        deal: { connect: { id: params.dealId } },
        opener: { connect: { id: params.openedById } },
        reasonCategory: params.reasonCategory as DisputeReason,
        reasonDescription: params.reasonDescription,
        state: 'OPEN' as DisputeState,
        evidenceDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // Update deal state to DISPUTED
    await prisma.deal.update({
      where: { id: params.dealId },
      data: { state: 'DISPUTED' },
    });

    // Create timeline event
    await prisma.dealTimelineEvent.create({
      data: {
        dealId: params.dealId,
        eventType: 'DISPUTE_OPENED',
        eventData: { disputeId: dispute.id, openedById: params.openedById, reason: params.reasonDescription },
      },
    });

    return dispute;
  }

  /**
   * Get dispute by ID
   */
  async getDispute(id: string) {
    return prisma.dispute.findUnique({
      where: { id },
      include: {
        deal: {
          include: {
            buyer: { select: { id: true, email: true, displayName: true } },
            seller: { select: { id: true, email: true, displayName: true } },
            agreements: { where: { version: 1 }, take: 1 },
            payments: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
        opener: { select: { id: true, email: true, displayName: true } },
        assignedReviewer: { select: { id: true, email: true, displayName: true } },
        evidence: { orderBy: { submittedAt: 'desc' } },
      },
    });
  }

  /**
   * Get disputes with filters
   */
  async getDisputes(filters: DisputeFilters): Promise<PaginatedDisputes> {
    const { state, dealId, openedById, assignedReviewerId, page = 1, limit = 20 } = filters;

    const where: Prisma.DisputeWhereInput = {
      ...(state && { state }),
      ...(dealId && { dealId }),
      ...(openedById && { openedBy: openedById }),
      ...(assignedReviewerId && { assignedReviewerId }),
    };

    const [items, total] = await Promise.all([
      prisma.dispute.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          deal: { select: { id: true, state: true } },
          opener: { select: { id: true, displayName: true } },
          assignedReviewer: { select: { id: true, displayName: true } },
        },
      }),
      prisma.dispute.count({ where }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /**
   * Add evidence to dispute
   */
  async addEvidence(params: {
    disputeId: string;
    submittedBy: string;
    type: string;
    text?: string;
    filesJson?: any;
  }) {
    const dispute = await prisma.dispute.findUnique({ where: { id: params.disputeId } });
    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify user is part of the deal
    const deal = await prisma.deal.findUnique({ where: { id: dispute.dealId } });
    if (!deal || (deal.buyerId !== params.submittedBy && deal.sellerId !== params.submittedBy)) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only deal participants can submit evidence' });
    }

    const evidence = await prisma.disputeEvidence.create({
      data: {
        disputeId: params.disputeId,
        submittedBy: params.submittedBy,
        text: params.text,
        filesJson: params.filesJson || [],
      },
    });

    // Update dispute state to EVIDENCE_PERIOD if it was OPEN
    if (dispute.state === 'OPEN') {
      await prisma.dispute.update({
        where: { id: params.disputeId },
        data: { state: 'EVIDENCE_PERIOD' },
      });
    }

    return evidence;
  }

  /**
   * Assign dispute to reviewer (admin)
   */
  async assignReviewer(disputeId: string, reviewerId: string) {
    const dispute = await prisma.dispute.findUnique({ where: { id: disputeId } });
    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify reviewer exists and has appropriate tier
    const reviewer = await prisma.user.findUnique({ where: { id: reviewerId } });
    if (!reviewer || reviewer.verificationTier !== 'BUSINESS') {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid reviewer' });
    }

    return prisma.dispute.update({
      where: { id: disputeId },
      data: { assignedReviewerId: reviewerId, state: 'UNDER_REVIEW' },
      include: { assignedReviewer: { select: { id: true, displayName: true } } },
    });
  }

  /**
   * Resolve dispute (reviewer/admin)
   */
  async resolveDispute(params: {
    disputeId: string;
    resolverId: string;
    decision: DisputeDecision;
    decisionRationale?: string;
  }) {
    const dispute = await prisma.dispute.findUnique({
      where: { id: params.disputeId },
      include: { deal: true },
    });

    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify resolver is assigned reviewer or admin
    const isReviewer = dispute.assignedReviewerId === params.resolverId;
    const resolver = await prisma.user.findUnique({ where: { id: params.resolverId } });
    const isAdmin = resolver && resolver.verificationTier === 'BUSINESS';

    if (!isReviewer && !isAdmin) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only assigned reviewer or admin can resolve dispute' });
    }

    if (dispute.state === 'DECIDED') {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Dispute already resolved' });
    }

    const resolvedDispute = await prisma.dispute.update({
      where: { id: params.disputeId },
      data: {
        state: 'DECIDED',
        decision: params.decision,
        decisionRationale: params.decisionRationale,
        decidedAt: new Date(),
      },
    });

    // Update deal state based on resolution
    let newDealState = dispute.deal.state;
    if (params.decision === 'FULL_RELEASE') {
      newDealState = 'RELEASED';
    } else if (params.decision === 'FULL_REFUND') {
      newDealState = 'REFUNDED';
    } else if (params.decision === 'PARTIAL_RELEASE') {
      newDealState = 'RESOLVED';
    } else if (params.decision === 'NO_ACTION') {
      newDealState = 'IN_PROGRESS';
    }

    await prisma.deal.update({
      where: { id: dispute.dealId },
      data: { state: newDealState },
    });

    // Create timeline event
    await prisma.dealTimelineEvent.create({
      data: {
        dealId: dispute.dealId,
        eventType: 'DISPUTE_RESOLVED',
        eventData: {
          disputeId: params.disputeId,
          decision: params.decision,
          resolverId: params.resolverId,
        },
      },
    });

    return resolvedDispute;
  }

  /**
   * Escalate dispute (request admin intervention)
   */
  async escalateDispute(disputeId: string, userId: string, reason: string) {
    const dispute = await prisma.dispute.findUnique({ where: { id: disputeId } });
    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify user is part of the deal
    const deal = await prisma.deal.findUnique({ where: { id: dispute.dealId } });
    if (!deal || (deal.buyerId !== userId && deal.sellerId !== userId)) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only deal participants can escalate' });
    }

    return prisma.dispute.update({
      where: { id: disputeId },
      data: { state: 'UNDER_REVIEW' },
    });
  }

  /**
   * Get dispute stats (admin)
   */
  async getStats() {
    const [total, open, underReview, decided, appealed] = await Promise.all([
      prisma.dispute.count(),
      prisma.dispute.count({ where: { state: 'OPEN' } }),
      prisma.dispute.count({ where: { state: 'UNDER_REVIEW' } }),
      prisma.dispute.count({ where: { state: 'DECIDED' } }),
      prisma.dispute.count({ where: { state: 'APPEALED' } }),
    ]);

    const resolutions = await prisma.dispute.groupBy({
      by: ['decision'],
      where: { state: 'DECIDED' },
      _count: true,
    });

    return { total, open, underReview, decided, appealed, resolutions };
  }
}

export const disputesService = new DisputesService();
