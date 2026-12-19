import { useState, useMemo } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, FileText, Lock, Plus, Send, Shield } from "lucide-react";
import { PageShell } from "./PageShell";
import { formatMoney } from "./data";
import { Magnetic, Reveal, SectionKicker } from "./ui";
import { trpc } from "../../lib/trpc";

type EscrowStatus = "funded" | "delivered" | "released" | "disputed";

interface EscrowItem {
  id: string;
  title: string;
  counterparty: string;
  role: "Buyer" | "Seller";
  amount: number;
  currency: "USD" | "EUR" | "GBP" | "INR";
  status: EscrowStatus;
  updatedAt: string;
  deliverable: string;
  evidence?: string;
}

const STATUS_STYLE: Record<EscrowStatus, { label: string; bg: string }> = {
  funded: { label: "Funded in Stripe Connect", bg: "var(--butter)" },
  delivered: { label: "Delivery Submitted", bg: "var(--lilac)" },
  released: { label: "Released", bg: "var(--mint)" },
  disputed: { label: "In Dispute Review", bg: "var(--pink)" },
};

// Mock data for static build
const MOCK_ESCROWS: EscrowItem[] = [
  {
    id: "ESC-4021",
    title: "Brand Motion Kit (6 Loops)",
    counterparty: "Studio Nord",
    role: "Buyer",
    amount: 2400,
    currency: "EUR",
    status: "delivered",
    updatedAt: "Today, 11:20",
    deliverable: "6x 4K ProRes + Lottie JSON bundle uploaded",
  },
  {
    id: "ESC-4019",
    title: "Fastify + tRPC Security Audit",
    counterparty: "Albion Labs",
    role: "Buyer",
    amount: 1600,
    currency: "GBP",
    status: "funded",
    updatedAt: "Yesterday",
    deliverable: "Held in Stripe Connect · Due in 3 days",
  },
  {
    id: "ESC-3998",
    title: "Landing Page & Design System",
    counterparty: "Pebble & Co",
    role: "Seller",
    amount: 1850,
    currency: "USD",
    status: "released",
    updatedAt: "Dec 14",
    deliverable: "Mutual acceptance logged · Settled in USD",
  },
  {
    id: "ESC-3984",
    title: "Checkout Webhook Refactor",
    counterparty: "Kestrel Retail",
    role: "Seller",
    amount: 1200,
    currency: "USD",
    status: "disputed",
    updatedAt: "Dec 12",
    deliverable: "Evidence submitted · Platform review in progress",
    evidence: "PR #142 merged + Stripe test webhook logs attached.",
  },
];

export default function EscrowPage() {
  const [filter, setFilter] = useState<"all" | EscrowStatus>("all");
  const [showNew, setShowNew] = useState(false);
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState("");

  // New escrow form state
  const [title, setTitle] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [amount, setAmount] = useState("1500");
  const [currency, setCurrency] = useState<"USD" | "EUR" | "GBP" | "INR">("USD");
  const [deliverable, setDeliverable] = useState("");

  // Check if we're in a browser environment (not static build)
  const isBrowser = typeof window !== "undefined";

  // Fetch deals from backend (only in browser)
  const { data: dealsData, isLoading } = trpc.deals.getMyDeals.useQuery({
    limit: 20,
  }, {
    enabled: isBrowser,
  });

  // Map backend deals to UI format
  const escrows: EscrowItem[] = useMemo(() => {
    if (!isBrowser) return MOCK_ESCROWS;
    if (!dealsData?.deals) return MOCK_ESCROWS;
    return dealsData.deals.map((deal: any) => {
      const isBuyer = deal.buyerId === deal.user?.id; // This would need user context
      return {
        id: deal.id,
        title: deal.title,
        counterparty: isBuyer ? deal.seller?.displayName : deal.buyer?.displayName,
        role: isBuyer ? "Buyer" : "Seller",
        amount: deal.amountCents / 100,
        currency: deal.currency as "USD" | "EUR" | "GBP" | "INR",
        status: mapDealStateToStatus(deal.state),
        updatedAt: new Date(deal.updatedAt).toLocaleDateString(),
        deliverable: deal.deliverables?.[0]?.name || "Milestone",
        evidence: deal.dispute?.evidence,
      };
    });
  }, [dealsData, isBrowser]);

  const visible = escrows.filter((e) => filter === "all" || e.status === filter);

  const updateStatus = (id: string, status: EscrowStatus, extra?: Partial<EscrowItem>) => {
    // This would need to call the backend API to update deal state
    console.log("Update status:", id, status, extra);
  };

  const createEscrow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !counterparty.trim()) return;
    // This would call the backend createDeal mutation
    console.log("Create escrow:", { title, counterparty, amount, currency, deliverable });
    setTitle("");
    setCounterparty("");
    setDeliverable("");
    setShowNew(false);
  };

  const heldCount = escrows.filter((e) => e.status === "funded" || e.status === "delivered").length;
  const releasedCount = escrows.filter((e) => e.status === "released").length;

  function mapDealStateToStatus(state: string): EscrowStatus {
    switch (state) {
      case "PAYMENT_AUTHORIZED":
      case "IN_PROGRESS":
        return "funded";
      case "DELIVERED":
        return "delivered";
      case "RELEASED":
      case "COMPLETED":
        return "released";
      case "DISPUTED":
        return "disputed";
      default:
        return "funded";
    }
  }

  return (
    <PageShell>
      <section className="bg-(--paper) px-5 pt-32 pb-24 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionKicker>Escrow Workspace</SectionKicker>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
              <div>
                <h1 className="kt-display text-[clamp(2.8rem,6.5vw,5rem)] leading-[0.9]">
                  Escrows &amp; Disputes.
                </h1>
                <p className="mt-3 max-w-xl text-lg font-medium opacity-80">
                  Create milestone escrows, confirm delivery for instant Stripe Connect release, or submit structured dispute evidence.
                </p>
              </div>

              <Magnetic>
                <button
                  type="button"
                  onClick={() => setShowNew((s) => !s)}
                  className="kt-btn inline-flex items-center gap-2 rounded-full bg-(--tang) px-6 py-3.5 text-base font-extrabold"
                >
                  <Plus className="h-5 w-5" strokeWidth={2.75} />
                  {showNew ? "Close form" : "New Escrow"}
                </button>
              </Magnetic>
            </div>
          </Reveal>

          {/* Metrics strip */}
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            <div className="kt-sticker-sm rounded-[24px] bg-(--butter) p-5">
              <p className="text-xs font-extrabold tracking-wider uppercase opacity-70">Active in Stripe Connect</p>
              <p className="kt-display mt-1 text-4xl leading-none">{heldCount}</p>
            </div>
            <div className="kt-sticker-sm rounded-[24px] bg-(--mint) p-5">
              <p className="text-xs font-extrabold tracking-wider uppercase opacity-70">Released Milestones</p>
              <p className="kt-display mt-1 text-4xl leading-none">{releasedCount}</p>
            </div>
            <div className="kt-sticker-sm rounded-[24px] bg-(--lilac-soft) p-5">
              <p className="text-xs font-extrabold tracking-wider uppercase opacity-70">Compliance &amp; Security</p>
              <p className="mt-1 flex items-center gap-2 text-lg font-black">
                <Lock className="h-5 w-5" strokeWidth={2.5} /> PCI SAQ A · No Crypto
              </p>
            </div>
          </div>

          {/* New Escrow Form */}
          <AnimatePresence>
            {showNew && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={createEscrow}
                className="kt-sticker mt-8 overflow-hidden rounded-[28px] bg-(--mint-soft) p-6"
              >
                <h2 className="kt-display text-2xl">Fund a new escrow milestone</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Milestone title (e.g. API Integration)"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <input
                    required
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder="Seller or agency name"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <input
                    type="number"
                    min={50}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Amount"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as "USD" | "EUR" | "GBP" | "INR")}
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-extrabold"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="INR">INR (₹)</option>
                  </select>
                </div>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <input
                    value={deliverable}
                    onChange={(e) => setDeliverable(e.target.value)}
                    placeholder="Acceptance criteria / deliverables..."
                    className="flex-1 rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <button type="submit" className="kt-btn inline-flex items-center justify-center gap-2 rounded-full bg-(--ink) px-6 py-3 font-extrabold text-(--paper)">
                    <Send className="h-4 w-4" /> Fund in Stripe Connect
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Status Filter Tabs */}
          <div className="mt-10 flex flex-wrap gap-2">
            {(["all", "funded", "delivered", "released", "disputed"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-full border-2 border-(--ink) px-4 py-2 text-sm font-extrabold capitalize transition-colors ${
                  filter === tab ? "bg-(--ink) text-(--paper)" : "bg-(--paper) hover:bg-(--butter)"
                }`}
              >
                {tab === "all" ? "All escrows" : tab}
              </button>
            ))}
          </div>

          {/* Escrow List */}
          <div className="mt-6 flex flex-col gap-5">
            {visible.map((item) => {
              const badge = STATUS_STYLE[item.status];
              return (
                <div key={item.id} className="kt-sticker rounded-[28px] bg-(--paper) p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-full border-2 border-(--ink) bg-(--paper) px-3 py-0.5 text-xs font-black">
                          {item.id}
                        </span>
                        <span
                          className="rounded-full border-2 border-(--ink) px-3 py-0.5 text-xs font-black"
                          style={{ background: badge.bg }}
                        >
                          {badge.label}
                        </span>
                        <span className="text-xs font-bold opacity-60">Updated {item.updatedAt}</span>
                      </div>
                      <h3 className="mt-2 text-2xl font-black">{item.title}</h3>
                      <p className="text-sm font-bold opacity-75">
                        {item.role} with <span className="underline">{item.counterparty}</span> · {item.deliverable}
                      </p>
                      {item.evidence && (
                        <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl border-2 border-(--ink) bg-(--pink)/30 px-3 py-1.5 text-xs font-extrabold">
                          <FileText className="h-3.5 w-3.5" /> Evidence: {item.evidence}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="kt-display text-4xl leading-none">{formatMoney(item.amount, item.currency)}</p>
                      <p className="mt-1 text-xs font-extrabold uppercase opacity-60">Settlement: {item.currency}</p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-(--ink)/20 pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold opacity-70">
                      <Shield className="h-4 w-4" /> Protected by Stripe Connect &amp; Chargeback Representation
                    </span>

                    <div className="flex flex-wrap gap-2">
                      {item.status === "funded" && (
                        <button
                          type="button"
                          onClick={() => updateStatus(item.id, "delivered", { deliverable: "Deliverables uploaded for buyer review" })}
                          className="kt-btn rounded-full bg-(--lilac) px-4 py-2 text-sm font-extrabold"
                        >
                          Mark Delivered
                        </button>
                      )}
                      {(item.status === "funded" || item.status === "delivered") && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateStatus(item.id, "released", { deliverable: "Mutual acceptance confirmed · Payout released" })}
                            className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--mint) px-4 py-2 text-sm font-extrabold"
                          >
                            <Check className="h-4 w-4" strokeWidth={3} /> Confirm &amp; Release
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDisputeId(disputeId === item.id ? null : item.id);
                              setEvidenceText("");
                            }}
                            className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--pink) px-4 py-2 text-sm font-extrabold"
                          >
                            <AlertTriangle className="h-4 w-4" /> Open Dispute
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Structured Dispute Evidence Drawer */}
                  {disputeId === item.id && (
                    <div className="mt-4 rounded-[20px] border-2 border-(--ink) bg-(--butter)/40 p-4">
                      <p className="text-sm font-black">Structured Dispute Evidence Submission</p>
                      <p className="text-xs font-bold opacity-75">
                        Include deliverable links, milestone timestamps, or scope notes for platform review and chargeback defense.
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          value={evidenceText}
                          onChange={(e) => setEvidenceText(e.target.value)}
                          placeholder="e.g. Delivered final repo commit + client approval screenshot..."
                          className="flex-1 rounded-xl border-2 border-(--ink) bg-(--paper) px-3 py-2 text-sm font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateStatus(item.id, "disputed", {
                              evidence: evidenceText.trim() || "Evidence package submitted for platform review",
                              deliverable: "In structured dispute review",
                            });
                            setDisputeId(null);
                          }}
                          className="kt-btn rounded-full bg-(--ink) px-5 py-2 text-sm font-extrabold text-(--paper)"
                        >
                          Submit Evidence
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </PageShell>
  );
}
