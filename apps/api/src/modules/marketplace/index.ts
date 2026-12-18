import { prisma } from '../../shared/infrastructure/database';
import { TRPCError } from '@trpc/server';
import { ListingStatus, ListingType, Prisma } from '@prisma/client';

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
  type?: ListingType;
  minPriceCents?: number;
  maxPriceCents?: number;
  sellerId?: string;
  status?: ListingStatus;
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
    type: ListingType;
    categoryId: string;
    priceCents: number;
    currency: string;
    images?: string[];
    tags?: string[];
    metadata?: Record<string, any>;
  }) {
    return prisma.listing.create({
      data: {
        sellerId: params.sellerId,
        title: params.title,
        description: params.description,
        type: params.type,
        categoryId: params.categoryId,
        priceCents: params.priceCents,
        currency: params.currency,
        images: params.images || [],
        tags: params.tags || [],
        metadata: params.metadata || {},
        status: 'DRAFT',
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
    images?: string[];
    tags?: string[];
    metadata?: Record<string, any>;
    status?: ListingStatus;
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
      type,
      minPriceCents,
      maxPriceCents,
      sellerId,
      status = 'ACTIVE',
      sortBy = 'newest',
      page = 1,
      limit = 20,
    } = filters;

    const where: Prisma.ListingWhereInput = {
      status,
      ...(categoryId && { categoryId }),
      ...(type && { type }),
      ...(sellerId && { sellerId }),
      ...(query && {
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
          { tags: { hasSome: query.split(' ') } },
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
      where: { status: 'ACTIVE', isFeatured: true },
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
    // Verify deal exists and is completed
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

    // Check if review already exists
    const existingReview = await prisma.review.findFirst({
      where: { listingId: params.listingId, reviewerId: params.reviewerId, dealId: params.dealId },
    });
    if (existingReview) {
      throw new TRPCError({ code: 'CONFLICT', message: 'Review already exists for this deal' });
    }

    const review = await prisma.review.create({
      data: {
        listingId: params.listingId,
        reviewerId: params.reviewerId,
        dealId: params.dealId,
        rating: params.rating,
        comment: params.comment,
      },
      include: {
        reviewer: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    // Update listing rating
    await this.updateListingRating(params.listingId);

    return review;
  }

  /**
   * Update listing rating aggregate
   */
  private async updateListingRating(listingId: string) {
    const agg = await prisma.review.aggregate({
      where: { listingId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await prisma.listing.update({
      where: { id: listingId },
      data: {
        averageRating: agg._avg.rating || 0,
        reviewCount: agg._count.rating,
      },
    });
  }

  /**
   * Get reviews for a listing
   */
  async getListingReviews(listingId: string, page = 1, limit = 10) {
    const [items, total] = await Promise.all([
      prisma.review.findMany({
        where: { listingId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { reviewer: { select: { id: true, displayName: true, avatarUrl: true } } },
      }),
      prisma.review.count({ where: { listingId } }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /**
   * Get categories
   */
  async getCategories() {
    return prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { listings: { where: { status: 'ACTIVE' } } } } },
    });
  }

  /**
   * Create category (admin)
   */
  async createCategory(params: {
    name: string;
    slug: string;
    description?: string;
    icon?: string;
    parentId?: string;
    sortOrder?: number;
  }) {
    return prisma.category.create({ data: params });
  }

  /**
   * Update category (admin)
   */
  async updateCategory(id: string, data: Partial<{
    name: string;
    slug: string;
    description: string;
    icon: string;
    parentId: string;
    sortOrder: number;
    isActive: boolean;
  }>) {
    return prisma.category.update({ where: { id }, data });
  }

  /**
   * Delete category (admin)
   */
  async deleteCategory(id: string) {
    return prisma.category.delete({ where: { id } });
  }
}

export const marketplaceService = new MarketplaceService();