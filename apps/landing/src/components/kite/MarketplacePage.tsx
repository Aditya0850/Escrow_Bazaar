import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ImagePlus, Plus, Search, ShieldCheck, Star, Trash2, X } from "lucide-react";
import { PageShell, withTrpc } from "./PageShell";
import {
  API_ENABLED,
  CURRENCIES,
  DEFAULT_SERVICE_LISTINGS,
  addDealMessage,
  formatMoney,
  getSessionUser,
  getSharedDeals,
  getSharedListings,
  logPlatformEvent,
  saveSharedDeals,
  saveSharedListings,
  subscribeSync,
  withBase,
  type ServiceListing,
  type SharedEscrowDeal,
} from "./data";
import { Magnetic, Reveal, SectionKicker } from "./ui";
import { trpc } from "../../lib/trpc";

interface Category {
  id: string;
  name: string;
  slug: string;
}

const MOCK_CATEGORIES = ["All", "Engineering", "Design", "Motion", "Audits"];

function MarketplacePage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [currencyCode, setCurrencyCode] = useState("USD");
  const [selected, setSelected] = useState<ServiceListing | null>(null);
  const [bookedId, setBookedId] = useState<string | null>(null);
  const [sharedListings, setSharedListings] = useState<ServiceListing[]>(DEFAULT_SERVICE_LISTINGS);
  const [sharedDeals, setSharedDeals] = useState<SharedEscrowDeal[]>([]);
  const [showPublish, setShowPublish] = useState(false);

  // Seller Publish Service form state
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Engineering");
  const [newPrice, setNewPrice] = useState("1200");
  const [newTurnaround, setNewTurnaround] = useState("5 days");
  const [newDeliverables, setNewDeliverables] = useState("");
  const [newImage, setNewImage] = useState("/images/listings/design-system.jpg");

  useEffect(() => {
    setSharedListings(getSharedListings());
    setSharedDeals(getSharedDeals());
    return subscribeSync((kind) => {
      if (kind === "listings") setSharedListings(getSharedListings());
      if (kind === "deals") setSharedDeals(getSharedDeals());
    });
  }, []);

  const cur = CURRENCIES.find((c) => c.code === currencyCode) ?? CURRENCIES[0];

  // Check if we're in a browser environment (not static build)
  const isBrowser = typeof window !== "undefined";

  // Fetch categories and listings from backend when API is enabled
  const { data: categoriesData, isLoading: categoriesLoading } = trpc.marketplace.getCategories.useQuery(undefined, {
    enabled: isBrowser && API_ENABLED,
  });
  const { data: listingsData, isLoading: listingsLoading, refetch: refetchListings } = trpc.marketplace.search.useQuery({
    query: query || undefined,
    categoryId: category !== "All" ? category : undefined,
    sortBy: "newest",
    page: 1,
    limit: 20,
  }, {
    enabled: isBrowser && API_ENABLED,
  });

  const categories = useMemo(() => {
    if (!isBrowser || !categoriesData) return MOCK_CATEGORIES;
    return ["All", ...categoriesData.map((c: Category) => c.name)];
  }, [categoriesData, isBrowser]);

  const listings: ServiceListing[] = useMemo(() => {
    if (!isBrowser || !API_ENABLED || !listingsData?.listings) return sharedListings;
    return listingsData.listings.map((listing: any) => ({
      id: listing.id,
      title: listing.title,
      seller: listing.seller?.displayName || listing.seller?.email || "Unknown",
      location: "Remote",
      category: listing.category?.name || "Engineering",
      tier: listing.seller?.verificationTier === "BUSINESS" ? "Business" : "Verified",
      rating: listing.averageRating || 4.9,
      reviews: listing.reviewCount || 0,
      escrowsCompleted: listing.dealCount || 0,
      turnaround: "5 days",
      usdPrice: listing.priceCents / 100,
      tint: "var(--lilac)",
      image: listing.metadata?.image || "/images/listings/api-audit.jpg",
      deliverables: listing.metadata?.deliverables || [],
    }));
  }, [listingsData, isBrowser, sharedListings]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setNewImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const user = getSessionUser();
    const created: ServiceListing = {
      id: `l-${Date.now()}`,
      title: newTitle.trim(),
      seller: user ? user.email.split("@")[0] : "Verified Studio",
      location: "Remote",
      category: newCategory,
      tier: "Verified",
      rating: 5.0,
      reviews: 1,
      escrowsCompleted: 0,
      turnaround: newTurnaround.trim() || "5 days",
      usdPrice: Math.max(50, Number(newPrice) || 500),
      tint: "var(--mint)",
      image: newImage,
      deliverables: newDeliverables
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    if (created.deliverables.length === 0) {
      created.deliverables = ["Milestone source files", "Escrow protected delivery"];
    }
    const next = [created, ...sharedListings];
    setSharedListings(next);
    saveSharedListings(next);
    logPlatformEvent({
      actorRole: "seller",
      actorName: created.seller,
      action: "LISTING_PUBLISHED",
      targetId: created.id,
      summary: `Published "${created.title}" (${created.category})`,
      amountLabel: formatMoney(created.usdPrice, "USD"),
    });
    setNewTitle("");
    setNewDeliverables("");
    setShowPublish(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter((item) => {
      const catOk = category === "All" || item.category === category;
      const qOk =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.seller.toLowerCase().includes(q) ||
        item.deliverables.some((d) => d.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [query, category, listings]);

  return (
    <PageShell>
      <section className="bg-(--paper) px-5 pt-32 pb-20 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <div className="flex flex-wrap items-center gap-3">
              <SectionKicker>Seller Service Studio</SectionKicker>
              <a
                href={withBase("/client/marketplace")}
                className="kt-sticker-sm rounded-full bg-(--mint) px-4 py-1.5 text-xs font-black hover:bg-(--butter)"
              >
                Open Buyer / Client Marketplace →
              </a>
            </div>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
              <div>
                <h1 className="kt-display text-[clamp(2.8rem,6.5vw,5.2rem)] leading-[0.9]">
                  Vetted talent.
                  <br />
                  Escrow-backed work.
                </h1>
                <p className="mt-4 max-w-xl text-lg font-medium opacity-80">
                  Browse freelancers and agencies verified via Stripe Identity. Every booking is held safely in Stripe Connect until mutual delivery acceptance.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="kt-sticker-sm flex items-center gap-4 rounded-[22px] bg-(--butter) px-5 py-3">
                  <div>
                    <p className="text-xs font-extrabold tracking-[0.1em] uppercase opacity-70">Mutual release rate</p>
                    <p className="kt-display text-3xl leading-none">99.4%</p>
                  </div>
                  <div className="h-8 w-[2px] bg-(--ink)/20" />
                  <div>
                    <p className="text-xs font-extrabold tracking-[0.1em] uppercase opacity-70">Settlement</p>
                    <p className="text-sm font-black">USD · EUR · GBP · INR</p>
                  </div>
                </div>
                <Magnetic>
                  <button
                    type="button"
                    onClick={() => setShowPublish((v) => !v)}
                    className="kt-btn inline-flex items-center gap-2 rounded-full bg-(--tang) px-5 py-3.5 text-sm font-extrabold"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.75} />
                    {showPublish ? "Close Form" : "Publish Service"}
                  </button>
                </Magnetic>
              </div>
            </div>
          </Reveal>

          <AnimatePresence>
            {showPublish && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handlePublish}
                className="kt-sticker mt-8 overflow-hidden rounded-[28px] bg-(--mint-soft) p-6"
              >
                <h2 className="kt-display text-2xl">List a service with preview picture</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Service title (e.g. Next.js Audit)"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-extrabold"
                  >
                    <option value="Engineering">Engineering</option>
                    <option value="Design">Design</option>
                    <option value="Motion">Motion</option>
                    <option value="Audits">Audits</option>
                  </select>
                  <input
                    type="number"
                    min={50}
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="Price (USD)"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <input
                    value={newTurnaround}
                    onChange={(e) => setNewTurnaround(e.target.value)}
                    placeholder="Turnaround (e.g. 5 days)"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                </div>
                <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
                  <input
                    value={newDeliverables}
                    onChange={(e) => setNewDeliverables(e.target.value)}
                    placeholder="Deliverables (comma-separated, e.g. Figma file, React code, Tests)"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <label className="kt-btn inline-flex cursor-pointer items-center gap-2 rounded-full bg-(--paper) px-5 py-3 text-sm font-extrabold">
                    <ImagePlus className="h-4 w-4" /> Upload Service Picture
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={newImage.startsWith("data:") ? newImage : withBase(newImage)}
                      alt="Service preview"
                      className="h-14 w-24 rounded-xl border-2 border-(--ink) object-cover"
                    />
                    <span className="text-xs font-bold opacity-75">Preview thumbnail shown on Buyer &amp; Seller marketplaces</span>
                  </div>
                  <button type="submit" className="kt-btn rounded-full bg-(--ink) px-6 py-3 text-sm font-extrabold text-(--paper)">
                    Publish to Marketplace
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Search & Filters */}
          <div className="kt-sticker mt-10 flex flex-col gap-4 rounded-[28px] bg-(--lilac-soft) p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 opacity-60" strokeWidth={2.5} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search services, sellers, or deliverables..."
                aria-label="Search marketplace listings"
                className="w-full rounded-full border-2 border-(--ink) bg-(--paper) py-3 pr-4 pl-11 text-base font-bold placeholder:opacity-50"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => {
                const active = cat === category;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-full border-2 border-(--ink) px-4 py-2 text-sm font-extrabold transition-colors ${
                      active ? "bg-(--ink) text-(--paper)" : "bg-(--paper) hover:bg-(--butter)"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}

              <div className="ml-auto flex items-center gap-1 rounded-full border-2 border-(--ink) bg-(--paper) p-1">
                {CURRENCIES.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setCurrencyCode(c.code)}
                    className={`rounded-full px-3 py-1 text-xs font-black transition-colors ${
                      currencyCode === c.code ? "bg-(--mint) text-(--ink)" : "opacity-60 hover:opacity-100"
                    }`}
                  >
                    {c.code}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Listings Grid */}
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <motion.article
                key={item.id}
                whileHover={{ y: -6 }}
                transition={{ type: "spring", stiffness: 320, damping: 20 }}
                className="kt-sticker flex flex-col justify-between overflow-hidden rounded-[28px] bg-(--paper)"
              >
                <div>
                  <div className="flex items-center justify-between border-b-[2.5px] border-(--ink) px-5 py-3" style={{ background: item.tint }}>
                    <span className="text-xs font-black tracking-wider uppercase">{item.category}</span>
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-(--ink) bg-(--paper) px-2.5 py-0.5 text-xs font-black">
                      <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.75} />
                      {item.tier}
                    </span>
                  </div>

                  <div className="aspect-video w-full overflow-hidden border-b-[2.5px] border-(--ink) bg-white">
                    <img
                      src={item.image.startsWith("data:") ? item.image : withBase(item.image)}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  </div>

                  <div className="p-5">
                    <h2 className="text-xl leading-snug font-black">{item.title}</h2>
                    <p className="mt-1.5 text-sm font-bold opacity-70">
                      {item.seller} · {item.location}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-extrabold">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-4 w-4 fill-(--tang) text-(--ink)" strokeWidth={2} />
                        {item.rating.toFixed(2)} ({item.reviews})
                      </span>
                      <span className="opacity-50">•</span>
                      <span>{item.escrowsCompleted} escrows</span>
                      <span className="opacity-50">•</span>
                      <span>{item.turnaround}</span>
                    </div>

                    <ul className="mt-4 space-y-1.5 border-t-2 border-dashed border-(--ink)/20 pt-3">
                      {item.deliverables.map((d) => (
                        <li key={d} className="flex items-center gap-2 text-sm font-semibold opacity-85">
                          <Check className="h-4 w-4 shrink-0" strokeWidth={3} />
                          {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t-[2.5px] border-(--ink) bg-(--mint-soft) px-5 py-4">
                  <div>
                    <p className="text-xs font-extrabold tracking-wider uppercase opacity-60">
                      {sharedDeals.filter((d) => d.title === item.title).length} active buyer order(s)
                    </p>
                    <p className="kt-display text-3xl leading-none">
                      {formatMoney(item.usdPrice * cur.rate, cur.code, 0)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.id.startsWith("l-") && (
                      <button
                        type="button"
                        aria-label="Remove listing"
                        onClick={() => {
                          const next = sharedListings.filter((l) => l.id !== item.id);
                          setSharedListings(next);
                          saveSharedListings(next);
                        }}
                        className="grid h-10 w-10 place-items-center rounded-full border-2 border-(--ink) bg-(--pink)"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <Magnetic>
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(item);
                          setBookedId(null);
                        }}
                        className="kt-btn rounded-full bg-(--tang) px-5 py-2.5 text-sm font-extrabold text-(--ink)"
                      >
                        Preview Deal
                      </button>
                    </Magnetic>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>

          {(listingsLoading || categoriesLoading) && (
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="kt-sticker flex flex-col justify-between overflow-hidden rounded-[28px] bg-(--paper) animate-pulse">
                  <div className="border-b-[2.5px] border-(--ink) px-5 py-3 bg-(--lilac-soft)">
                    <div className="h-4 w-24 bg-(--ink)/10 rounded" />
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="h-6 w-3/4 bg-(--ink)/10 rounded" />
                    <div className="h-4 w-1/2 bg-(--ink)/10 rounded" />
                    <div className="h-4 w-full bg-(--ink)/10 rounded" />
                    <div className="h-4 w-5/6 bg-(--ink)/10 rounded" />
                    <div className="h-4 w-4/5 bg-(--ink)/10 rounded" />
                  </div>
                  <div className="flex items-center justify-between border-t-[2.5px] border-(--ink) bg-(--mint-soft) px-5 py-4">
                    <div className="h-8 w-32 bg-(--ink)/10 rounded" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!listingsLoading && !categoriesLoading && filtered.length === 0 && (
            <div className="kt-sticker mt-10 rounded-[28px] bg-(--butter) p-10 text-center">
              <p className="kt-display text-3xl">No matching services</p>
              <p className="mt-2 font-bold opacity-75">Try clearing your search or switching categories.</p>
            </div>
          )}
        </div>
      </section>

      {/* Booking Modal */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-(--ink)/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="kt-sticker relative w-full max-w-lg rounded-[32px] bg-(--paper) p-6 sm:p-8"
            >
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSelected(null)}
                className="absolute top-5 right-5 grid h-10 w-10 place-items-center rounded-full border-2 border-(--ink) bg-(--butter)"
              >
                <X className="h-5 w-5" strokeWidth={2.75} />
              </button>

              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-(--ink) bg-(--mint) px-3 py-1 text-xs font-black uppercase">
                Stripe Connect Protected
              </span>
              <h3 className="kt-display mt-4 text-3xl leading-tight">{selected.title}</h3>
              <p className="mt-1 font-bold opacity-70">
                Seller: {selected.seller} ({selected.tier} Tier)
              </p>

              <div className="mt-5 rounded-[20px] border-2 border-(--ink) bg-(--lilac-soft) p-4 text-sm font-bold">
                <div className="flex justify-between">
                  <span>Escrow Milestone ({cur.code})</span>
                  <span className="font-black">{formatMoney(selected.usdPrice * cur.rate, cur.code)}</span>
                </div>
                <div className="mt-2 flex justify-between opacity-75">
                  <span>Platform fee (2.5%)</span>
                  <span>{formatMoney(selected.usdPrice * cur.rate * 0.025, cur.code)}</span>
                </div>
                <div className="mt-2 flex justify-between border-t-2 border-dashed border-(--ink)/25 pt-2">
                  <span>Settlement</span>
                  <span>Seller receives {cur.code} on mutual acceptance</span>
                </div>
              </div>

              {bookedId === selected.id ? (
                <div className="mt-6 rounded-[20px] border-2 border-(--ink) bg-(--mint) p-4 text-center">
                  <p className="font-black">Draft escrow created!</p>
                  <p className="mt-1 text-sm font-bold opacity-80">Continue in your Escrow Workspace to fund via Stripe Connect.</p>
                  <a href={withBase("/escrow")} className="kt-btn mt-4 inline-block rounded-full bg-(--ink) px-6 py-3 text-sm font-extrabold text-(--paper)">
                    Open Escrow Workspace
                  </a>
                </div>
              ) : (
                <div className="mt-6 flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="kt-btn rounded-full bg-(--paper) px-5 py-3 text-sm font-extrabold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sellerUser = getSessionUser();
                      if (!sellerUser) {
                        window.location.href = withBase("/login");
                        return;
                      }
                      const id = `ESC-${Math.floor(4200 + Math.random() * 700)}`;
                      const amount = Math.round(selected.usdPrice * cur.rate);
                      saveSharedDeals([
                        {
                          id,
                          title: selected.title,
                          seller: selected.seller,
                          buyer: "Pending Client",
                          amount,
                          currency: cur.code as "USD" | "EUR" | "GBP" | "INR",
                          status: "funded",
                          updatedAt: "Just now",
                          deliverable: selected.deliverables.join(" · "),
                          category: selected.category,
                        },
                        ...getSharedDeals(),
                      ]);
                      addDealMessage({
                        dealId: id,
                        senderRole: "seller",
                        senderName: selected.seller,
                        message: `Created escrow offer for "${selected.title}" (${formatMoney(amount, cur.code)}).`,
                        type: "negotiation",
                      });
                      logPlatformEvent({
                        actorRole: "seller",
                        actorName: sellerUser.email.split("@")[0],
                        action: "ESCROW_OFFER_SENT",
                        targetId: id,
                        summary: `Sent offer for "${selected.title}"`,
                        amountLabel: formatMoney(amount, cur.code),
                      });
                      setBookedId(selected.id);
                    }}
                    className="kt-btn rounded-full bg-(--tang) px-6 py-3 text-sm font-extrabold"
                  >
                    {getSessionUser() ? "Send Escrow Offer" : "Log in as Seller to Send Offer"}
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageShell>
  );
}

export default withTrpc(MarketplacePage);
