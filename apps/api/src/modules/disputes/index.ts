import { prisma } from '../../shared/infrastructure/database';
import { TRPCError } from '@trpc/server';
import { DisputeStatus, DisputeResolution, Prisma } from '@prisma/client';

/**
 * DisputesService - Handles dispute creation, evidence, resolution, and management
 *
 * Importers: disputes router, deals module (when dispute affects deal state)
 * Affected API: tRPC procedures for dispute CRUD, evidence, messages, resolution
 * Data schemas: Prisma models (Dispute, DisputeEvidence, DisputeMessage, Deal, DealTimeline), Zod validation
 */
export interface DisputeFilters {
  status?: DisputeStatus;
  dealId?: string;
  raisedById?: string;
  assignedToId?: string;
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
    raisedById: string;
    reason: string;
    description?: string;
    evidence?: string[];
  }) {
    const deal = await prisma.deal.findUnique({
      where: { id: params.dealId },
      include: { buyer: true, seller: true },
    });

    if (!deal) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
    }

    // Verify user is part of the deal
    if (deal.buyerId !== params.raisedById && deal.sellerId !== params.raisedById) {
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
      where: { dealId: params.dealId, status: { in: ['OPEN', 'UNDER_REVIEW', 'EVIDENCE_REQUIRED'] } },
    });
    if (existingDispute) {
      throw new TRPCError({ code: 'CONFLICT', message: 'An open dispute already exists for this deal' });
    }

    const dispute = await prisma.dispute.create({
      data: {
        dealId: params.dealId,
        raisedById: params.raisedById,
        reason: params.reason,
        description: params.description,
        evidence: params.evidence || [],
        status: 'OPEN',
      },
      include: {
        deal: { select: { id: true, title: true, state: true, buyerId: true, sellerId: true } },
        raisedBy: { select: { id: true, email: true, displayName: true } },
      },
    });

    // Update deal state to DISPUTED
    await prisma.deal.update({
      where: { id: params.dealId },
      data: { state: 'DISPUTED' },
    });

    // Create timeline event
    await prisma.dealTimeline.create({
      data: {
        dealId: params.dealId,
        eventType: 'DISPUTE_OPENED',
        metadata: { disputeId: dispute.id, raisedById: params.raisedById, reason: params.reason },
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
            agreement: true,
            payment: true,
          },
        },
        raisedBy: { select: { id: true, email: true, displayName: true } },
        assignedTo: { select: { id: true, email: true, displayName: true } },
        evidence: { orderBy: { createdAt: 'desc' } },
        messages: { orderBy: { createdAt: 'asc' }, include: { sender: { select: { id: true, displayName: true } } } },
      },
    });
  }

  /**
   * Get disputes with filters
   */
  async getDisputes(filters: DisputeFilters): Promise<PaginatedDisputes> {
    const { status, dealId, raisedById, assignedToId, page = 1, limit = 20 } = filters;

    const where: Prisma.DisputeWhereInput = {
      ...(status && { status }),
      ...(dealId && { dealId }),
      ...(raisedById && { raisedById }),
      ...(assignedToId && { assignedToId }),
    };

    const [items, total] = await Promise.all([
      prisma.dispute.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          deal: { select: { id: true, title: true, state: true } },
          raisedBy: { select: { id: true, displayName: true } },
          assignedTo: { select: { id: true, displayName: true } },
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
    submittedById: string;
    type: 'DOCUMENT' | 'SCREENSHOT' | 'MESSAGE' | 'FILE' | 'OTHER';
    content?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
  }) {
    const dispute = await prisma.dispute.findUnique({ where: { id: params.disputeId } });
    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify user is part of the deal
    const deal = await prisma.deal.findUnique({ where: { id: dispute.dealId } });
    if (!deal || (deal.buyerId !== params.submittedById && deal.sellerId !== params.submittedById)) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only deal participants can submit evidence' });
    }

    const evidence = await prisma.disputeEvidence.create({
      data: {
        disputeId: params.disputeId,
        submittedById: params.submittedById,
        type: params.type,
        content: params.content,
        fileUrl: params.fileUrl,
        fileName: params.fileName,
        fileSize: params.fileSize,
        mimeType: params.mimeType,
      },
    });

    // Update dispute status to EVIDENCE_REQUIRED if it was OPEN
    if (dispute.status === 'OPEN') {
      await prisma.dispute.update({
        where: { id: params.disputeId },
        data: { status: 'EVIDENCE_REQUIRED' },
      });
    }

    return evidence;
  }

  /**
   * Add message to dispute
   */
  async addMessage(params: {
    disputeId: string;
    senderId: string;
    content: string;
  }) {
    const dispute = await prisma.dispute.findUnique({ where: { id: params.disputeId } });
    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify user is part of the deal or assigned reviewer
    const deal = await prisma.deal.findUnique({ where: { id: dispute.dealId } });
    const isParticipant = deal && (deal.buyerId === params.senderId || deal.sellerId === params.senderId);
    const isReviewer = dispute.assignedToId === params.senderId;
    const isAdmin = false; // Would check admin role

    if (!isParticipant && !isReviewer && !isAdmin) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to message in this dispute' });
    }

    return prisma.disputeMessage.create({
      data: {
        disputeId: params.disputeId,
        senderId: params.senderId,
        content: params.content,
      },
      include: { sender: { select: { id: true, displayName: true } } },
    });
  }

  /**
   * Assign dispute to reviewer (admin)
   */
  async assignReviewer(disputeId: string, reviewerId: string) {
    const dispute = await prisma.dispute.findUnique({ where: { id: disputeId } });
    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify reviewer exists and has appropriate role
    const reviewer = await prisma.user.findUnique({ where: { id: reviewerId } });
    if (!reviewer || !['ADMIN', 'MODERATOR'].includes(reviewer.role)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid reviewer' });
    }

    return prisma.dispute.update({
      where: { id: disputeId },
      data: { assignedToId: reviewerId, status: 'UNDER_REVIEW' },
      include: { assignedTo: { select: { id: true, displayName: true } } },
    });
  }

  /**
   * Resolve dispute (reviewer/admin)
   */
  async resolveDispute(params: {
    disputeId: string;
    resolverId: string;
    resolution: DisputeResolution;
    resolutionNotes?: string;
    refundAmountCents?: number;
    releaseAmountCents?: number;
  }) {
    const dispute = await prisma.dispute.findUnique({
      where: { id: params.disputeId },
      include: { deal: true },
    });

    if (!dispute) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Dispute not found' });
    }

    // Verify resolver is assigned reviewer or admin
    const isReviewer = dispute.assignedToId === params.resolverId;
    const resolver = await prisma.user.findUnique({ where: { id: params.resolverId } });
    const isAdmin = resolver && ['ADMIN', 'MODERATOR'].includes(resolver.role);

    if (!isReviewer && !isAdmin) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only assigned reviewer or admin can resolve dispute' });
    }

    if (dispute.status === 'RESOLVED') {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Dispute already resolved' });
    }

    const resolvedDispute = await prisma.dispute.update({
      where: { id: params.disputeId },
      data: {
        status: 'RESOLVED',
        resolution: params.resolution,
        resolutionNotes: params.resolutionNotes,
        resolvedAt: new Date(),
        resolvedById: params.resolverId,
      },
    });

    // Update deal state based on resolution
    let newDealState = dispute.deal.state;
    if (params.resolution === 'BUYER_WINS') {
      newDealState = 'REFUNDED';
    } else if (params.resolution === 'SELLER_WINS') {
      newDealState = 'RELEASED';
    } else if (params.resolution === 'PARTIAL_REFUND') {
      newDealState = 'RESOLVED';
    }

    await prisma.deal.update({
      where: { id: dispute.dealId },
      data: { state: newDealState },
    });

    // Create timeline event
    await prisma.dealTimeline.create({
      data: {
        dealId: dispute.dealId,
        eventType: 'DISPUTE_RESOLVED',
        metadata: {
          disputeId: params.disputeId,
          resolution: params.resolution,
          resolverId: params.resolverId,
          refundAmountCents: params.refundAmountCents,
          releaseAmountCents: params.releaseAmountCents,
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
      data: { status: 'ESCALATED', metadata: { escalationReason: reason, escalatedBy: userId, escalatedAt: new Date() } },
    });
  }

  /**
   * Get dispute stats (admin)
   */
  async getStats() {
    const [total, open, underReview, resolved, escalated] = await Promise.all([
      prisma.dispute.count(),
      prisma.dispute.count({ where: { status: 'OPEN' } }),
      prisma.dispute.count({ where: { status: 'UNDER_REVIEW' } }),
      prisma.dispute.count({ where: { status: 'RESOLVED' } }),
      prisma.dispute.count({ where: { status: 'ESCALATED' } }),
    ]);

    const resolutions = await prisma.dispute.groupBy({
      by: ['resolution'],
      where: { status: 'RESOLVED' },
      _count: true,
    });

    return { total, open, underReview, resolved, escalated, resolutions };
  }
}

export const disputesService = new DisputesService();