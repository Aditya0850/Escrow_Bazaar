import { prisma } from '../../shared/infrastructure/database';
import { TRPCError } from '@trpc/server';
import { ListingState, Prisma } from '@prisma/client';

/**
 * MarketplaceService - Handles marketplace listings, search, categories, and reviews
 *
 * Importers: marketplace router, deals module (when creating deal from listing)
 * Affected API: tRPC procedures for listing CRUD, search, reviews, categories
 * Data schemas: Prisma models (Listing, Category, Review, Deal), Zod input validation
 */
export interface ListingFilters {
  query?: string;
  categoryId?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  sellerId?: string;
  state?: ListingState;
  sortBy?: 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'popular';
  page?: number;
  limit?: number;
}

export interface PaginatedListings {
  items: any[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export class MarketplaceService {
  /**
   * Create a new listing
   */
  async createListing(params: {
    sellerId: string;
    title: string;
    description: string;
    categoryId: string;
    priceCents: number;
    currency: string;
  }) {
    return prisma.listing.create({
      data: {
        sellerId: params.sellerId,
        title: params.title,
        description: params.description,
        categoryId: params.categoryId,
        priceCents: params.priceCents,
        currency: params.currency,
        state: 'DRAFT',
      },
      include: {
        category: true,
        seller: {
          select: { id: true, email: true, displayName: true, verificationTier: true },
        },
      },
    });
  }

  /**
   * Get listing by ID
   */
  async getListing(id: string) {
    return prisma.listing.findUnique({
      where: { id },
      include: {
        category: true,
        seller: {
          select: { id: true, email: true, displayName: true, avatarUrl: true, verificationTier: true, createdAt: true },
        },
        reviews: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: {
            reviewer: { select: { id: true, displayName: true, avatarUrl: true } },
          },
        },
        _count: { select: { reviews: true } },
      },
    });
  }

  /**
   * Update listing
   */
  async updateListing(listingId: string, sellerId: string, data: {
    title?: string;
    description?: string;
    priceCents?: number;
    currency?: string;
    state?: ListingState;
  }) {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Listing not found' });
    }
    if (listing.sellerId !== sellerId) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to update this listing' });
    }

    return prisma.listing.update({
      where: { id: listingId },
      data,
      include: { category: true, seller: { select: { id: true, email: true, displayName: true, verificationTier: true } } },
    });
  }

  /**
   * Delete listing
   */
  async deleteListing(listingId: string, sellerId: string) {
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Listing not found' });
    }
    if (listing.sellerId !== sellerId) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to delete this listing' });
    }

    return prisma.listing.delete({ where: { id: listingId } });
  }

  /**
   * Search and filter listings
   */
  async searchListings(filters: ListingFilters): Promise<PaginatedListings> {
    const {
      query,
      categoryId,
      minPriceCents,
      maxPriceCents,
      sellerId,
      state = 'PUBLISHED',
      sortBy = 'newest',
      page = 1,
      limit = 20,
    } = filters;

    const where: Prisma.ListingWhereInput = {
      state,
      ...(categoryId && { categoryId }),
      ...(sellerId && { sellerId }),
      ...(query && {
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
        ],
      }),
      ...(minPriceCents !== undefined || maxPriceCents !== undefined) && {
        priceCents: {
          ...(minPriceCents !== undefined && { gte: minPriceCents }),
          ...(maxPriceCents !== undefined && { lte: maxPriceCents }),
        },
      },
    };

    const orderBy: Prisma.ListingOrderByWithRelationInput = (() => {
      switch (sortBy) {
        case 'oldest': return { createdAt: 'asc' };
        case 'price_asc': return { priceCents: 'asc' };
        case 'price_desc': return { priceCents: 'desc' };
        case 'popular': return { viewCount: 'desc' };
        default: return { createdAt: 'desc' };
      }
    })();

    const [items, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          category: true,
          seller: {
            select: { id: true, email: true, displayName: true, avatarUrl: true, verificationTier: true },
          },
        },
      }),
      prisma.listing.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get featured/popular listings
   */
  async getFeaturedListings(limit = 10) {
    return prisma.listing.findMany({
      where: { state: 'PUBLISHED' },
      orderBy: { viewCount: 'desc' },
      take: limit,
      include: { category: true, seller: { select: { id: true, displayName: true, verificationTier: true } } },
    });
  }

  /**
   * Get listings by seller
   */
  async getSellerListings(sellerId: string, page = 1, limit = 20) {
    return this.searchListings({ sellerId, page, limit });
  }

  /**
   * Increment view count
   */
  async incrementViewCount(listingId: string) {
    return prisma.listing.update({
      where: { id: listingId },
      data: { viewCount: { increment: 1 } },
    });
  }

  /**
   * Create a review
   */
  async createReview(params: {
    listingId: string;
    reviewerId: string;
    dealId: string;
    rating: number;
    comment?: string;
  }) {
    const deal = await prisma.deal.findUnique({
      where: { id: params.dealId },
      include: { listing: true },
    });

    if (!deal) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Deal not found' });
    }
    if (deal.listingId !== params.listingId) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Deal does not belong to this listing' });
    }
    if (deal.state !== 'COMPLETED') {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Can only review completed deals' });
    }
    if (deal.buyerId !== params.reviewerId && deal.sellerId !== params.reviewerId) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only deal participants can review' });
    }

    const existingReview = await prisma.review.findFirst({
      where: { listingId: params.listingId, reviewerId: params.reviewerId, dealId: params.dealId },
    });
    if (existingReview) {
      throw new TRPCError({ code: 'CONFLICT', message: 'Review already exists for this deal' });
    }

    const review = await prisma.review.create({
      data: {
        deal: { connect: { id: params.dealId } },
        reviewer: { connect: { id: params.reviewerId } },
        reviewee: { connect: { id: deal.sellerId === params.reviewerId ? deal.buyerId : deal.sellerId } },
        rating: params.rating,
        comment: params.comment,
      },
      include: {
        reviewer: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    return review;
  }
}

export const marketplaceService = new MarketplaceService();
