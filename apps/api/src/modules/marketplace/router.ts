import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure, adminProcedure, publicProcedure } from '../../shared/api/middleware';
import { marketplaceService, ListingFilters } from './index';
import { ListingStatus, ListingType } from '@prisma/client';

/**
 * marketplaceRouter - tRPC procedures for marketplace listings, search, categories, and reviews
 *
 * Importers: root API router (apps/api/src/shared/api/router.ts)
 * Affected API: tRPC procedures for listing CRUD, search, reviews, categories (public + protected + admin)
 * Data schemas: Zod input validation, Prisma models (Listing, Category, Review)
 */
export const marketplaceRouter = router({
  /**
   * Get all categories
   */
  getCategories: publicProcedure.query(async () => {
    return marketplaceService.getCategories();
  }),

  /**
   * Get featured listings
   */
  getFeatured: publicProcedure
    .input(z.object({ limit: z.number().min(1).max(50).default(10) }))
    .query(async ({ input }) => {
      return marketplaceService.getFeaturedListings(input.limit);
    }),

  /**
   * Search listings
   */
  search: publicProcedure
    .input(
      z.object({
        query: z.string().optional(),
        categoryId: z.string().optional(),
        type: z.nativeEnum(ListingType).optional(),
        minPriceCents: z.number().min(0).optional(),
        maxPriceCents: z.number().min(0).optional(),
        sellerId: z.string().optional(),
        status: z.nativeEnum(ListingStatus).default('ACTIVE'),
        sortBy: z.enum(['newest', 'oldest', 'price_asc', 'price_desc', 'popular']).default('newest'),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
      })
    )
    .query(async ({ input }) => {
      return marketplaceService.searchListings(input as ListingFilters);
    }),

  /**
   * Get listing by ID (increments view count)
   */
  getListing: publicProcedure
    .input(z.object({ id: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const listing = await marketplaceService.getListing(input.id);
      if (!listing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Listing not found' });
      }
      // Increment view count (fire and forget)
      marketplaceService.incrementViewCount(input.id).catch(console.error);
      return listing;
    }),

  /**
   * Create a new listing
   */
  createListing: protectedProcedure
    .input(
      z.object({
        title: z.string().min(3).max(200),
        description: z.string().min(10).max(10000),
        type: z.nativeEnum(ListingType),
        categoryId: z.string().cuid(),
        priceCents: z.number().min(1).max(100000000),
        currency: z.string().length(3).default('USD'),
        images: z.array(z.string().url()).max(10).default([]),
        tags: z.array(z.string().max(30)).max(20).default([]),
        metadata: z.record(z.any()).default({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return marketplaceService.createListing({ ...input, sellerId: user.id });
    }),

  /**
   * Update a listing
   */
  updateListing: protectedProcedure
    .input(
      z.object({
        id: z.string().cuid(),
        title: z.string().min(3).max(200).optional(),
        description: z.string().min(10).max(10000).optional(),
        priceCents: z.number().min(1).max(100000000).optional(),
        currency: z.string().length(3).optional(),
        images: z.array(z.string().url()).max(10).optional(),
        tags: z.array(z.string().max(30)).max(20).optional(),
        metadata: z.record(z.any()).optional(),
        status: z.nativeEnum(ListingStatus).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      const { id, ...data } = input;
      return marketplaceService.updateListing(id, user.id, data);
    }),

  /**
   * Delete a listing
   */
  deleteListing: protectedProcedure
    .input(z.object({ id: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return marketplaceService.deleteListing(input.id, user.id);
    }),

  /**
   * Get my listings
   */
  getMyListings: protectedProcedure
    .input(
      z.object({
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return marketplaceService.getSellerListings(user.id, input.page, input.limit);
    }),

  /**
   * Get seller listings (public)
   */
  getSellerListings: publicProcedure
    .input(
      z.object({
        sellerId: z.string().cuid(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
      })
    )
    .query(async ({ input }) => {
      return marketplaceService.getSellerListings(input.sellerId, input.page, input.limit);
    }),

  /**
   * Create a review
   */
  createReview: protectedProcedure
    .input(
      z.object({
        listingId: z.string().cuid(),
        dealId: z.string().cuid(),
        rating: z.number().min(1).max(5),
        comment: z.string().max(2000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      return marketplaceService.createReview({ ...input, reviewerId: user.id });
    }),

  /**
   * Get reviews for a listing
   */
  getReviews: publicProcedure
    .input(
      z.object({
        listingId: z.string().cuid(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(50).default(10),
      })
    )
    .query(async ({ input }) => {
      return marketplaceService.getListingReviews(input.listingId, input.page, input.limit);
    }),

  // ============================================================================
  // Admin Procedures
  // ============================================================================

  /**
   * Admin: Create category
   */
  createCategory: adminProcedure
    .input(
      z.object({
        name: z.string().min(1).max(100),
        slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
        description: z.string().max(500).optional(),
        icon: z.string().optional(),
        parentId: z.string().cuid().optional(),
        sortOrder: z.number().default(0),
      })
    )
    .mutation(async ({ input }) => {
      return marketplaceService.createCategory(input);
    }),

  /**
   * Admin: Update category
   */
  updateCategory: adminProcedure
    .input(
      z.object({
        id: z.string().cuid(),
        name: z.string().min(1).max(100).optional(),
        slug: z.string().min(1).max(100).optional(),
        description: z.string().max(500).optional(),
        icon: z.string().optional(),
        parentId: z.string().cuid().optional(),
        sortOrder: z.number().optional(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      return marketplaceService.updateCategory(id, data);
    }),

  /**
   * Admin: Delete category
   */
  deleteCategory: adminProcedure
    .input(z.object({ id: z.string().cuid() }))
    .mutation(async ({ input }) => {
      return marketplaceService.deleteCategory(input.id);
    }),
});