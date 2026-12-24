import { useState, useMemo, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, FileText, Lock, MessageSquare, Plus, Send, Shield, X } from "lucide-react";
import { PageShell, withTrpc } from "./PageShell";
import {
  API_ENABLED,
  addDealMessage,
  formatMoney,
  getDealMessages,
  getSessionUser,
  getSharedDeals,
  logPlatformEvent,
  saveSharedDeals,
  subscribeSync,
  withBase,
  type DealInteractionMessage,
  type SessionUser,
  type SharedEscrowDeal,
} from "./data";
import { Magnetic, Reveal, SectionKicker } from "./ui";
import { trpc } from "../../lib/trpc";

type EscrowStatus = "funded" | "delivered" | "released" | "disputed" | "refunded";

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
  refunded: { label: "Refunded to Buyer", bg: "var(--paper)" },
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

function EscrowPage() {
  const [filter, setFilter] = useState<"all" | EscrowStatus>("all");
  const [showNew, setShowNew] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [localEscrows, setLocalEscrows] = useState<EscrowItem[]>([]);
  const [messages, setMessages] = useState<DealInteractionMessage[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [threadText, setThreadText] = useState("");
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState("");

  const syncFromStore = () => {
    const shared = getSharedDeals();
    setMessages(getDealMessages());
    setLocalEscrows(
      shared.map((d: SharedEscrowDeal) => ({
        id: d.id,
        title: d.title,
        counterparty: d.buyer || d.seller,
        role: "Seller" as const,
        amount: d.amount,
        currency: d.currency,
        status: d.status,
        updatedAt: d.updatedAt,
        deliverable: d.deliverable,
        evidence: d.evidence,
      })),
    );
  };

  useEffect(() => {
    setUser(getSessionUser());
    syncFromStore();
    return subscribeSync((kind) => {
      if (kind === "deals" || kind === "messages") syncFromStore();
    });
  }, []);

  // New escrow form state
  const [title, setTitle] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [amount, setAmount] = useState("1500");
  const [currency, setCurrency] = useState<"USD" | "EUR" | "GBP" | "INR">("USD");
  const [deliverable, setDeliverable] = useState("");

  // Check if we're in a browser environment (not static build)
  const isBrowser = typeof window !== "undefined";

  // Fetch deals from backend when API is enabled
  const { data: dealsData, isLoading } = trpc.deals.getMyDeals.useQuery({
    limit: 20,
  }, {
    enabled: isBrowser && API_ENABLED,
  });

  // Map backend deals to UI format (or shared local deals)
  const escrows: EscrowItem[] = useMemo(() => {
    if (isBrowser && API_ENABLED && dealsData?.deals) {
      return dealsData.deals.map((deal: any) => {
        const isBuyer = deal.buyerId === deal.user?.id;
        return {
          id: deal.id,
          title: deal.title,
          counterparty: isBuyer ? deal.seller?.displayName : deal.buyer?.displayName,
          role: (isBuyer ? "Buyer" : "Seller") as "Buyer" | "Seller",
          amount: deal.amountCents / 100,
          currency: deal.currency as "USD" | "EUR" | "GBP" | "INR",
          status: mapDealStateToStatus(deal.state),
          updatedAt: new Date(deal.updatedAt).toLocaleDateString(),
          deliverable: deal.deliverables?.[0]?.name || "Milestone",
          evidence: deal.dispute?.evidence,
        };
      });
    }
    return localEscrows.length > 0 ? localEscrows : MOCK_ESCROWS;
  }, [dealsData, isBrowser, localEscrows]);

  const visible = escrows.filter((e) => filter === "all" || e.status === filter);

  const requireAuth = (fn: () => void) => {
    if (!user) {
      setAuthGateOpen(true);
      return;
    }
    fn();
  };

  const updateStatus = (id: string, status: EscrowStatus, extra?: Partial<EscrowItem>) => {
    if (!user) {
      setAuthGateOpen(true);
      return;
    }
    setLocalEscrows((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status, updatedAt: "Just now", ...extra } : item)),
    );
    const shared = getSharedDeals();
    const sellerName = user.email.split("@")[0];
    const target = shared.find((d) => d.id === id);
    saveSharedDeals(
      shared.map((d) =>
        d.id === id
          ? {
              ...d,
              status,
              updatedAt: "Just now",
              deliverable: extra?.deliverable ?? d.deliverable,
              evidence: extra?.evidence ?? d.evidence,
            }
          : d,
      ),
    );
    addDealMessage({
      dealId: id,
      senderRole: "seller",
      senderName: sellerName,
      message:
        status === "delivered"
          ? `Submitted deliverables: ${extra?.deliverable ?? "Ready for buyer inspection"}`
          : status === "disputed"
            ? `Seller submitted dispute evidence: ${extra?.evidence ?? "See attached evidence"}`
            : `Updated milestone status to ${status}: ${extra?.deliverable ?? ""}`,
      type: status === "delivered" ? "delivery" : status === "disputed" ? "dispute" : "approval",
    });
    logPlatformEvent({
      actorRole: "seller",
      actorName: sellerName,
      action: status === "delivered" ? "DELIVERABLE_SUBMITTED" : status === "disputed" ? "DISPUTE_OPENED" : "PAYOUT_RELEASED",
      targetId: id,
      summary: `${target?.title ?? id} marked ${status}`,
      amountLabel: target ? formatMoney(target.amount, target.currency) : undefined,
    });
  };

  const createEscrow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthGateOpen(true);
      return;
    }
    if (!title.trim() || !counterparty.trim()) return;
    const id = `ESC-${Math.floor(4022 + Math.random() * 900)}`;
    const amt = Math.max(50, Number(amount) || 500);
    const deliv = deliverable.trim() || "Milestone funded via Stripe Connect";
    const next: EscrowItem = {
      id,
      title: title.trim(),
      counterparty: counterparty.trim(),
      role: "Seller",
      amount: amt,
      currency,
      status: "funded",
      updatedAt: "Just now",
      deliverable: deliv,
    };
    setLocalEscrows((prev) => [next, ...prev]);
    const sellerName = user.email.split("@")[0];
    saveSharedDeals([
      {
        id,
        title: title.trim(),
        seller: sellerName,
        buyer: counterparty.trim(),
        amount: amt,
        currency,
        status: "funded",
        updatedAt: "Just now",
        deliverable: deliv,
      },
      ...getSharedDeals(),
    ]);
    addDealMessage({
      dealId: id,
      senderRole: "seller",
      senderName: sellerName,
      message: `Initiated escrow offer with ${counterparty.trim()} for "${title.trim()}" (${formatMoney(amt, currency)}).`,
      type: "negotiation",
    });
    logPlatformEvent({
      actorRole: "seller",
      actorName: sellerName,
      action: "ESCROW_CREATED",
      targetId: id,
      summary: `Created escrow "${title.trim()}" with ${counterparty.trim()}`,
      amountLabel: formatMoney(amt, currency),
    });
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
            <div className="flex flex-wrap items-center gap-3">
              <SectionKicker>Seller / Escrow Workspace</SectionKicker>
              <a
                href={withBase("/client/dashboard")}
                className="kt-sticker-sm rounded-full bg-(--lilac-soft) px-4 py-1.5 text-xs font-black hover:bg-(--butter)"
              >
                Switch to Client / Buyer Dashboard →
              </a>
            </div>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
              <div>
                <h1 className="kt-display text-[clamp(2.8rem,6.5vw,5rem)] leading-[0.9]">
                  Seller Escrows.
                </h1>
                <p className="mt-3 max-w-xl text-lg font-medium opacity-80">
                  Manage incoming buyer orders, submit deliverables for client acceptance, send milestone offers, or respond to disputes in real time.
                </p>
              </div>

              <Magnetic>
                <button
                  type="button"
                  onClick={() => requireAuth(() => setShowNew((s) => !s))}
                  className="kt-btn inline-flex items-center gap-2 rounded-full bg-(--tang) px-6 py-3.5 text-base font-extrabold"
                >
                  <Plus className="h-5 w-5" strokeWidth={2.75} />
                  {showNew ? "Close form" : "New Escrow"}
                </button>
              </Magnetic>
            </div>

            {!user && (
              <div className="kt-sticker-sm mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-(--butter) px-5 py-3 text-sm font-bold">
                <span>You’re in explore mode. Log in to start a new escrow or manage milestones.</span>
                <a href={withBase("/login")} className="rounded-full border-2 border-(--ink) bg-(--paper) px-4 py-1.5 text-xs font-black">
                  Log in to start
                </a>
              </div>
            )}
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
                <h2 className="kt-display text-2xl">Create seller milestone offer</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Service / milestone title"
                    className="rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                  />
                  <input
                    required
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder="Client or buyer name"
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
                    <Send className="h-4 w-4" /> Send Escrow Offer
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Status Filter Tabs */}
          <div className="mt-10 flex flex-wrap gap-2">
            {(["all", "funded", "delivered", "released", "disputed", "refunded"] as const).map((tab) => (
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
                      <button
                        type="button"
                        onClick={() => {
                          setThreadId(threadId === item.id ? null : item.id);
                          setThreadText("");
                        }}
                        className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--paper) px-4 py-2 text-sm font-extrabold"
                      >
                        <MessageSquare className="h-4 w-4" />
                        Deal Thread ({messages.filter((m) => m.dealId === item.id).length})
                      </button>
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
                            onClick={() =>
                              requireAuth(() => {
                                setDisputeId(disputeId === item.id ? null : item.id);
                                setEvidenceText("");
                              })
                            }
                            className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--pink) px-4 py-2 text-sm font-extrabold"
                          >
                            <AlertTriangle className="h-4 w-4" /> Open Dispute
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Deal Thread Drawer */}
                  {threadId === item.id && (
                    <div className="mt-4 rounded-[20px] border-2 border-(--ink) bg-(--lilac-soft)/60 p-4">
                      <p className="text-xs font-black uppercase tracking-wider opacity-70">Buyer ↔ Seller Deal Log</p>
                      <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1">
                        {messages.filter((m) => m.dealId === item.id).map((m) => (
                          <div key={m.id} className="rounded-xl border-2 border-(--ink)/20 bg-(--paper) px-3 py-2 text-xs font-bold">
                            <div className="flex items-center justify-between gap-2">
                              <span className="uppercase">{m.senderRole} · {m.senderName}</span>
                              <span className="opacity-60">{m.timestamp}</span>
                            </div>
                            <p className="mt-1 font-semibold opacity-90">{m.message}</p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          value={threadText}
                          onChange={(e) => setThreadText(e.target.value)}
                          placeholder="Send deliverable note or message to buyer..."
                          className="flex-1 rounded-xl border-2 border-(--ink) bg-(--paper) px-3 py-2 text-sm font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            requireAuth(() => {
                              if (!threadText.trim()) return;
                              const sellerName = user!.email.split("@")[0];
                              addDealMessage({
                                dealId: item.id,
                                senderRole: "seller",
                                senderName: sellerName,
                                message: threadText.trim(),
                                type: "negotiation",
                              });
                              logPlatformEvent({
                                actorRole: "seller",
                                actorName: sellerName,
                                action: "DEAL_MESSAGE_SENT",
                                targetId: item.id,
                                summary: `Seller sent deal note: "${threadText.trim().slice(0, 60)}"`,
                              });
                              setThreadText("");
                            })
                          }
                          className="kt-btn rounded-full bg-(--ink) px-5 py-2 text-sm font-extrabold text-(--paper)"
                        >
                          Send Note
                        </button>
                      </div>
                    </div>
                  )}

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

      <AnimatePresence>
        {authGateOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-(--ink)/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.92, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 16 }}
              className="kt-sticker relative w-full max-w-md rounded-[30px] bg-(--paper) p-6 sm:p-8"
            >
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setAuthGateOpen(false)}
                className="absolute top-5 right-5 grid h-9 w-9 place-items-center rounded-full border-2 border-(--ink) bg-(--butter)"
              >
                <X className="h-4 w-4" strokeWidth={2.75} />
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-(--ink) bg-(--lilac) px-3 py-1 text-xs font-black uppercase">
                <Lock className="h-3.5 w-3.5" /> Sign in required
              </span>
              <h3 className="kt-display mt-4 text-3xl leading-tight">Log in to start an escrow.</h3>
              <p className="mt-2 text-sm font-bold opacity-80">
                You can freely explore sample escrows without an account. To create a new milestone or release funds via Stripe Connect, please sign in first.
              </p>
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAuthGateOpen(false)}
                  className="kt-btn rounded-full bg-(--paper) px-5 py-2.5 text-sm font-extrabold"
                >
                  Keep exploring
                </button>
                <a
                  href={withBase("/login")}
                  className="kt-btn rounded-full bg-(--tang) px-6 py-2.5 text-sm font-extrabold"
                >
                  Log in / Sign up
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageShell>
  );
}

export default withTrpc(EscrowPage);
