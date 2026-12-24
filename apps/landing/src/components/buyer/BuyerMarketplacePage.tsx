import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, Lock, Search, ShieldCheck, Star, X } from "lucide-react";
import { BuyerShell } from "./BuyerShell";
import {
  CURRENCIES,
  DEFAULT_SERVICE_LISTINGS,
  addDealMessage,
  formatMoney,
  getBuyerUser,
  getSharedDeals,
  getSharedListings,
  logPlatformEvent,
  saveSharedDeals,
  subscribeSync,
  withBase,
  type ServiceListing,
} from "../kite/data";

const CATEGORIES = ["All", "Engineering", "Design", "Motion", "Audits"] as const;

export default function BuyerMarketplacePage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [currencyCode, setCurrencyCode] = useState<"USD" | "EUR" | "GBP" | "INR">("USD");
  const [listings, setListings] = useState<ServiceListing[]>(DEFAULT_SERVICE_LISTINGS);
  const [selected, setSelected] = useState<ServiceListing | null>(null);
  const [createdDealId, setCreatedDealId] = useState<string | null>(null);

  useEffect(() => {
    setListings(getSharedListings());
    return subscribeSync((kind) => {
      if (kind === "listings") setListings(getSharedListings());
    });
  }, []);

  const buyerUser = getBuyerUser();
  const cur = CURRENCIES.find((c) => c.code === currencyCode) ?? CURRENCIES[0];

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

  const handleFundEscrow = () => {
    if (!selected) return;
    if (!buyerUser) {
      window.location.href = withBase("/client/login");
      return;
    }
    const id = `ESC-${Math.floor(4100 + Math.random() * 800)}`;
    const amount = Math.round(selected.usdPrice * cur.rate);
    const existing = getSharedDeals();
    const buyerName = buyerUser.email.split("@")[0];
    saveSharedDeals([
      {
        id,
        title: selected.title,
        seller: selected.seller,
        buyer: buyerName,
        amount,
        currency: currencyCode,
        status: "funded",
        updatedAt: "Just now",
        deliverable: selected.deliverables.join(" · "),
        category: selected.category,
      },
      ...existing,
    ]);
    addDealMessage({
      dealId: id,
      senderRole: "buyer",
      senderName: buyerName,
      message: `Funded ${formatMoney(amount, currencyCode)} in Stripe Connect custody for "${selected.title}".`,
      type: "payment",
    });
    logPlatformEvent({
      actorRole: "buyer",
      actorName: buyerName,
      action: "ESCROW_FUNDED",
      targetId: id,
      summary: `Booked "${selected.title}" with ${selected.seller}`,
      amountLabel: formatMoney(amount, currencyCode),
    });
    setCreatedDealId(id);
  };

  return (
    <BuyerShell>
      {/* Editorial Drop / Hero Spec Block */}
      <section className="mx-auto max-w-[1440px] px-4 pt-8 pb-10 sm:px-8 lg:px-12 lg:pt-12">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <span className="bp-badge">Drop 01 · Verified Digital Services</span>
            <h1 className="bp-display mt-5 text-[clamp(40px,6.2vw,88px)]">
              BUYER
              <br />
              MARKETPLACE.
            </h1>
          </div>
          <div className="lg:col-span-5">
            <p className="text-base text-(--bp-sec)">
              Hire verified freelancers and agencies on fixed-scope milestones. Every booking is held inside Stripe Connect until you inspect and approve delivery.
            </p>
            <div className="bp-dashed-t mt-5 grid grid-cols-3">
              <div className="bp-dashed-r bp-dashed-b py-3 pr-3">
                <p className="bp-label">Currencies</p>
                <p className="bp-display mt-1 text-2xl">4</p>
              </div>
              <div className="bp-dashed-r bp-dashed-b px-3 py-3">
                <p className="bp-label">Escrow Fee</p>
                <p className="bp-display mt-1 text-2xl">2.5%</p>
              </div>
              <div className="bp-dashed-b py-3 pl-3">
                <p className="bp-label">Custody</p>
                <p className="bp-display mt-1 text-2xl">100%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bp-card mt-8 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-(--bp-sec)" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search services, agencies, or deliverables..."
              className="bp-field pl-10!"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full border-2 border-(--bp-ink) px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                  category === cat
                    ? "bg-(--bp-yellow) text-(--bp-ink)"
                    : "bg-(--bp-surface) text-(--bp-ink) hover:bg-(--bp-yellow)/50"
                }`}
              >
                {cat}
              </button>
            ))}

            <div className="ml-auto flex gap-1 rounded-full bg-(--bp-bg) p-1">
              {(["USD", "EUR", "GBP", "INR"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrencyCode(code)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                    currencyCode === code ? "bg-(--bp-yellow) text-(--bp-ink)" : "text-(--bp-sec)"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Spec-Sheet Service Cards */}
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article key={item.id} className="bp-card flex flex-col justify-between p-5">
              <div>
                <div className="mb-4 aspect-video w-full overflow-hidden rounded-[12px] border-2 border-(--bp-ink) bg-(--bp-bg)">
                  <img
                    src={item.image.startsWith("data:") ? item.image : withBase(item.image)}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="bp-label">{item.category}</span>
                  <span className="inline-flex items-center gap-1 rounded-full border-2 border-(--bp-ink) bg-(--bp-yellow) px-3 py-1 text-[11px] font-bold uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" /> {item.tier}
                  </span>
                </div>

                <h2 className="bp-display mt-4 text-2xl leading-[1.02]!">{item.title}</h2>
                <p className="mt-2 text-sm text-(--bp-sec)">
                  {item.seller} · {item.location}
                </p>

                {/* Dashed Spec Rows */}
                <dl className="mt-5 text-sm">
                  <div className="bp-dashed-t flex justify-between py-2">
                    <dt className="text-(--bp-sec)">Turnaround</dt>
                    <dd className="font-semibold">{item.turnaround}</dd>
                  </div>
                  <div className="bp-dashed-t flex justify-between py-2">
                    <dt className="text-(--bp-sec)">Rating</dt>
                    <dd className="inline-flex items-center gap-1 font-semibold">
                      <Star className="h-3.5 w-3.5 fill-(--bp-ink)" /> {item.rating.toFixed(2)} ({item.reviews})
                    </dd>
                  </div>
                  <div className="bp-dashed-t bp-dashed-b py-2.5">
                    <dt className="bp-label mb-1.5">Included Deliverables</dt>
                    <dd className="space-y-1">
                      {item.deliverables.map((d) => (
                        <span key={d} className="flex items-center gap-1.5 text-xs font-medium">
                          <Check className="h-3.5 w-3.5 shrink-0" /> {d}
                        </span>
                      ))}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3">
                <div>
                  <p className="bp-label">Fixed Milestone</p>
                  <p className="bp-display mt-0.5 text-3xl">
                    {formatMoney(item.usdPrice * cur.rate, cur.code, 0)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(item);
                    setCreatedDealId(null);
                  }}
                  className="bp-btn"
                >
                  Fund Escrow <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Buyer Checkout Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-(--bp-ink)/70 p-4">
          <div role="dialog" aria-modal="true" className="bp-card relative w-full max-w-lg p-6 sm:p-8">
            <button
              type="button"
              aria-label="Close"
              onClick={() => setSelected(null)}
              className="absolute top-5 right-5 grid h-9 w-9 place-items-center rounded-full bg-(--bp-icon)"
            >
              <X className="h-4 w-4" />
            </button>

            <span className="bp-badge">Stripe Connect Buyer Custody</span>
            <h3 className="bp-display mt-4 text-2xl">{selected.title}</h3>
            <p className="mt-1 text-sm text-(--bp-sec)">
              Seller: {selected.seller} · {selected.turnaround} delivery
            </p>

            <div className="mt-5 space-y-2 text-sm">
              <div className="bp-dashed-t flex justify-between py-2">
                <span className="text-(--bp-sec)">Milestone Principal</span>
                <span className="font-semibold">{formatMoney(selected.usdPrice * cur.rate, cur.code, 0)}</span>
              </div>
              <div className="bp-dashed-t flex justify-between py-2">
                <span className="text-(--bp-sec)">Buyer Escrow Protection (2.5%)</span>
                <span className="font-semibold">{formatMoney(selected.usdPrice * cur.rate * 0.025, cur.code)}</span>
              </div>
              <div className="bp-dashed-t bp-dashed-b flex justify-between py-2.5 font-semibold">
                <span>Release Trigger</span>
                <span>Mutual Buyer Acceptance</span>
              </div>
            </div>

            {createdDealId ? (
              <div className="bp-panel-cobalt mt-6 p-5 text-center">
                <p className="bp-display text-2xl text-(--bp-yellow)">{createdDealId} FUNDED</p>
                <p className="mt-1 text-xs text-white/80">Added to your Buyer Dashboard under Stripe Connect custody.</p>
                <a href={withBase("/client/dashboard")} className="bp-btn mt-4 no-underline">
                  View in Buyer Dashboard
                </a>
              </div>
            ) : (
              <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
                <button type="button" onClick={() => setSelected(null)} className="bp-btn-outline">
                  Cancel
                </button>
                <button type="button" onClick={handleFundEscrow} className="bp-btn">
                  {buyerUser ? (
                    "Confirm & Fund Milestone"
                  ) : (
                    <>
                      <Lock className="h-4 w-4" /> Log in as Client to Fund
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </BuyerShell>
  );
}
