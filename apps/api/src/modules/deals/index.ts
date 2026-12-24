/**
 * Deals Module - Core escrow functionality
 * Deal creation, invitation, acceptance, payment, delivery, completion
 */

import { prisma } from '../../shared/infrastructure/database';
import { redis } from '../../shared/infrastructure/cache';
import { getVerificationLimits } from '../users';
import { DealId, UserId, Email, Currency, Money, Percentage, InvitationToken, AgreementHash, IdempotencyKey } from '@escrow-pigeon/shared';
import { ValidationError, NotFoundError, ForbiddenError, ConflictError, PaymentRequiredError } from '@escrow-pigeon/shared';

// ============================================================================
// Types
// ============================================================================

export interface CreateDealInput {
  title: string;
  description: string;
  categoryId: string;
  type: 'service' | 'asset';
  amountCents: number;
  currency: string;
  feePayer: 'buyer' | 'seller' | 'split';
  deliverables: Array<{
    name: string;
    description: string;
    acceptedFileTypes?: string[];
    deadlineDays?: number;
  }>;
  milestones?: Array<{
    sequence: number;
    title: string;
    description?: string;
    amountCents: number;
    dueAt: Date;
  }>;
  acceptanceWindowDays: number;
  autoAcceptEnabled: boolean;
  invitationExpiresHours: number;
  invitationMessage?: string;
  counterpartyEmail?: string;
}

export interface DealInvitationView {
  dealId: string;
  title: string;
  description: string;
  amountCents: number;
  currency: string;
  type: string;
  creator: { id: string; displayName?: string; verificationTier: string };
  deliverables: any[];
  milestones?: any[];
  acceptanceWindowDays: number;
  expiresAt: Date;
}

export interface DealDetail {
  id: string;
  title: string;
  description: string;
  amountCents: number;
  currency: string;
  state: string;
  role: 'buyer' | 'seller';
  counterparty: { id: string; displayName?: string; avatarUrl?: string; verificationTier: string };
  agreement: {
    version: number;
    contentHash: string;
    content: any;
    buyerAccepted: boolean;
    buyerAcceptedAt?: Date;
    sellerAccepted: boolean;
    sellerAcceptedAt?: Date;
  };
  milestones: any[];
  payment?: any;
  evidence: any[];
  timeline: any[];
  dispute?: any;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// Fee Calculation
// ============================================================================

const DEFAULT_PLATFORM_FEE_BPS = 400;
const DEFAULT_PLATFORM_FEE_FIXED_CENTS = 30;

export async function calculatePlatformFee(
  amountCents: number,
  currency: string,
  categoryId?: string
): Promise<number> {
  const feeCents = (amountCents * DEFAULT_PLATFORM_FEE_BPS) / 10000 + DEFAULT_PLATFORM_FEE_FIXED_CENTS;
  return Math.round(feeCents);
}

// ============================================================================
// Agreement Generation
// ============================================================================

export function generateAgreementContent(input: CreateDealInput, buyerId: string, sellerId: string, dealId: string): any {
  return {
    dealId,
    version: 1,
    title: input.title,
    description: input.description,
    type: input.type,
    amountCents: input.amountCents,
    currency: input.currency,
    feePayer: input.feePayer,
    platformFeeCents: 0,
    deliverables: input.deliverables,
    milestones: input.milestones || [],
    acceptanceWindowDays: input.acceptanceWindowDays,
    autoAcceptEnabled: input.autoAcceptEnabled,
    createdAt: new Date().toISOString(),
    parties: { buyer: buyerId, seller: sellerId },
    terms: [
      'Payment is held in escrow until delivery is accepted or dispute is resolved.',
      'Both parties must explicitly accept this agreement before payment can be initiated.',
      'Delivery must be completed within the agreed timeline.',
      'Disputes will be resolved through structured evidence review.',
      'Platform fees are deducted at settlement.',
    ],
  };
}

// ============================================================================
// Deal Service
// ============================================================================

export class DealService {
  static async createDeal(buyerId: string, input: CreateDealInput): Promise<{ dealId: string; invitationUrl: string; expiresAt: Date }> {
    const buyer = await prisma.user.findUnique({ where: { id: buyerId } });
    if (!buyer) throw new NotFoundError('User', buyerId);

    let sellerId: string;
    if (input.counterpartyEmail) {
      const seller = await prisma.user.findUnique({ where: { email: input.counterpartyEmail } });
      if (!seller) throw new NotFoundError('User', input.counterpartyEmail);
      if (seller.id === buyerId) throw new ValidationError('Cannot create deal with yourself');
      sellerId = seller.id;
    } else {
      throw new ValidationError('Counterparty email is required');
    }

    const amountCents = BigInt(input.amountCents);
    if (amountCents < 1000n) throw new ValidationError('Minimum deal amount is $10.00');

    const buyerLimits = getVerificationLimits(buyer.verificationTier);
    if (amountCents > buyerLimits.maxDealAmountCents) {
      throw new ValidationError(`Deal amount exceeds your limit of $${buyerLimits.maxDealAmountCents / 100}`);
    }

    const platformFeeCents = await calculatePlatformFee(input.amountCents, input.currency, input.categoryId);

    const agreementContent = generateAgreementContent(input, buyerId, sellerId, '');
    const agreementHash = await AgreementHash.create(JSON.stringify(agreementContent));

    const deal = await prisma.deal.create({
      data: {
        buyerId,
        sellerId,
        amountCents,
        currency: input.currency,
        feePayer: input.feePayer.toUpperCase() as any,
        platformFeeCents: BigInt(platformFeeCents),
        agreementHash: agreementHash.getValue(),
        maxHoldDays: 90,
        expiresAt: new Date(Date.now() + input.invitationExpiresHours * 60 * 60 * 1000),
      },
    });

    const agreementContentFinal = generateAgreementContent(input, buyerId, sellerId, deal.id);
    const finalHash = await AgreementHash.create(JSON.stringify(agreementContentFinal));

    await prisma.agreement.create({
      data: {
        dealId: deal.id,
        version: 1,
        contentHash: finalHash.getValue(),
        contentJson: agreementContentFinal,
      },
    });

    const invitationToken = InvitationToken.create();
    const invitationKey = `invitation:${invitationToken.getValue()}`;
    await redis.setex(invitationKey, input.invitationExpiresHours * 3600, JSON.stringify({
      dealId: deal.id,
      inviterId: buyerId,
      counterpartyEmail: input.counterpartyEmail,
    }));

    await prisma.dealTimelineEvent.create({
      data: { dealId: deal.id, eventType: 'DEAL_CREATED', eventData: { createdBy: buyerId } },
    });

    const invitationUrl = `${process.env.APP_URL}/deal/${deal.id}?token=${invitationToken.getValue()}`;

    return { dealId: deal.id, invitationUrl, expiresAt: new Date(Date.now() + input.invitationExpiresHours * 60 * 60 * 1000) };
  }

  static async getDealInvitation(dealId: string, token: string): Promise<DealInvitationView | null> {
    const invitationKey = `invitation:${token}`;
    const invitationData = await redis.get(invitationKey);
    if (!invitationData) return null;

    const deal = await prisma.deal.findUnique({
      where: { id: dealId },
      include: {
        buyer: { select: { id: true, displayName: true, avatarUrl: true, verificationTier: true } },
        agreements: { where: { version: 1 }, take: 1 },
      },
    });

    if (!deal || deal.state !== 'DRAFT') return null;

    const invitation = JSON.parse(invitationData);
    if (invitation.dealId !== dealId) return null;

    const contentJson = deal.agreements[0]?.contentJson as any;

    return {
      dealId: deal.id,
      title: contentJson?.title || '',
      description: contentJson?.description || '',
      amountCents: Number(deal.amountCents),
      currency: deal.currency,
      type: contentJson?.type || 'service',
      creator: deal.buyer as { id: string; displayName?: string; verificationTier: string },
      deliverables: contentJson?.deliverables || [],
      milestones: contentJson?.milestones || [],
      acceptanceWindowDays: contentJson?.acceptanceWindowDays || 7,
      expiresAt: deal.expiresAt || new Date(Date.now() + 72 * 3600 * 1000),
    };
  }

  static async acceptInvitation(userId: string, dealId: string, token: string): Promise<{ deal: any; agreement: any }> {
    const invitationKey = `invitation:${token}`;
    const invitationData = await redis.get(invitationKey);
    if (!invitationData) throw new ValidationError('Invalid or expired invitation');

    const invitation = JSON.parse(invitationData);
    if (invitation.dealId !== dealId) throw new ValidationError('Invalid invitation');

    const deal = await prisma.deal.findUnique({
      where: { id: dealId },
      include: { agreements: { where: { version: 1 } } },
    });

    if (!deal) throw new NotFoundError('Deal', dealId);
    if (deal.state !== 'DRAFT' && deal.state !== 'INVITED') throw new ConflictError('Deal cannot be accepted');

    const agreement = deal.agreements[0];
    if (!agreement) throw new NotFoundError('Agreement', '1');

    const isBuyer = deal.buyerId === userId;
    const isSeller = deal.sellerId === userId;
    if (!isBuyer && !isSeller) throw new ForbiddenError('Not a party to this deal');

    const updates: any = {};
    if (isBuyer) { updates.buyerAccepted = true; updates.buyerAcceptedAt = new Date(); }
    else { updates.sellerAccepted = true; updates.sellerAcceptedAt = new Date(); }

    await prisma.agreement.update({ where: { id: agreement.id }, data: updates });

    const updatedAgreement = await prisma.agreement.findUnique({ where: { id: agreement.id } });
    if (updatedAgreement!.buyerAccepted && updatedAgreement!.sellerAccepted) {
      await prisma.deal.update({ where: { id: dealId }, data: { state: 'ACCEPTED' } });
      await prisma.dealTimelineEvent.create({ data: { dealId, eventType: 'AGREEMENT_ACCEPTED', eventData: { acceptedBy: userId } } });
    } else {
      await prisma.deal.update({ where: { id: dealId }, data: { state: 'INVITED' } });
    }

    await redis.del(invitationKey);

    return { deal: await prisma.deal.findUnique({ where: { id: dealId } }), agreement: updatedAgreement };
  }

  static async declineInvitation(userId: string, dealId: string, token: string, reason?: string): Promise<void> {
    const invitationKey = `invitation:${token}`;
    const invitationData = await redis.get(invitationKey);
    if (!invitationData) throw new ValidationError('Invalid or expired invitation');

    const deal = await prisma.deal.findUnique({ where: { id: dealId } });
    if (!deal) throw new NotFoundError('Deal', dealId);

    const isBuyer = deal.buyerId === userId;
    const isSeller = deal.sellerId === userId;
    if (!isBuyer && !isSeller) throw new ForbiddenError('Not a party to this deal');

    await prisma.deal.update({ where: { id: dealId }, data: { state: 'CANCELLED', updatedAt: new Date() } });
    await prisma.dealTimelineEvent.create({ data: { dealId, eventType: 'DEAL_CANCELLED', eventData: { cancelledBy: userId, reason } } });
    await redis.del(invitationKey);
  }

  static async revokeInvitation(userId: string, dealId: string): Promise<void> {
    const deal = await prisma.deal.findUnique({ where: { id: dealId } });
    if (!deal) throw new NotFoundError('Deal', dealId);
    if (deal.buyerId !== userId) throw new ForbiddenError('Only deal creator can revoke invitation');

    await prisma.deal.update({ where: { id: dealId }, data: { state: 'CANCELLED', updatedAt: new Date() } });
    await prisma.dealTimelineEvent.create({ data: { dealId, eventType: 'DEAL_CANCELLED', eventData: { cancelledBy: userId, reason: 'Revoked by creator' } } });
  }

  static async getDeal(userId: string, dealId: string): Promise<DealDetail | null> {
    const deal = await prisma.deal.findUnique({
      where: { id: dealId },
      include: {
        buyer: { select: { id: true, displayName: true, avatarUrl: true, verificationTier: true } },
        seller: { select: { id: true, displayName: true, avatarUrl: true, verificationTier: true } },
        agreements: { orderBy: { version: 'desc' }, take: 1 },
        milestones: { include: { evidence: true }, orderBy: { sequence: 'asc' } },
        evidence: { orderBy: { submittedAt: 'desc' } },
        payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        disputes: { orderBy: { createdAt: 'desc' }, take: 1 },
        timelineEvents: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!deal) return null;
    if (deal.buyerId !== userId && deal.sellerId !== userId) throw new ForbiddenError('Not a party to this deal');

    const role = deal.buyerId === userId ? 'buyer' : 'seller';
    const counterparty = role === 'buyer' ? deal.seller : deal.buyer;

    const contentJson = deal.agreements[0]?.contentJson as any;

    return {
      id: deal.id,
      title: contentJson?.title || '',
      description: contentJson?.description || '',
      amountCents: Number(deal.amountCents),
      currency: deal.currency,
      state: deal.state,
      role,
      counterparty: counterparty as { id: string; displayName?: string; avatarUrl?: string; verificationTier: string },
      agreement: deal.agreements[0] ? {
        version: deal.agreements[0].version,
        contentHash: deal.agreements[0].contentHash,
        content: contentJson,
        buyerAccepted: deal.agreements[0].buyerAccepted,
        buyerAcceptedAt: deal.agreements[0].buyerAcceptedAt,
        sellerAccepted: deal.agreements[0].sellerAccepted,
        sellerAcceptedAt: deal.agreements[0].sellerAcceptedAt,
      } : undefined as any,
      milestones: deal.milestones,
      payment: deal.payments[0] ? { id: deal.payments[0].id, provider: deal.payments[0].provider, amountCents: Number(deal.payments[0].amountCents), currency: deal.payments[0].currency, state: deal.payments[0].state, authorizedAt: deal.payments[0].authorizedAt, capturedAt: deal.payments[0].capturedAt } : undefined,
      evidence: deal.evidence,
      timeline: deal.timelineEvents,
      dispute: deal.disputes[0] ? { id: deal.disputes[0].id, reasonCategory: deal.disputes[0].reasonCategory, state: deal.disputes[0].state } : undefined,
      createdAt: deal.createdAt, updatedAt: deal.updatedAt,
    };
  }

  static async getMyDeals(userId: string, options: { state?: string; role?: 'buyer' | 'seller'; cursor?: string; limit?: number } = {}) {
    const { state, role, cursor, limit = 20 } = options;

    const where: any = { OR: [{ buyerId: userId }, { sellerId: userId }], deletedAt: null };
    if (state) where.state = state;
    if (role === 'buyer') where.buyerId = userId;
    if (role === 'seller') where.sellerId = userId;

    const deals = await prisma.deal.findMany({
      where, orderBy: { updatedAt: 'desc' }, take: limit + 1,
      cursor: cursor ? { id: cursor } : undefined,
      include: { buyer: { select: { id: true, displayName: true, avatarUrl: true, verificationTier: true } }, seller: { select: { id: true, displayName: true, avatarUrl: true, verificationTier: true } }, agreements: { where: { version: 1 }, take: 1 } },
    });

    let nextCursor: string | undefined;
    if (deals.length > limit) { const nextDeal = deals.pop(); nextCursor = nextDeal!.id; }

    return { items: deals.map(deal => { const cj = (deal.agreements[0]?.contentJson as any); return { id: deal.id, title: cj?.title || '', amountCents: Number(deal.amountCents), currency: deal.currency, state: deal.state, role: deal.buyerId === userId ? 'buyer' : 'seller', counterparty: deal.buyerId === userId ? deal.seller : deal.buyer, createdAt: deal.createdAt, updatedAt: deal.updatedAt }; }), nextCursor, hasMore: !!nextCursor };
  }

  static async getDealTimeline(userId: string, dealId: string, cursor?: string, limit = 50) {
    const deal = await prisma.deal.findUnique({ where: { id: dealId } });
    if (!deal) throw new NotFoundError('Deal', dealId);
    if (deal.buyerId !== userId && deal.sellerId !== userId) throw new ForbiddenError('Not a party to this deal');

    const events = await prisma.dealTimelineEvent.findMany({ where: { dealId }, orderBy: { createdAt: 'desc' }, take: limit + 1, cursor: cursor ? { id: cursor } : undefined });
    let nextCursor: string | undefined;
    if (events.length > limit) { const nextEvent = events.pop(); nextCursor = nextEvent!.id; }
    return { items: events, nextCursor, hasMore: !!nextCursor };
  }
}

// ============================================================================
// Export all
// ============================================================================

export const Deals = { DealService } as const;