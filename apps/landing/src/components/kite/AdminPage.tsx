import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Gavel,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Users,
} from "lucide-react";
import { PageShell } from "./PageShell";
import {
  CURRENCIES,
  addDealMessage,
  clearAdminUser,
  deriveLedgerTransactions,
  formatMoney,
  getAdminUser,
  getAuditEvents,
  getDealMessages,
  getPlatformUsers,
  getSharedDeals,
  getSharedListings,
  logPlatformEvent,
  resetPlatformDatabase,
  savePlatformUsers,
  saveSharedDeals,
  saveSharedListings,
  sendGmailOtp,
  setAdminUser,
  subscribeSync,
  toUsdEquivalent,
  verifyGmailOtp,
  withBase,
  type AdminUser,
  type DealInteractionMessage,
  type PlatformAuditEvent,
  type PlatformUserRecord,
  type ServiceListing,
  type SharedEscrowDeal,
  type SharedEscrowStatus,
} from "./data";
import { SectionKicker } from "./ui";

type AdminTab = "overview" | "transactions" | "deals" | "database" | "users";
type DbTableName = "users" | "deals" | "transactions_ledger" | "listings" | "deal_messages" | "audit_events";

const ADMIN_ALLOWED_EMAIL = "mondals8481@gmail.com";
const ADMIN_PASSKEY = "IRL@TBH875";

const STATUS_BADGE: Record<SharedEscrowStatus, { label: string; bg: string }> = {
  funded: { label: "Held in Stripe Connect", bg: "var(--butter)" },
  delivered: { label: "Delivery Submitted", bg: "var(--lilac)" },
  released: { label: "Released to Seller", bg: "var(--mint)" },
  disputed: { label: "In Dispute Review", bg: "var(--pink)" },
  refunded: { label: "Refunded to Buyer", bg: "var(--paper)" },
};

const ROLE_PILL: Record<string, string> = {
  buyer: "var(--butter)",
  seller: "var(--lilac)",
  admin: "var(--mint)",
  system: "var(--paper)",
};

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminPage() {
  const [adminUser, setAdminState] = useState<AdminUser | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginCode, setLoginCode] = useState("");
  const [showPasskey, setShowPasskey] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>("overview");
  const [deals, setDeals] = useState<SharedEscrowDeal[]>([]);
  const [listings, setListings] = useState<ServiceListing[]>([]);
  const [users, setUsers] = useState<PlatformUserRecord[]>([]);
  const [messages, setMessages] = useState<DealInteractionMessage[]>([]);
  const [events, setEvents] = useState<PlatformAuditEvent[]>([]);

  // Transactions filter state
  const [txSearch, setTxSearch] = useState("");
  const [txStatus, setTxStatus] = useState<"all" | SharedEscrowStatus>("all");
  const [txCurrency, setTxCurrency] = useState<"ALL" | "USD" | "EUR" | "GBP" | "INR">("ALL");

  // Deal Room state
  const [selectedDealId, setSelectedDealId] = useState<string>("");
  const [dealSearch, setDealSearch] = useState("");
  const [mediationText, setMediationText] = useState("");

  // Database Explorer state
  const [dbTable, setDbTable] = useState<DbTableName>("deals");
  const [dbSearch, setDbSearch] = useState("");
  const [dbRawJson, setDbRawJson] = useState(false);

  // Users & Catalog state
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "buyer" | "seller">("all");
  const [apiHealth, setApiHealth] = useState<string>("Not checked");

  const syncAll = () => {
    setDeals(getSharedDeals());
    setListings(getSharedListings());
    setUsers(getPlatformUsers());
    setMessages(getDealMessages());
    setEvents(getAuditEvents());
  };

  useEffect(() => {
    setAdminState(getAdminUser());
    syncAll();
    return subscribeSync(() => syncAll());
  }, []);

  useEffect(() => {
    if (!selectedDealId && deals.length > 0) {
      setSelectedDealId(deals[0].id);
    }
  }, [deals, selectedDealId]);

  const ledger = useMemo(() => deriveLedgerTransactions(deals), [deals]);

  const metrics = useMemo(() => {
    const grossUsd = ledger.reduce((acc, r) => acc + r.usdEquivalent, 0);
    const activeHeldUsd = ledger
      .filter((r) => r.status === "funded" || r.status === "delivered" || r.status === "disputed")
      .reduce((acc, r) => acc + r.usdEquivalent, 0);
    const feeUsd = ledger
      .filter((r) => r.status !== "refunded")
      .reduce((acc, r) => acc + r.usdEquivalent * 0.025, 0);
    const disputeCount = deals.filter((d) => d.status === "disputed").length;
    const buyersCount = users.filter((u) => u.role === "buyer").length;
    const sellersCount = users.filter((u) => u.role === "seller").length;
    return { grossUsd, activeHeldUsd, feeUsd, disputeCount, buyersCount, sellersCount };
  }, [ledger, deals, users]);

  const currencyTotals = useMemo(() => {
    return CURRENCIES.map((cur) => {
      const rows = deals.filter((d) => d.currency === cur.code);
      const total = rows.reduce((sum, d) => sum + d.amount, 0);
      const held = rows
        .filter((d) => d.status === "funded" || d.status === "delivered" || d.status === "disputed")
        .reduce((sum, d) => sum + d.amount, 0);
      return { ...cur, count: rows.length, total, held };
    });
  }, [deals]);

  const filteredLedger = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return ledger.filter((row) => {
      const stOk = txStatus === "all" || row.status === txStatus;
      const curOk = txCurrency === "ALL" || row.currency === txCurrency;
      const qOk =
        !q ||
        row.txId.toLowerCase().includes(q) ||
        row.dealId.toLowerCase().includes(q) ||
        row.buyer.toLowerCase().includes(q) ||
        row.seller.toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q) ||
        row.stripeIntentId.toLowerCase().includes(q);
      return stOk && curOk && qOk;
    });
  }, [ledger, txSearch, txStatus, txCurrency]);

  const filteredDeals = useMemo(() => {
    const q = dealSearch.trim().toLowerCase();
    return deals.filter(
      (d) =>
        !q ||
        d.id.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.buyer.toLowerCase().includes(q) ||
        d.seller.toLowerCase().includes(q),
    );
  }, [deals, dealSearch]);

  const activeDeal = deals.find((d) => d.id === selectedDealId) ?? deals[0] ?? null;
  const activeDealMessages = useMemo(
    () => (activeDeal ? messages.filter((m) => m.dealId === activeDeal.id) : []),
    [messages, activeDeal],
  );

  const dbTables: Record<DbTableName, { model: string; rows: Record<string, any>[] }> = useMemo(
    () => ({
      users: { model: "prisma.User", rows: users },
      deals: { model: "prisma.Deal", rows: deals },
      transactions_ledger: { model: "prisma.Payment + LedgerEntry", rows: ledger },
      listings: { model: "prisma.Listing", rows: listings },
      deal_messages: { model: "prisma.DealTimelineEvent", rows: messages },
      audit_events: { model: "prisma.AuditLog", rows: events },
    }),
    [users, deals, ledger, listings, messages, events],
  );

  const activeDbData = useMemo(() => {
    const q = dbSearch.trim().toLowerCase();
    const rows = dbTables[dbTable].rows;
    if (!q) return rows;
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [dbTables, dbTable, dbSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const roleOk = userRoleFilter === "all" || u.role === userRoleFilter;
      const qOk =
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.stripeAccountId.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q);
      return roleOk && qOk;
    });
  }, [users, userSearch, userRoleFilter]);

  const handleAdminStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanEmail = loginEmail.trim().toLowerCase();
    if (cleanEmail !== ADMIN_ALLOWED_EMAIL || loginCode !== ADMIN_PASSKEY) {
      setLoginError("Access denied. Invalid authorized admin email or passkey.");
      return;
    }
    setAuthLoading(true);
    try {
      await sendGmailOtp(cleanEmail, "admin");
      setOtpInput("");
      setOtpStep(true);
    } catch (err: any) {
      setLoginError(err?.message || "Failed to send 2FA verification OTP to admin Gmail.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanedOtp = otpInput.replace(/\D/g, "");
    if (cleanEmail !== ADMIN_ALLOWED_EMAIL || loginCode !== ADMIN_PASSKEY) {
      setOtpStep(false);
      setLoginError("Admin session expired. Please re-enter credentials.");
      return;
    }
    if (cleanedOtp.length !== 6) {
      setLoginError("Please enter the 6-digit 2FA verification code sent to your Gmail.");
      return;
    }
    setAuthLoading(true);
    try {
      await verifyGmailOtp(cleanEmail, cleanedOtp);
      const admin: AdminUser = {
        email: cleanEmail,
        name: "Platform Admin Ops",
        role: "admin",
        signedInAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setAdminUser(admin);
      setAdminState(admin);
      setOtpStep(false);
      setLoginCode("");
      setOtpInput("");
      logPlatformEvent({
        actorRole: "admin",
        actorName: admin.name,
        action: "ADMIN_2FA_VERIFIED",
        targetId: admin.email,
        summary: "Administrator verified passkey + Gmail 2FA and entered Console",
      });
    } catch (err: any) {
      setLoginError(err?.message || "Invalid or expired 2FA code. Check your Gmail and try again.");
    } finally {
      setAuthLoading(false);
    }
  };

  const adminResolveDeal = (deal: SharedEscrowDeal, nextStatus: SharedEscrowStatus, reason: string) => {
    const nextDeals = deals.map((d) =>
      d.id === deal.id
        ? {
            ...d,
            status: nextStatus,
            updatedAt: "Just now",
            deliverable: reason,
          }
        : d,
    );
    setDeals(nextDeals);
    saveSharedDeals(nextDeals);
    addDealMessage({
      dealId: deal.id,
      senderRole: "admin",
      senderName: adminUser?.name ?? "Platform Admin Ops",
      message: reason,
      type: "mediation",
    });
    logPlatformEvent({
      actorRole: "admin",
      actorName: adminUser?.name ?? "Platform Admin Ops",
      action:
        nextStatus === "released"
          ? "ADMIN_RELEASED_PAYOUT"
          : nextStatus === "refunded"
            ? "ADMIN_REFUNDED_BUYER"
            : "ADMIN_FLAGGED_DISPUTE",
      targetId: deal.id,
      summary: `${deal.id} (${deal.buyer} ↔ ${deal.seller}): ${reason}`,
      amountLabel: formatMoney(deal.amount, deal.currency),
    });
  };

  const handleSendMediation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeal || !mediationText.trim()) return;
    const text = mediationText.trim();
    addDealMessage({
      dealId: activeDeal.id,
      senderRole: "admin",
      senderName: adminUser?.name ?? "Platform Admin Ops",
      message: text,
      type: "mediation",
    });
    logPlatformEvent({
      actorRole: "admin",
      actorName: adminUser?.name ?? "Platform Admin Ops",
      action: "ADMIN_MEDIATION_NOTE",
      targetId: activeDeal.id,
      summary: `Posted mediation note on ${activeDeal.id}: "${text.slice(0, 64)}"`,
    });
    setMediationText("");
  };

  const handleUpdateUserTier = (userId: string, tier: PlatformUserRecord["tier"]) => {
    const next = users.map((u) =>
      u.id === userId ? { ...u, tier, kycStatus: tier === "Basic" ? u.kycStatus : ("Verified" as const) } : u,
    );
    setUsers(next);
    savePlatformUsers(next);
    const target = users.find((u) => u.id === userId);
    logPlatformEvent({
      actorRole: "admin",
      actorName: adminUser?.name ?? "Platform Admin Ops",
      action: "ADMIN_USER_TIER_SET",
      targetId: target?.email ?? userId,
      summary: `Set ${target?.displayName ?? userId} tier to ${tier}`,
    });
  };

  const handleUpdateKycStatus = (userId: string, kycStatus: PlatformUserRecord["kycStatus"]) => {
    const next = users.map((u) => (u.id === userId ? { ...u, kycStatus } : u));
    setUsers(next);
    savePlatformUsers(next);
    const target = users.find((u) => u.id === userId);
    logPlatformEvent({
      actorRole: "admin",
      actorName: adminUser?.name ?? "Platform Admin Ops",
      action: "ADMIN_KYC_STATUS_SET",
      targetId: target?.email ?? userId,
      summary: `Updated ${target?.displayName ?? userId} KYC status to ${kycStatus}`,
    });
  };

  const handleRemoveListing = (listing: ServiceListing) => {
    const next = listings.filter((l) => l.id !== listing.id);
    setListings(next);
    saveSharedListings(next);
    logPlatformEvent({
      actorRole: "admin",
      actorName: adminUser?.name ?? "Platform Admin Ops",
      action: "ADMIN_REMOVED_LISTING",
      targetId: listing.id,
      summary: `Moderated/removed marketplace listing "${listing.title}" by ${listing.seller}`,
    });
  };

  const handleExportCsv = () => {
    const header = "TXN_ID,ESCROW_ID,STRIPE_INTENT,BUYER,SELLER,GROSS,FEE_2_5_PCT,NET_SELLER,CURRENCY,STATUS,UPDATED";
    const rows = filteredLedger.map((r) =>
      [
        r.txId,
        r.dealId,
        r.stripeIntentId,
        `"${r.buyer.replace(/"/g, '""')}"`,
        `"${r.seller.replace(/"/g, '""')}"`,
        r.grossAmount,
        r.feeAmount,
        r.netSellerAmount,
        r.currency,
        r.status,
        `"${r.updatedAt}"`,
      ].join(","),
    );
    downloadFile("escrow-pigeon-ledger.csv", [header, ...rows].join("\n"), "text/csv;charset=utf-8");
  };

  const handleExportDbJson = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      tables: {
        users,
        deals,
        transactions_ledger: ledger,
        listings,
        deal_messages: messages,
        audit_events: events,
      },
    };
    downloadFile("escrow-pigeon-db-snapshot.json", JSON.stringify(snapshot, null, 2), "application/json");
  };

  const handleCheckApiHealth = async () => {
    setApiHealth("Checking...");
    try {
      const res = await fetch("/api/health");
      if (!res.ok) {
        setApiHealth(`HTTP ${res.status}`);
        return;
      }
      const data = await res.json();
      setApiHealth(data.gmailConfigured ? "Online · Gmail SMTP Ready" : "Online · SMTP Unconfigured");
    } catch {
      setApiHealth("Static Mode (Local API offline)");
    }
  };

  if (!adminUser) {
    return (
      <PageShell>
        <section className="bg-(--lilac-soft) px-5 pt-32 pb-24 sm:px-8 lg:px-12">
          <div className="mx-auto grid max-w-5xl items-start gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <SectionKicker>Platform Administration · Ops &amp; Database</SectionKicker>
              <h1 className="kt-display mt-5 text-[clamp(2.8rem,6vw,4.8rem)] leading-[0.9]">
                Admin Control
                <br />
                Center.
              </h1>
              <p className="mt-4 max-w-md text-lg font-medium opacity-80">
                Inspect every database table, Stripe Connect transaction ledger, real-time buyer ↔ seller deal negotiation thread, and dispute evidence in one console.
              </p>

              <div className="mt-7 flex flex-wrap gap-2.5 text-sm font-extrabold">
                <span className="kt-sticker-sm inline-flex items-center gap-2 rounded-full bg-(--mint) px-4 py-2">
                  <Database className="h-4 w-4" /> 6 Live DB Tables
                </span>
                <span className="kt-sticker-sm inline-flex items-center gap-2 rounded-full bg-(--butter) px-4 py-2">
                  <MessageSquare className="h-4 w-4" /> Buyer ↔ Seller Logs
                </span>
                <span className="kt-sticker-sm inline-flex items-center gap-2 rounded-full bg-(--paper) px-4 py-2">
                  <Gavel className="h-4 w-4" /> Dispute Arbitration
                </span>
              </div>
            </div>

            <div className="kt-sticker rounded-[30px] bg-(--paper) p-6 sm:p-8">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-(--ink) bg-(--tang)">
                    <Lock className="h-5 w-5" strokeWidth={2.5} />
                  </span>
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider opacity-60">
                      Restricted Admin · Step {otpStep ? "2 of 2 (Gmail 2FA)" : "1 of 2 (Passkey)"}
                    </p>
                    <h2 className="kt-display text-2xl leading-none">
                      {otpStep ? "Two-Step Verification" : "Restricted Access"}
                    </h2>
                  </div>
                </div>
              </div>

              {otpStep ? (
                <form onSubmit={handleAdminStep2} className="mt-6 space-y-4">
                  <div className="rounded-2xl border-2 border-(--ink) bg-(--butter) p-4">
                    <div className="flex items-center gap-2 text-sm font-black">
                      <Mail className="h-4 w-4" /> Secret 2FA Code Sent
                    </div>
                    <p className="mt-1 text-xs font-bold opacity-80">
                      A 6-digit security code was sent to your authorized Gmail address. Enter it below to unlock the Admin Database Console.
                    </p>
                  </div>

                  <div>
                    <label className="text-xs font-black uppercase tracking-wider">6-Digit Gmail 2FA Code</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoFocus
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      className="mt-1.5 w-full rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.45em]"
                    />
                  </div>

                  {loginError && (
                    <p className="rounded-xl border-2 border-(--ink) bg-(--pink) px-3.5 py-2 text-xs font-black">{loginError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="kt-btn flex w-full items-center justify-center gap-2 rounded-full bg-(--tang) px-6 py-3.5 text-base font-extrabold disabled:opacity-60"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {authLoading ? "Verifying 2FA..." : "Verify 2FA & Unlock Admin"}
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs font-extrabold">
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={async () => {
                        setLoginError(null);
                        setAuthLoading(true);
                        try {
                          await sendGmailOtp(loginEmail.trim().toLowerCase(), "admin");
                        } catch (err: any) {
                          setLoginError(err?.message || "Wait a moment before resending OTP.");
                        } finally {
                          setAuthLoading(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 underline hover:opacity-75"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Resend 2FA OTP
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStep(false);
                        setOtpInput("");
                        setLoginError(null);
                      }}
                      className="underline hover:opacity-75"
                    >
                      Back to Passkey
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleAdminStep1} className="mt-6 space-y-4">
                  <div>
                    <label className="text-xs font-black uppercase tracking-wider">Authorized Admin Email</label>
                    <input
                      type="email"
                      required
                      autoComplete="off"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="Enter authorized admin email"
                      className="mt-1.5 w-full rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-3 font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-black uppercase tracking-wider">Admin Passkey</label>
                    <div className="relative mt-1.5">
                      <input
                        type={showPasskey ? "text" : "password"}
                        required
                        autoComplete="off"
                        value={loginCode}
                        onChange={(e) => setLoginCode(e.target.value)}
                        placeholder="Enter secret admin passkey"
                        className="w-full rounded-2xl border-2 border-(--ink) bg-(--paper) py-3 pr-11 pl-4 font-bold"
                      />
                      <button
                        type="button"
                        aria-label={showPasskey ? "Hide passkey" : "Show passkey"}
                        onClick={() => setShowPasskey((v) => !v)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 opacity-65 hover:opacity-100"
                      >
                        {showPasskey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {loginError && (
                    <p className="rounded-xl border-2 border-(--ink) bg-(--pink) px-3.5 py-2 text-xs font-black">{loginError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="kt-btn flex w-full items-center justify-center gap-2 rounded-full bg-(--tang) px-6 py-3.5 text-base font-extrabold disabled:opacity-60"
                  >
                    <KeyRound className="h-4 w-4" />
                    {authLoading ? "Sending 2FA Code..." : "Continue to 2-Step Verification"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <section className="bg-(--paper) px-5 pt-28 pb-24 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-7xl">
          {/* Header & Controls */}
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <SectionKicker>Platform Admin · Real-Time Sync Active</SectionKicker>
                <span className="kt-sticker-sm inline-flex items-center gap-1.5 rounded-full bg-(--mint) px-3 py-1 text-xs font-black">
                  <Activity className="h-3.5 w-3.5" /> {adminUser.email}
                </span>
              </div>
              <h1 className="kt-display mt-4 text-[clamp(2.5rem,5.5vw,4.4rem)] leading-[0.92]">
                Admin Database &amp; Deal Ops.
              </h1>
              <p className="mt-2 max-w-2xl text-base font-semibold opacity-75">
                Live visibility into every Buyer ↔ Seller milestone negotiation, Stripe Connect ledger settlement, dispute arbitration, and database table.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCheckApiHealth}
                className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--lilac-soft) px-4 py-2.5 text-xs font-black"
              >
                <RefreshCw className="h-3.5 w-3.5" /> API: {apiHealth}
              </button>
              <button
                type="button"
                onClick={handleExportDbJson}
                className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--butter) px-4 py-2.5 text-xs font-black"
              >
                <Download className="h-3.5 w-3.5" /> Export DB JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAdminUser();
                  setAdminState(null);
                }}
                className="kt-btn rounded-full bg-(--paper) px-4 py-2.5 text-xs font-black"
              >
                Sign out Admin
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="kt-sticker-sm rounded-[24px] bg-(--butter) p-5">
              <p className="text-xs font-black uppercase tracking-wider opacity-70">Gross Escrow Volume (USD Eq.)</p>
              <p className="kt-display mt-1 text-4xl leading-none">{formatMoney(metrics.grossUsd, "USD", 0)}</p>
              <p className="mt-2 text-xs font-bold opacity-75">{deals.length} total tracked escrows</p>
            </div>
            <div className="kt-sticker-sm rounded-[24px] bg-(--lilac-soft) p-5">
              <p className="text-xs font-black uppercase tracking-wider opacity-70">Held in Stripe Connect</p>
              <p className="kt-display mt-1 text-4xl leading-none">{formatMoney(metrics.activeHeldUsd, "USD", 0)}</p>
              <p className="mt-2 text-xs font-bold opacity-75">Platform 2.5% fee pool: {formatMoney(metrics.feeUsd, "USD", 2)}</p>
            </div>
            <div className="kt-sticker-sm rounded-[24px] bg-(--pink) p-5">
              <p className="text-xs font-black uppercase tracking-wider opacity-70">Disputes Requiring Review</p>
              <p className="kt-display mt-1 text-4xl leading-none">{metrics.disputeCount}</p>
              <p className="mt-2 text-xs font-bold opacity-85">Arbitration &amp; chargeback desk</p>
            </div>
            <div className="kt-sticker-sm rounded-[24px] bg-(--mint) p-5">
              <p className="text-xs font-black uppercase tracking-wider opacity-70">Accounts &amp; Telemetry</p>
              <p className="kt-display mt-1 text-4xl leading-none">{users.length}</p>
              <p className="mt-2 text-xs font-bold opacity-80">
                {metrics.buyersCount} Buyers · {metrics.sellersCount} Sellers · {events.length} Events
              </p>
            </div>
          </div>

          {/* Sub-Navigation Tabs */}
          <div className="mt-8 flex flex-wrap gap-2.5">
            {(
              [
                { id: "overview", label: "Live Overview", Icon: Activity },
                { id: "transactions", label: `Transactions (${ledger.length})`, Icon: FileSpreadsheet },
                { id: "deals", label: `Buyer ↔ Seller Deals (${deals.length})`, Icon: MessageSquare },
                { id: "database", label: "Database Explorer (6 Tables)", Icon: Database },
                { id: "users", label: `Users & Catalog (${users.length}/${listings.length})`, Icon: Users },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`kt-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-extrabold ${
                    active ? "bg-(--ink) text-(--paper)" : "bg-(--paper) hover:bg-(--butter)"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: OVERVIEW */}
          {tab === "overview" && (
            <div className="mt-8 space-y-8">
              {/* Currency Treasury Grid */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {currencyTotals.map((c) => (
                  <div key={c.code} className="kt-sticker-sm rounded-[24px] p-5" style={{ background: c.color }}>
                    <div className="flex items-center justify-between">
                      <span className="rounded-full border-2 border-(--ink) bg-(--paper) px-2.5 py-0.5 text-xs font-black">
                        {c.code}
                      </span>
                      <span className="text-xs font-black opacity-75">{c.count} deals</span>
                    </div>
                    <p className="kt-display mt-3 text-3xl leading-none">{formatMoney(c.total, c.code, c.decimals)}</p>
                    <p className="mt-1.5 text-xs font-bold opacity-80">
                      Active in custody: {formatMoney(c.held, c.code, c.decimals)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
                {/* Live Audit Stream */}
                <div className="kt-sticker rounded-[28px] bg-(--paper) p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="kt-display text-2xl">Live Buyer ↔ Seller &amp; Platform Activity</h2>
                      <p className="text-xs font-bold opacity-70">Updates instantly whenever Buyer, Seller, or Admin acts across tabs</p>
                    </div>
                    <span className="rounded-full border-2 border-(--ink) bg-(--mint) px-3 py-1 text-xs font-black">
                      {events.length} events
                    </span>
                  </div>

                  <div className="mt-5 max-h-[420px] space-y-3 overflow-y-auto pr-1">
                    {events.map((ev) => (
                      <div key={ev.id} className="rounded-2xl border-2 border-(--ink) bg-(--paper) p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="rounded-full border-2 border-(--ink) px-2.5 py-0.5 text-[11px] font-black uppercase"
                              style={{ background: ROLE_PILL[ev.actorRole] ?? "var(--paper)" }}
                            >
                              {ev.actorRole} · {ev.actorName}
                            </span>
                            <code className="rounded bg-(--lilac-soft) px-2 py-0.5 text-[11px] font-black">{ev.action}</code>
                            <span className="text-xs font-black opacity-75">#{ev.targetId}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {ev.amountLabel && (
                              <span className="rounded-full border-2 border-(--ink) bg-(--mint) px-2.5 py-0.5 text-xs font-black">
                                {ev.amountLabel}
                              </span>
                            )}
                            <span className="text-xs font-bold opacity-60">{ev.timestamp}</span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-sm font-bold opacity-85">{ev.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Disputes & Quick Arbitration */}
                <div className="kt-sticker rounded-[28px] bg-(--lilac-soft) p-6">
                  <h2 className="kt-display text-2xl">Priority Arbitration Queue</h2>
                  <p className="text-xs font-bold opacity-70">Disputed or pending delivery milestones requiring attention</p>

                  <div className="mt-5 space-y-3">
                    {deals
                      .filter((d) => d.status === "disputed" || d.status === "delivered")
                      .map((deal) => (
                        <div key={deal.id} className="rounded-2xl border-2 border-(--ink) bg-(--paper) p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black">{deal.id}</span>
                            <span
                              className="rounded-full border-2 border-(--ink) px-2.5 py-0.5 text-[11px] font-black uppercase"
                              style={{ background: STATUS_BADGE[deal.status].bg }}
                            >
                              {STATUS_BADGE[deal.status].label}
                            </span>
                          </div>
                          <h3 className="mt-2 font-black">{deal.title}</h3>
                          <p className="text-xs font-bold opacity-75">
                            Buyer: {deal.buyer} ↔ Seller: {deal.seller} · {formatMoney(deal.amount, deal.currency)}
                          </p>
                          {deal.evidence && (
                            <p className="mt-2 rounded-xl border border-(--ink)/30 bg-(--pink)/30 px-2.5 py-1.5 text-xs font-bold">
                              Evidence: {deal.evidence}
                            </p>
                          )}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDealId(deal.id);
                                setTab("deals");
                              }}
                              className="kt-btn rounded-full bg-(--butter) px-3.5 py-1.5 text-xs font-black"
                            >
                              Inspect Deal Thread
                            </button>
                            {deal.status === "disputed" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    adminResolveDeal(deal, "released", "Admin adjudicated dispute in favor of Seller · Payout released")
                                  }
                                  className="kt-btn rounded-full bg-(--mint) px-3.5 py-1.5 text-xs font-black"
                                >
                                  Release Seller
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    adminResolveDeal(deal, "refunded", "Admin adjudicated dispute · Refunded milestone to Buyer")
                                  }
                                  className="kt-btn rounded-full bg-(--pink) px-3.5 py-1.5 text-xs font-black"
                                >
                                  Refund Buyer
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    {deals.filter((d) => d.status === "disputed" || d.status === "delivered").length === 0 && (
                      <div className="rounded-2xl border-2 border-(--ink) bg-(--mint) p-4 text-sm font-black">
                        Zero active disputes or pending deliveries. All escrows healthy.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TRANSACTIONS & FINANCIAL LEDGER */}
          {tab === "transactions" && (
            <div className="mt-8 space-y-5">
              <div className="kt-sticker flex flex-col gap-4 rounded-[26px] bg-(--lilac-soft) p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 opacity-60" />
                  <input
                    type="search"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Search TXN ID, Escrow ID, Stripe Intent, Buyer, or Seller..."
                    className="w-full rounded-full border-2 border-(--ink) bg-(--paper) py-2.5 pr-4 pl-10 text-sm font-bold"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(["all", "funded", "delivered", "released", "disputed", "refunded"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setTxStatus(s)}
                      className={`rounded-full border-2 border-(--ink) px-3 py-1.5 text-xs font-black capitalize ${
                        txStatus === s ? "bg-(--ink) text-(--paper)" : "bg-(--paper)"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                  <select
                    aria-label="Filter currency"
                    value={txCurrency}
                    onChange={(e) => setTxCurrency(e.target.value as any)}
                    className="rounded-full border-2 border-(--ink) bg-(--paper) px-3 py-1.5 text-xs font-black"
                  >
                    <option value="ALL">All Currencies</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="INR">INR</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--mint) px-4 py-1.5 text-xs font-black"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              <div className="kt-sticker overflow-hidden rounded-[28px] bg-(--paper)">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] text-left text-sm">
                    <thead className="border-b-2 border-(--ink) bg-(--butter) text-xs font-black uppercase">
                      <tr>
                        <th className="px-4 py-3.5">TXN / Escrow</th>
                        <th className="px-4 py-3.5">Stripe Intent</th>
                        <th className="px-4 py-3.5">Buyer ↔ Seller</th>
                        <th className="px-4 py-3.5">Service Milestone</th>
                        <th className="px-4 py-3.5">Gross</th>
                        <th className="px-4 py-3.5">Fee (2.5%)</th>
                        <th className="px-4 py-3.5">Net Seller</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5">Admin Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y-2 divide-(--ink)/15 font-bold">
                      {filteredLedger.map((row) => {
                        const deal = deals.find((d) => d.id === row.dealId)!;
                        return (
                          <tr key={row.txId} className="hover:bg-(--lilac-soft)/35">
                            <td className="px-4 py-3">
                              <div className="font-black">{row.txId}</div>
                              <div className="text-xs opacity-65">{row.dealId}</div>
                            </td>
                            <td className="px-4 py-3">
                              <code className="rounded bg-(--paper) text-xs font-black">{row.stripeIntentId}</code>
                              <div className="text-[11px] opacity-60">{row.updatedAt}</div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded bg-(--butter)/60 px-1.5 py-0.5 text-xs">{row.buyer}</span>
                              <span className="mx-1.5">→</span>
                              <span className="rounded bg-(--lilac-soft) px-1.5 py-0.5 text-xs">{row.seller}</span>
                            </td>
                            <td className="max-w-[220px] px-4 py-3 text-xs">{row.title}</td>
                            <td className="px-4 py-3 font-black">{formatMoney(row.grossAmount, row.currency)}</td>
                            <td className="px-4 py-3 text-xs">{formatMoney(row.feeAmount, row.currency)}</td>
                            <td className="px-4 py-3 font-black text-emerald-800">{formatMoney(row.netSellerAmount, row.currency)}</td>
                            <td className="px-4 py-3">
                              <span
                                className="inline-block rounded-full border-2 border-(--ink) px-2.5 py-0.5 text-[11px] font-black"
                                style={{ background: STATUS_BADGE[row.status].bg }}
                              >
                                {row.status.toUpperCase()}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDealId(row.dealId);
                                    setTab("deals");
                                  }}
                                  className="rounded-full border-2 border-(--ink) bg-(--paper) px-2.5 py-1 text-[11px] font-black hover:bg-(--butter)"
                                >
                                  Inspect
                                </button>
                                {(row.status === "funded" || row.status === "delivered" || row.status === "disputed") && deal && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        adminResolveDeal(deal, "released", "Admin released Stripe Connect payout to seller")
                                      }
                                      className="rounded-full border-2 border-(--ink) bg-(--mint) px-2.5 py-1 text-[11px] font-black"
                                    >
                                      Release
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        adminResolveDeal(deal, "refunded", "Admin refunded Stripe Connect hold to buyer")
                                      }
                                      className="rounded-full border-2 border-(--ink) bg-(--pink) px-2.5 py-1 text-[11px] font-black"
                                    >
                                      Refund
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BUYER <-> SELLER DEAL ROOM & DISPUTES */}
          {tab === "deals" && (
            <div className="mt-8 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
              {/* Deal Selector Column */}
              <div className="kt-sticker rounded-[28px] bg-(--paper) p-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 opacity-60" />
                  <input
                    type="search"
                    value={dealSearch}
                    onChange={(e) => setDealSearch(e.target.value)}
                    placeholder="Filter deals by ID, buyer, or seller..."
                    className="w-full rounded-full border-2 border-(--ink) bg-(--paper) py-2 pr-4 pl-9 text-sm font-bold"
                  />
                </div>
                <div className="mt-4 max-h-[600px] space-y-3 overflow-y-auto pr-1">
                  {filteredDeals.map((d) => {
                    const isSelected = activeDeal?.id === d.id;
                    const msgCount = messages.filter((m) => m.dealId === d.id).length;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedDealId(d.id)}
                        className={`w-full rounded-2xl border-2 border-(--ink) p-4 text-left transition-colors ${
                          isSelected ? "bg-(--butter)" : "bg-(--paper) hover:bg-(--lilac-soft)/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black">{d.id}</span>
                          <span
                            className="rounded-full border-2 border-(--ink) px-2 py-0.5 text-[10px] font-black uppercase"
                            style={{ background: STATUS_BADGE[d.status].bg }}
                          >
                            {d.status}
                          </span>
                        </div>
                        <p className="mt-1.5 font-black">{d.title}</p>
                        <div className="mt-1.5 flex items-center justify-between text-xs font-bold opacity-75">
                          <span>
                            {d.buyer} ↔ {d.seller}
                          </span>
                          <span>{formatMoney(d.amount, d.currency)}</span>
                        </div>
                        <p className="mt-1 text-[11px] font-black opacity-65">{msgCount} deal interactions logged</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Deal Detail & Buyer-Seller Thread */}
              {activeDeal && (
                <div className="kt-sticker rounded-[28px] bg-(--paper) p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border-2 border-(--ink) bg-(--paper) px-3 py-0.5 text-xs font-black">
                          {activeDeal.id}
                        </span>
                        <span
                          className="rounded-full border-2 border-(--ink) px-3 py-0.5 text-xs font-black"
                          style={{ background: STATUS_BADGE[activeDeal.status].bg }}
                        >
                          {STATUS_BADGE[activeDeal.status].label}
                        </span>
                      </div>
                      <h2 className="kt-display mt-3 text-3xl leading-tight">{activeDeal.title}</h2>
                      <p className="mt-1 text-sm font-bold opacity-75">{activeDeal.deliverable}</p>
                    </div>
                    <div className="text-right">
                      <p className="kt-display text-4xl leading-none">{formatMoney(activeDeal.amount, activeDeal.currency)}</p>
                      <p className="mt-1 text-xs font-black opacity-60">Settlement: {activeDeal.currency}</p>
                    </div>
                  </div>

                  {/* Buyer vs Seller Party Profiles */}
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border-2 border-(--ink) bg-(--butter)/45 p-3.5">
                      <p className="text-[11px] font-black uppercase opacity-65">Client / Buyer Party</p>
                      <p className="mt-1 text-base font-black">{activeDeal.buyer}</p>
                      <p className="text-xs font-bold opacity-75">
                        Tier:{" "}
                        {users.find((u) => u.displayName.toLowerCase() === activeDeal.buyer.toLowerCase())?.tier ?? "Basic"} ·
                        Stripe Customer Custody
                      </p>
                    </div>
                    <div className="rounded-2xl border-2 border-(--ink) bg-(--lilac-soft) p-3.5">
                      <p className="text-[11px] font-black uppercase opacity-65">Freelancer / Seller Party</p>
                      <p className="mt-1 text-base font-black">{activeDeal.seller}</p>
                      <p className="text-xs font-bold opacity-75">
                        Tier:{" "}
                        {users.find((u) => u.displayName.toLowerCase() === activeDeal.seller.toLowerCase())?.tier ??
                          "Verified"}{" "}
                        · Stripe Connect Express
                      </p>
                    </div>
                  </div>

                  {/* State Pipeline */}
                  <div className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px] font-black uppercase">
                    {(["funded", "delivered", "released", "disputed"] as const).map((step) => {
                      const reached =
                        activeDeal.status === step ||
                        (activeDeal.status === "delivered" && step === "funded") ||
                        (activeDeal.status === "released" && (step === "funded" || step === "delivered"));
                      return (
                        <div
                          key={step}
                          className="rounded-xl border-2 border-(--ink) py-2"
                          style={{ background: reached ? STATUS_BADGE[step].bg : "var(--paper)", opacity: reached ? 1 : 0.45 }}
                        >
                          {step}
                        </div>
                      );
                    })}
                  </div>

                  {activeDeal.evidence && (
                    <div className="mt-4 rounded-2xl border-2 border-(--ink) bg-(--pink)/35 p-3.5 text-xs font-black">
                      <ShieldAlert className="mr-1.5 inline h-4 w-4" /> Dispute Evidence Attached: {activeDeal.evidence}
                    </div>
                  )}

                  {/* Full Buyer <-> Seller Deal Interaction Thread */}
                  <div className="mt-6">
                    <h3 className="text-xs font-black uppercase tracking-wider opacity-70">
                      How Buyer &amp; Seller Are Dealing ({activeDealMessages.length} Events)
                    </h3>
                    <div className="mt-2.5 max-h-64 space-y-2.5 overflow-y-auto rounded-2xl border-2 border-(--ink) bg-(--lilac-soft)/35 p-3.5">
                      {activeDealMessages.map((m) => (
                        <div key={m.id} className="rounded-xl border-2 border-(--ink) bg-(--paper) p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="rounded-full border-2 border-(--ink) px-2 py-0.5 text-[10px] font-black uppercase"
                                style={{ background: ROLE_PILL[m.senderRole] ?? "var(--paper)" }}
                              >
                                {m.senderRole}
                              </span>
                              <span className="text-xs font-black">{m.senderName}</span>
                              <span className="text-[11px] font-bold uppercase opacity-55">· {m.type}</span>
                            </div>
                            <span className="text-[11px] font-bold opacity-60">{m.timestamp}</span>
                          </div>
                          <p className="mt-1.5 text-sm font-semibold">{m.message}</p>
                        </div>
                      ))}
                      {activeDealMessages.length === 0 && (
                        <p className="text-xs font-bold opacity-65">No interaction messages recorded yet for this milestone.</p>
                      )}
                    </div>

                    {/* Admin Mediation Note */}
                    <form onSubmit={handleSendMediation} className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        value={mediationText}
                        onChange={(e) => setMediationText(e.target.value)}
                        placeholder="Post official Admin mediation note visible to Buyer & Seller..."
                        className="flex-1 rounded-2xl border-2 border-(--ink) bg-(--paper) px-4 py-2.5 text-sm font-bold"
                      />
                      <button
                        type="submit"
                        className="kt-btn inline-flex items-center justify-center gap-1.5 rounded-full bg-(--ink) px-5 py-2.5 text-xs font-black text-(--paper)"
                      >
                        <Send className="h-3.5 w-3.5" /> Post Mediation Note
                      </button>
                    </form>
                  </div>

                  {/* Admin Arbitration Controls */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-(--ink)/20 pt-4">
                    <span className="text-xs font-black uppercase opacity-65">Admin Settlement Override</span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          adminResolveDeal(activeDeal, "released", "Admin released escrow payout to Seller via Stripe Connect")
                        }
                        className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--mint) px-4 py-2 text-xs font-black"
                      >
                        <Check className="h-3.5 w-3.5" /> Release Payout to Seller
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adminResolveDeal(activeDeal, "refunded", "Admin refunded escrowed funds back to Buyer card/bank")
                        }
                        className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--butter) px-4 py-2 text-xs font-black"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Refund to Buyer
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adminResolveDeal(activeDeal, "disputed", "Admin placed hold in Compliance Dispute Review")
                        }
                        className="kt-btn inline-flex items-center gap-1.5 rounded-full bg-(--pink) px-4 py-2 text-xs font-black"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" /> Hold / Dispute
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: DATABASE EXPLORER */}
          {tab === "database" && (
            <div className="mt-8 grid gap-6 lg:grid-cols-[270px_1fr]">
              {/* Table Sidebar */}
              <div className="kt-sticker h-fit rounded-[28px] bg-(--lilac-soft) p-4">
                <p className="px-2 text-xs font-black uppercase tracking-wider opacity-65">PostgreSQL / Prisma Tables</p>
                <div className="mt-3 space-y-2">
                  {(Object.keys(dbTables) as DbTableName[]).map((t) => {
                    const active = dbTable === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setDbTable(t)}
                        className={`flex w-full items-center justify-between rounded-2xl border-2 border-(--ink) px-3.5 py-2.5 text-left text-xs font-black transition-colors ${
                          active ? "bg-(--ink) text-(--paper)" : "bg-(--paper) hover:bg-(--butter)"
                        }`}
                      >
                        <span>
                          <span className="block">{t}</span>
                          <span className="text-[10px] opacity-65">{dbTables[t].model}</span>
                        </span>
                        <span
                          className={`rounded-full border border-(--ink) px-2 py-0.5 text-[11px] ${
                            active ? "bg-(--tang) text-(--ink)" : "bg-(--mint)"
                          }`}
                        >
                          {dbTables[t].rows.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 border-t-2 border-dashed border-(--ink)/20 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      resetPlatformDatabase();
                      syncAll();
                    }}
                    className="kt-btn flex w-full items-center justify-center gap-1.5 rounded-full bg-(--pink) px-4 py-2 text-xs font-black"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Seed Database
                  </button>
                </div>
              </div>

              {/* Table Data Inspector */}
              <div className="kt-sticker min-w-0 rounded-[28px] bg-(--paper) p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="kt-display text-2xl">
                      Table: <code>{dbTable}</code>
                    </h2>
                    <p className="text-xs font-bold opacity-65">
                      Schema Model: {dbTables[dbTable].model} · Showing {activeDbData.length} of {dbTables[dbTable].rows.length} rows
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 opacity-60" />
                      <input
                        type="search"
                        value={dbSearch}
                        onChange={(e) => setDbSearch(e.target.value)}
                        placeholder="Query rows..."
                        className="rounded-full border-2 border-(--ink) bg-(--paper) py-1.5 pr-3 pl-8 text-xs font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setDbRawJson((v) => !v)}
                      className={`kt-btn rounded-full px-4 py-1.5 text-xs font-black ${
                        dbRawJson ? "bg-(--butter)" : "bg-(--lilac-soft)"
                      }`}
                    >
                      {dbRawJson ? "Switch to Table View" : "Raw JSON View"}
                    </button>
                  </div>
                </div>

                {dbRawJson ? (
                  <pre className="mt-4 max-h-[540px] overflow-auto rounded-2xl border-2 border-(--ink) bg-[#141217] p-4 text-xs font-semibold text-(--mint)">
                    {JSON.stringify(activeDbData, null, 2)}
                  </pre>
                ) : (
                  <div className="mt-4 max-h-[540px] overflow-auto rounded-2xl border-2 border-(--ink)">
                    {activeDbData.length > 0 ? (
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 border-b-2 border-(--ink) bg-(--butter) font-black uppercase">
                          <tr>
                            {Object.keys(activeDbData[0]).map((col) => (
                              <th key={col} className="px-3 py-2.5 whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-(--ink)/15 font-semibold">
                          {activeDbData.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-(--lilac-soft)/30">
                              {Object.keys(activeDbData[0]).map((col) => {
                                const val = row[col];
                                const str = typeof val === "object" ? JSON.stringify(val) : String(val ?? "");
                                return (
                                  <td key={col} className="max-w-[260px] truncate px-3 py-2.5" title={str}>
                                    {str}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="p-6 text-sm font-bold opacity-65">No matching database rows.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: USERS, KYC TIERS & MARKETPLACE MODERATION */}
          {tab === "users" && (
            <div className="mt-8 space-y-8">
              {/* Users Table */}
              <div className="kt-sticker rounded-[28px] bg-(--paper) p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="kt-display text-2xl">Registered Buyers &amp; Sellers</h2>
                    <p className="text-xs font-bold opacity-70">Manage progressive Stripe Identity tiers and account verification status</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name, email, or Stripe ID..."
                      className="rounded-full border-2 border-(--ink) bg-(--paper) px-4 py-1.5 text-xs font-bold"
                    />
                    {(["all", "buyer", "seller"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setUserRoleFilter(r)}
                        className={`rounded-full border-2 border-(--ink) px-3 py-1.5 text-xs font-black uppercase ${
                          userRoleFilter === r ? "bg-(--ink) text-(--paper)" : "bg-(--paper)"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="border-b-2 border-(--ink) bg-(--lilac-soft) text-xs font-black uppercase">
                      <tr>
                        <th className="px-3.5 py-3">Account</th>
                        <th className="px-3.5 py-3">Role</th>
                        <th className="px-3.5 py-3">Stripe ID / Device</th>
                        <th className="px-3.5 py-3">Identity Tier</th>
                        <th className="px-3.5 py-3">KYC Status</th>
                        <th className="px-3.5 py-3">Last Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y-2 divide-(--ink)/15 font-bold">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-(--butter)/25">
                          <td className="px-3.5 py-3">
                            <div className="font-black">{u.displayName}</div>
                            <div className="text-xs opacity-65">{u.email} · {u.location}</div>
                          </td>
                          <td className="px-3.5 py-3">
                            <span
                              className="rounded-full border-2 border-(--ink) px-2.5 py-0.5 text-[11px] font-black uppercase"
                              style={{ background: ROLE_PILL[u.role] }}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-xs">
                            <code>{u.stripeAccountId}</code>
                            <div className="opacity-60">{u.deviceId}</div>
                          </td>
                          <td className="px-3.5 py-3">
                            <select
                              aria-label={`Tier for ${u.displayName}`}
                              value={u.tier}
                              onChange={(e) => handleUpdateUserTier(u.id, e.target.value as PlatformUserRecord["tier"])}
                              className="rounded-full border-2 border-(--ink) bg-(--paper) px-3 py-1 text-xs font-black"
                            >
                              <option value="Basic">Basic</option>
                              <option value="Verified">Verified</option>
                              <option value="Business">Business</option>
                            </select>
                          </td>
                          <td className="px-3.5 py-3">
                            <select
                              aria-label={`KYC status for ${u.displayName}`}
                              value={u.kycStatus}
                              onChange={(e) =>
                                handleUpdateKycStatus(u.id, e.target.value as PlatformUserRecord["kycStatus"])
                              }
                              className="rounded-full border-2 border-(--ink) px-3 py-1 text-xs font-black"
                              style={{
                                background:
                                  u.kycStatus === "Verified"
                                    ? "var(--mint)"
                                    : u.kycStatus === "Suspended"
                                      ? "var(--pink)"
                                      : "var(--butter)",
                              }}
                            >
                              <option value="Verified">Verified</option>
                              <option value="Pending">Pending</option>
                              <option value="Suspended">Suspended</option>
                            </select>
                          </td>
                          <td className="px-3.5 py-3 text-xs opacity-70">{u.lastActiveAt}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Marketplace Moderation */}
              <div className="kt-sticker rounded-[28px] bg-(--lilac-soft) p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="kt-display text-2xl">Marketplace Catalog Moderation</h2>
                    <p className="text-xs font-bold opacity-70">Live services shared across Seller Studio and Buyer Marketplace</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-(--ink) bg-(--paper) px-3 py-1 text-xs font-black">
                    <Store className="h-3.5 w-3.5" /> {listings.length} active listings
                  </span>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {listings.map((item) => (
                    <div key={item.id} className="flex flex-col justify-between rounded-2xl border-2 border-(--ink) bg-(--paper) p-4">
                      <div>
                        <img
                          src={item.image.startsWith("data:") ? item.image : withBase(item.image)}
                          alt={item.title}
                          className="h-32 w-full rounded-xl border-2 border-(--ink) object-cover"
                        />
                        <div className="mt-3 flex items-center justify-between text-xs font-black">
                          <span className="rounded-full border border-(--ink) bg-(--butter) px-2 py-0.5">{item.category}</span>
                          <span>{formatMoney(item.usdPrice, "USD", 0)}</span>
                        </div>
                        <h3 className="mt-2 font-black">{item.title}</h3>
                        <p className="text-xs font-bold opacity-70">
                          {item.seller} · <ShieldCheck className="inline h-3.5 w-3.5" /> {item.tier}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveListing(item)}
                        className="kt-btn mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-(--pink) px-3.5 py-2 text-xs font-black"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove Listing
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </PageShell>
  );
}
