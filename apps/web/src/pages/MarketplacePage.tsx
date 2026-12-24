import { useNavigate, Link } from '@tanstack/react-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { trpcClient } from '../lib/trpc';
import { useState, useCallback } from 'react';
import { Search, Filter, ChevronDown, ChevronUp, Star, Tag, DollarSign, ArrowRight, Loader2 } from 'lucide-react';
import { format } from 'date-fns';

/**
 * MarketplacePage - Browse and search marketplace listings
 *
 * Importers: router.tsx (route definition)
 * Affected API: tRPC marketplace.search
 * Data schemas: Zod validated search params, Prisma Listing model
 */
type MarketplaceSearch = {
  query?: string;
  category?: string;
  type?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: string;
};

function parseSearch(): MarketplaceSearch {
  const params = new URLSearchParams(window.location.search);
  return {
    query: params.get('query') || undefined,
    category: params.get('category') || undefined,
    type: params.get('type') || undefined,
    minPrice: params.get('minPrice') ? Number(params.get('minPrice')) : undefined,
    maxPrice: params.get('maxPrice') ? Number(params.get('maxPrice')) : undefined,
    sortBy: params.get('sortBy') || undefined,
  };
}

export function MarketplacePage() {
  const [search, setSearch] = useState<MarketplaceSearch>(parseSearch());
  const navigate = useNavigate();

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    error,
  } = useInfiniteQuery({
    queryKey: ['marketplace', search],
    queryFn: async ({ pageParam = 1 }) => {
      return trpcClient.marketplace.search.query({
        query: search.query,
        categoryId: search.category,
        minPriceCents: search.minPrice,
        maxPriceCents: search.maxPrice,
        sortBy: (search.sortBy || 'newest') as 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'popular',
        page: pageParam,
        limit: 12,
      });
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.page < lastPage.totalPages) {
        return lastPage.page + 1;
      }
      return undefined;
    },
    initialPageParam: 1,
  });

  const listings = data?.pages.flatMap((page) => page.items) || [];

  const handleSearch = useCallback((newSearch: Partial<MarketplaceSearch>) => {
    const next: MarketplaceSearch = {
      ...search,
      ...newSearch,
    };
    navigate({
      to: '/marketplace',
      search: () => ({
        query: next.query ?? undefined,
        category: next.category ?? undefined,
        type: next.type ?? undefined,
        minPrice: next.minPrice ?? undefined,
        maxPrice: next.maxPrice ?? undefined,
        sortBy: next.sortBy ?? undefined,
      }),
    });
  }, [navigate, search]);

  const clearFilters = useCallback(() => {
    navigate({
      to: '/marketplace',
      search: () => ({
        query: undefined,
        category: undefined,
        type: undefined,
        minPrice: undefined,
        maxPrice: undefined,
        sortBy: undefined,
      }),
    });
  }, [navigate]);

  const hasActiveFilters = !!(
    search.query ||
    search.category ||
    search.type ||
    search.minPrice ||
    search.maxPrice
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center py-12 px-4">
        <Loader2 className="h-12 w-12 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Marketplace</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Sidebar - Filters */}
          <aside className="lg:col-span-1">
            <div className="card p-6 sticky top-24 space-y-6">
              {/* Search */}
              <div>
                <label htmlFor="search" className="block text-sm font-medium text-gray-900 dark:text-white mb-2">
                  Search
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <input
                    id="search"
                    type="text"
                    value={search.query || ''}
                    onChange={(e) => handleSearch({ query: e.target.value || undefined })}
                    placeholder="Search listings..."
                    className="input pl-10 w-full"
                  />
                </div>
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-gray-900 dark:text-white mb-2">Category</label>
                <select
                  value={search.category || ''}
                  onChange={(e) => handleSearch({ category: e.target.value || undefined })}
                  className="input w-full"
                >
                  <option value="">All Categories</option>
                  {[]}
                </select>
              </div>

              {/* Type */}
              <div>
                <label className="block text-sm font-medium text-gray-900 dark:text-white mb-2">Type</label>
                <select
                  value={search.type || ''}
                  onChange={(e) => handleSearch({ type: e.target.value || undefined })}
                  className="input w-full"
                >
                  <option value="">All Types</option>
                  <option value="SERVICE">Service</option>
                  <option value="PRODUCT">Product</option>
                  <option value="DIGITAL">Digital</option>
                </select>
              </div>

              {/* Price Range */}
              <div>
                <label className="block text-sm font-medium text-gray-900 dark:text-white mb-2">Price Range</label>
                <div className="flex items-center gap-2">
                  <DollarSign className="text-gray-400" />
                  <input
                    type="number"
                    placeholder="Min"
                    value={search.minPrice || ''}
                    onChange={(e) => handleSearch({ minPrice: e.target.value ? Number(e.target.value) : undefined })}
                    className="input w-full"
                    min="0"
                  />
                  <span className="text-gray-400">-</span>
                  <input
                    type="number"
                    placeholder="Max"
                    value={search.maxPrice || ''}
                    onChange={(e) => handleSearch({ maxPrice: e.target.value ? Number(e.target.value) : undefined })}
                    className="input w-full"
                    min="0"
                  />
                </div>
              </div>

              {/* Sort By */}
              <div>
                <label className="block text-sm font-medium text-gray-900 dark:text-white mb-2">Sort By</label>
                <select
                  value={search.sortBy || 'newest'}
                  onChange={(e) => handleSearch({ sortBy: e.target.value })}
                  className="input w-full"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="popular">Most Popular</option>
                </select>
              </div>

              {/* Clear Filters */}
              {hasActiveFilters && (
                <button onClick={clearFilters} className="btn-outline w-full">
                  Clear Filters
                </button>
              )}
            </div>
          </aside>

          {/* Listings */}
          <div className="lg:col-span-3">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                {data?.pages[0]?.total || 0} listings found
              </h2>
            </div>

            {listings.length === 0 ? (
              <div className="card p-12 text-center">
                <Search className="h-16 w-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No listings found</h3>
                <p className="text-gray-600 dark:text-gray-400 mb-6">
                  Try adjusting your search or filters to find what you're looking for.
                </p>
                <Link to="/deal/new" className="btn-primary inline-flex">
                  <ArrowRight className="h-4 w-4 ml-2" />
                  Create a Deal
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {listings.map((listing) => (
                    <ListingCard key={listing.id} listing={listing} />
                  ))}
                </div>

                {/* Load More */}
                {hasNextPage && (
                  <div className="mt-8 text-center">
                    <button
                      onClick={() => fetchNextPage()}
                      disabled={isFetchingNextPage}
                      className="btn-outline"
                    >
                      {isFetchingNextPage ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        'Load More'
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function ListingCard({ listing }: { listing: any }) {
  const price = (listing.priceCents / 100).toLocaleString();
  const rating = listing.averageRating ? listing.averageRating.toFixed(1) : null;

  return (
    <Link to={`/deal/${listing.id}` as never} className="card-hover block h-full">
      <div className="h-full flex flex-col">
        {/* Image */}
        <div className="aspect-video bg-gray-100 dark:bg-gray-800 relative overflow-hidden">
          {listing.images?.[0] ? (
            <img
              src={listing.images[0]}
              alt={listing.title}
              className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              <Tag className="h-12 w-12" />
            </div>
          )}
          <div className="absolute top-2 right-2">
            <span className="badge-primary">{listing.type}</span>
          </div>
          {listing.isFeatured && (
            <div className="absolute top-2 left-2">
              <span className="badge-warning flex items-center gap-1">
                <Star className="h-3 w-3" />
                Featured
              </span>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4 flex flex-col flex-1">
          <div className="flex items-start justify-between gap-2 mb-2">
            <h3 className="font-semibold text-gray-900 dark:text-white line-clamp-2 flex-1">
              {listing.title}
            </h3>
          </div>

          <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2 mb-3 flex-1">
            {listing.description}
          </p>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {listing.category && (
                <span className="badge-gray">{listing.category.name}</span>
              )}
              {rating && (
                <span className="flex items-center gap-1 text-sm text-yellow-600 dark:text-yellow-400">
                  <Star className="h-4 w-4 fill-current" />
                  {rating} ({listing.reviewCount})
                </span>
              )}
            </div>
            <span className="text-lg font-bold text-gray-900 dark:text-white">${price}</span>
          </div>

          <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center text-sm font-medium text-primary">
                {listing.seller?.displayName?.charAt(0)?.toUpperCase() || listing.seller?.email?.charAt(0)?.toUpperCase()}
              </div>
              <span className="text-sm text-gray-600 dark:text-gray-400">
                {listing.seller?.displayName || listing.seller?.email}
              </span>
            </div>
            {listing.seller?.verificationTier && (
              <span className="badge-primary text-xs">{listing.seller.verificationTier}</span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}