import { useEffect, useState } from "react";
import { AlertTriangle, Check, Lock, MessageSquare, Plane, Plus, ShieldCheck, X } from "lucide-react";
import { AirdropSection, BuyerShell, FlightSkyBanner } from "./BuyerShell";
import {
  addDealMessage,
  formatMoney,
  getBuyerUser,
  getDealMessages,
  getSharedDeals,
  logPlatformEvent,
  saveSharedDeals,
  subscribeSync,
  withBase,
  type DealInteractionMessage,
  type SessionUser,
  type SharedEscrowDeal,
  type SharedEscrowStatus,
} from "../kite/data";

const STATUS_BADGE: Record<SharedEscrowStatus, { label: string; bg: string; light?: boolean }> = {
  funded: { label: "Held in Stripe Connect", bg: "var(--bp-yellow)" },
  delivered: { label: "Awaiting Your Approval", bg: "var(--bp-cobalt)", light: true },
  released: { label: "Released to Seller", bg: "#d9f99d" },
  disputed: { label: "Dispute Review", bg: "var(--bp-orange)", light: true },
  refunded: { label: "Refunded to Buyer", bg: "#e5e7eb" },
};

export default function BuyerDashboardPage() {
  const [deals, setDeals] = useState<SharedEscrowDeal[]>([]);
  const [messages, setMessages] = useState<DealInteractionMessage[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [threadText, setThreadText] = useState("");
  const [filter, setFilter] = useState<"all" | SharedEscrowStatus>("all");
  const [buyerUser, setBuyerUser] = useState<SessionUser | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState("");
  const [replayKey, setReplayKey] = useState(0);

  // New buyer escrow form
  const [title, setTitle] = useState("");
  const [seller, setSeller] = useState("");
  const [amount, setAmount] = useState("1500");
  const [currency, setCurrency] = useState<"USD" | "EUR" | "GBP" | "INR">("USD");
  const [deliverable, setDeliverable] = useState("");

  useEffect(() => {
    setBuyerUser(getBuyerUser());
    setDeals(getSharedDeals());
    setMessages(getDealMessages());
    return subscribeSync((kind) => {
      if (kind === "deals") setDeals(getSharedDeals());
      if (kind === "messages") setMessages(getDealMessages());
    });
  }, []);

  const requireBuyerAuth = (fn: () => void) => {
    if (!buyerUser) {
      setAuthModalOpen(true);
      return;
    }
    fn();
  };

  const updateDeal = (id: string, status: SharedEscrowStatus, extra?: Partial<SharedEscrowDeal>) => {
    requireBuyerAuth(() => {
      const target = deals.find((d) => d.id === id);
      const buyerName = buyerUser!.email.split("@")[0];
      const next = deals.map((d) => (d.id === id ? { ...d, status, updatedAt: "Just now", ...extra } : d));
      setDeals(next);
      saveSharedDeals(next);
      addDealMessage({
        dealId: id,
        senderRole: "buyer",
        senderName: buyerName,
        message:
          status === "released"
            ? "Buyer approved deliverables and released Stripe Connect payout to seller."
            : `Buyer opened dispute: ${extra?.evidence ?? "Requested platform review"}`,
        type: status === "released" ? "approval" : "dispute",
      });
      logPlatformEvent({
        actorRole: "buyer",
        actorName: buyerName,
        action: status === "released" ? "PAYOUT_RELEASED" : "DISPUTE_OPENED",
        targetId: id,
        summary: `${target?.title ?? id} updated to ${status}`,
        amountLabel: target ? formatMoney(target.amount, target.currency) : undefined,
      });
    });
  };

  const createBuyerEscrow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!title.trim() || !seller.trim()) return;
    const buyerName = buyerUser.email.split("@")[0];
    const nextDeal: SharedEscrowDeal = {
      id: `ESC-${Math.floor(4100 + Math.random() * 800)}`,
      title: title.trim(),
      seller: seller.trim(),
      buyer: buyerName,
      amount: Math.max(50, Number(amount) || 500),
      currency,
      status: "funded",
      updatedAt: "Just now",
      deliverable: deliverable.trim() || "Milestone funded by buyer",
    };
    const next = [nextDeal, ...deals];
    setDeals(next);
    saveSharedDeals(next);
    addDealMessage({
      dealId: nextDeal.id,
      senderRole: "buyer",
      senderName: buyerName,
      message: `Funded ${formatMoney(nextDeal.amount, nextDeal.currency)} milestone with ${nextDeal.seller}: "${nextDeal.title}".`,
      type: "payment",
    });
    logPlatformEvent({
      actorRole: "buyer",
      actorName: buyerName,
      action: "ESCROW_FUNDED",
      targetId: nextDeal.id,
      summary: `Funded "${nextDeal.title}" for seller ${nextDeal.seller}`,
      amountLabel: formatMoney(nextDeal.amount, nextDeal.currency),
    });
    setTitle("");
    setSeller("");
    setDeliverable("");
    setShowNew(false);
  };

  const visible = deals.filter((d) => filter === "all" || d.status === filter);
  const activeCount = deals.filter((d) => d.status === "funded" || d.status === "delivered").length;
  const approvalCount = deals.filter((d) => d.status === "delivered").length;
  const releasedCount = deals.filter((d) => d.status === "released").length;

  return (
    <BuyerShell>
      <FlightSkyBanner
        replayKey={replayKey}
        onReplay={() => setReplayKey((k) => k + 1)}
        routeLabel="FLIGHT DASHBOARD · ESCROW CARGO TRACKER · LIVE DISPATCH"
      />

      <section className="mx-auto max-w-[1440px] px-4 pt-8 pb-14 sm:px-8 lg:px-12 lg:pt-12">
        <AirdropSection replayKey={replayKey} delay={0.1} tilt={-0.6}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <span className="bp-badge">
                <Plane className="h-3.5 w-3.5" /> Airborne Escrow Control
              </span>
              <h1 className="bp-display mt-4 text-[clamp(38px,5.6vw,76px)]">
                BUYER
                <br />
                DASHBOARD.
              </h1>
              <p className="mt-3 max-w-xl text-base text-(--bp-sec)">
                Inspect seller deliverables, release Stripe Connect payouts on arrival, or open a structured dispute with evidence.
              </p>
            </div>

            <button type="button" onClick={() => requireBuyerAuth(() => setShowNew((v) => !v))} className="bp-btn">
              <Plus className="h-4 w-4" /> {showNew ? "Close Form" : "Fund New Escrow"}
            </button>
          </div>
        </AirdropSection>

        {!buyerUser && (
          <AirdropSection replayKey={replayKey} delay={0.2} tilt={0.5}>
            <div className="bp-tape mt-6 flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6">
              <p className="text-sm font-medium">
                <span className="font-bold">Explore Mode:</span> Browse client milestones freely. Log in as a Client to fund or release payouts.
              </p>
              <a href={withBase("/client/login")} className="bp-btn no-underline">
                Client Login
              </a>
            </div>
          </AirdropSection>
        )}

        {/* Cobalt & Marker Flight Metrics Panel */}
        <AirdropSection replayKey={replayKey} delay={0.28} tilt={-0.4}>
          <div className="bp-panel-cobalt mt-8 grid gap-6 p-6 sm:grid-cols-3 sm:p-8">
            <div>
              <p className="bp-label text-white/75!">Active In Flight</p>
              <p className="bp-display mt-2 text-5xl text-(--bp-yellow)">{activeCount}</p>
            </div>
            <div>
              <p className="bp-label text-white/75!">Awaiting Your Approval</p>
              <p className="bp-display mt-2 text-5xl text-white">{approvalCount}</p>
            </div>
            <div>
              <p className="bp-label text-white/75!">Landed &amp; Released</p>
              <p className="bp-display mt-2 text-5xl text-white">{releasedCount}</p>
            </div>
          </div>
        </AirdropSection>

        {/* New Buyer Escrow Form */}
        {showNew && (
          <form onSubmit={createBuyerEscrow} className="bp-card mt-8 p-6">
            <h2 className="bp-display text-2xl">Dispatch New Client Milestone</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Project milestone title"
                className="bp-field"
              />
              <input
                required
                value={seller}
                onChange={(e) => setSeller(e.target.value)}
                placeholder="Seller / Agency name"
                className="bp-field"
              />
              <input
                type="number"
                min={50}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount"
                className="bp-field"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as "USD" | "EUR" | "GBP" | "INR")}
                className="bp-field font-semibold"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="INR">INR (₹)</option>
              </select>
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                value={deliverable}
                onChange={(e) => setDeliverable(e.target.value)}
                placeholder="Expected deliverable specification..."
                className="bp-field flex-1"
              />
              <button type="submit" className="bp-btn">
                Hold Funds in Stripe Connect
              </button>
            </div>
          </form>
        )}

        {/* Filter Pills */}
        <div className="mt-8 flex flex-wrap gap-2">
          {(["all", "funded", "delivered", "released", "disputed", "refunded"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full border-2 border-(--bp-ink) px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                filter === tab ? "bg-(--bp-yellow) text-(--bp-ink)" : "bg-(--bp-surface) text-(--bp-ink) hover:bg-(--bp-yellow)/50"
              }`}
            >
              {tab === "all" ? "All Milestones" : tab}
            </button>
          ))}
        </div>

        {/* Airdropped Spec-Sheet Deal List */}
        <div className="mt-6 space-y-5">
          {visible.map((deal, i) => {
            const badge = STATUS_BADGE[deal.status];
            return (
              <AirdropSection key={deal.id} replayKey={replayKey} onScroll delay={0.05 + i * 0.08} tilt={i % 2 === 0 ? -0.5 : 0.5}>
                <div className="bp-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border-2 border-(--bp-ink) bg-(--bp-bg) px-3 py-1 text-xs font-bold">
                          {deal.id}
                        </span>
                        <span
                          className="rounded-full border-2 border-(--bp-ink) px-3 py-1 text-xs font-bold uppercase"
                          style={{ background: badge.bg, color: badge.light ? "#ffffff" : "#121212" }}
                        >
                          {badge.label}
                        </span>
                        <span className="text-xs font-semibold text-(--bp-sec)">Updated {deal.updatedAt}</span>
                      </div>
                      <h3 className="bp-display mt-3 text-2xl">{deal.title}</h3>
                      <p className="mt-1 text-sm text-(--bp-sec)">
                        Seller: <span className="font-bold text-(--bp-ink)">{deal.seller}</span> · {deal.deliverable}
                      </p>
                      {deal.evidence && (
                        <p className="mt-2 inline-block rounded-xl border-2 border-(--bp-ink) bg-(--bp-yellow)/40 px-3 py-1.5 text-xs font-bold">
                          Dispute Evidence: {deal.evidence}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="bp-display text-3xl sm:text-4xl">{formatMoney(deal.amount, deal.currency)}</p>
                      <p className="bp-label mt-1">Currency: {deal.currency}</p>
                    </div>
                  </div>

                  <div className="bp-dashed-t mt-5 flex flex-wrap items-center justify-between gap-3 pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--bp-sec)">
                      <ShieldCheck className="h-4 w-4 text-(--bp-ink)" /> Protected under Stripe Connect Buyer Custody
                    </span>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setThreadId(threadId === deal.id ? null : deal.id);
                          setThreadText("");
                        }}
                        className="bp-btn-outline"
                      >
                        <MessageSquare className="h-4 w-4" />
                        Deal Log ({messages.filter((m) => m.dealId === deal.id).length})
                      </button>
                      {(deal.status === "funded" || deal.status === "delivered") && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateDeal(deal.id, "released", {
                                deliverable: "Buyer accepted deliverables · Payout released",
                              })
                            }
                            className="bp-btn"
                          >
                            <Check className="h-4 w-4" /> Approve &amp; Release Payout
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requireBuyerAuth(() => {
                                setDisputeId(disputeId === deal.id ? null : deal.id);
                                setEvidenceText("");
                              })
                            }
                            className="bp-btn-outline"
                          >
                            <AlertTriangle className="h-4 w-4" /> Open Dispute
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {threadId === deal.id && (
                    <div className="mt-4 rounded-xl border-2 border-(--bp-ink) bg-(--bp-bg) p-4">
                      <p className="text-xs font-bold uppercase tracking-wider">Buyer ↔ Seller Deal Log</p>
                      <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1">
                        {messages.filter((m) => m.dealId === deal.id).map((m) => (
                          <div key={m.id} className="rounded-lg border border-(--bp-ink)/25 bg-(--bp-surface) px-3 py-2 text-xs">
                            <div className="flex items-center justify-between gap-2 font-bold">
                              <span className="uppercase">{m.senderRole} · {m.senderName}</span>
                              <span className="text-(--bp-sec)">{m.timestamp}</span>
                            </div>
                            <p className="mt-1">{m.message}</p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          value={threadText}
                          onChange={(e) => setThreadText(e.target.value)}
                          placeholder="Send scope update or message to seller..."
                          className="bp-field flex-1"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            requireBuyerAuth(() => {
                              if (!threadText.trim()) return;
                              const buyerName = buyerUser!.email.split("@")[0];
                              addDealMessage({
                                dealId: deal.id,
                                senderRole: "buyer",
                                senderName: buyerName,
                                message: threadText.trim(),
                                type: "negotiation",
                              });
                              logPlatformEvent({
                                actorRole: "buyer",
                                actorName: buyerName,
                                action: "DEAL_MESSAGE_SENT",
                                targetId: deal.id,
                                summary: `Buyer sent deal message: "${threadText.trim().slice(0, 60)}"`,
                              });
                              setThreadText("");
                            })
                          }
                          className="bp-btn"
                        >
                          Send Message
                        </button>
                      </div>
                    </div>
                  )}

                  {disputeId === deal.id && (
                    <div className="mt-4 rounded-xl border-2 border-(--bp-ink) bg-(--bp-bg) p-4">
                      <p className="text-xs font-bold uppercase tracking-wider">Submit Buyer Dispute Evidence</p>
                      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                        <input
                          value={evidenceText}
                          onChange={(e) => setEvidenceText(e.target.value)}
                          placeholder="Describe scope mismatch or attach deliverable links..."
                          className="bp-field flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateDeal(deal.id, "disputed", {
                              evidence: evidenceText.trim() || "Buyer dispute evidence logged for platform review",
                              deliverable: "In structured dispute review",
                            });
                            setDisputeId(null);
                          }}
                          className="bp-btn"
                        >
                          Submit Evidence
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </AirdropSection>
            );
          })}
        </div>
      </section>

      {authModalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-(--bp-ink)/70 p-4">
          <div role="dialog" aria-modal="true" className="bp-card relative w-full max-w-md p-6 sm:p-8">
            <button
              type="button"
              aria-label="Close"
              onClick={() => setAuthModalOpen(false)}
              className="absolute top-5 right-5 grid h-9 w-9 place-items-center rounded-full border-2 border-(--bp-ink) bg-(--bp-yellow)"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="bp-badge">
              <Lock className="h-3.5 w-3.5" /> Client Login Required
            </span>
            <h3 className="bp-display mt-4 text-3xl">SIGN IN TO FUND</h3>
            <p className="mt-2 text-sm text-(--bp-sec)">
              You can explore buyer escrows freely. Sign in to your Client account to fund a new milestone or release payouts.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setAuthModalOpen(false)} className="bp-btn-outline">
                Keep Exploring
              </button>
              <a href={withBase("/client/login")} className="bp-btn no-underline">
                Client Login / Sign Up
              </a>
            </div>
          </div>
        </div>
      )}
    </BuyerShell>
  );
}
