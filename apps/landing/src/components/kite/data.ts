export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;
export const SPRING_POP = { type: "spring", stiffness: 420, damping: 18, mass: 0.7 } as const;

export const COLORS = {
  paper: "#FFF5EA",
  ink: "#141217",
  tang: "#FF6A13",
  tangDeep: "#E2520A",
  lilac: "#C6B0FF",
  lilacSoft: "#ECE3FF",
  mint: "#93EDC3",
  mintSoft: "#DDFAEB",
  butter: "#FFE15A",
  pink: "#FF9CC5",
};

export interface SessionUser {
  email: string;
  tier: "Basic" | "Verified" | "Business";
  role?: "seller" | "buyer";
  stayLoggedIn?: boolean;
  deviceId?: string;
}

const SESSION_KEY = "ep_session_user";
const BUYER_SESSION_KEY = "ep_buyer_session_user";
const ADMIN_SESSION_KEY = "ep_admin_session_v1";
const TRUSTED_DEVICE_KEY = "ep_trusted_device_id";
const DEALS_STORAGE_KEY = "ep_shared_escrows_v1";
const USERS_STORAGE_KEY = "ep_platform_users_v1";
const MESSAGES_STORAGE_KEY = "ep_deal_messages_v1";
const EVENTS_STORAGE_KEY = "ep_audit_events_v1";

export type SharedEscrowStatus = "funded" | "delivered" | "released" | "disputed" | "refunded";

export interface SharedEscrowDeal {
  id: string;
  title: string;
  seller: string;
  buyer: string;
  amount: number;
  currency: "USD" | "EUR" | "GBP" | "INR";
  status: SharedEscrowStatus;
  updatedAt: string;
  deliverable: string;
  category?: string;
  evidence?: string;
}

export const DEFAULT_SHARED_DEALS: SharedEscrowDeal[] = [
  {
    id: "ESC-4021",
    title: "Brand Motion Kit (6 Loops)",
    seller: "Studio Nord",
    buyer: "Nordic Ventures",
    amount: 2400,
    currency: "EUR",
    status: "delivered",
    updatedAt: "Today, 11:20",
    deliverable: "6x 4K ProRes + Lottie JSON bundle uploaded",
    category: "Motion",
  },
  {
    id: "ESC-4019",
    title: "Fastify + tRPC Security Audit",
    seller: "Albion Labs",
    buyer: "Fintech Forge",
    amount: 1600,
    currency: "GBP",
    status: "funded",
    updatedAt: "Yesterday",
    deliverable: "Held in Stripe Connect · Due in 3 days",
    category: "Audits",
  },
  {
    id: "ESC-3998",
    title: "Landing Page & Design System",
    seller: "Pebble & Co",
    buyer: "Harbor Apps",
    amount: 1850,
    currency: "USD",
    status: "released",
    updatedAt: "Dec 14",
    deliverable: "Mutual acceptance logged · Settled in USD",
    category: "Design",
  },
  {
    id: "ESC-3984",
    title: "Checkout Webhook Refactor",
    seller: "Dev Raman",
    buyer: "Kestrel Retail",
    amount: 95000,
    currency: "INR",
    status: "disputed",
    updatedAt: "Dec 12",
    deliverable: "Evidence submitted · Platform review in progress",
    category: "Engineering",
    evidence: "PR #142 merged + Stripe test webhook logs attached.",
  },
];

export function getSharedDeals(): SharedEscrowDeal[] {
  if (typeof window === "undefined") return DEFAULT_SHARED_DEALS;
  try {
    const raw = window.localStorage.getItem(DEALS_STORAGE_KEY);
    if (!raw) return DEFAULT_SHARED_DEALS;
    const parsed = JSON.parse(raw) as SharedEscrowDeal[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SHARED_DEALS;
  } catch {
    return DEFAULT_SHARED_DEALS;
  }
}

const SYNC_CHANNEL = "escrow_pigeon_sync";

export type SyncKind = "deals" | "listings" | "users" | "messages" | "events";

function broadcastSync(kind: SyncKind) {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.postMessage({ kind, ts: Date.now() });
      ch.close();
    }
    window.dispatchEvent(new CustomEvent("ep-sync", { detail: { kind } }));
  } catch {
    // ignore broadcast errors
  }
}

export function subscribeSync(onSync: (kind: SyncKind) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEALS_STORAGE_KEY) onSync("deals");
    if (e.key === LISTINGS_STORAGE_KEY) onSync("listings");
    if (e.key === USERS_STORAGE_KEY) onSync("users");
    if (e.key === MESSAGES_STORAGE_KEY) onSync("messages");
    if (e.key === EVENTS_STORAGE_KEY) onSync("events");
  };
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<{ kind?: SyncKind }>).detail;
    onSync(detail?.kind ?? "deals");
  };
  let bc: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    bc = new BroadcastChannel(SYNC_CHANNEL);
    bc.onmessage = (ev) => onSync(ev.data?.kind ?? "deals");
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("ep-sync", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("ep-sync", onCustom);
    bc?.close();
  };
}

export function saveSharedDeals(deals: SharedEscrowDeal[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEALS_STORAGE_KEY, JSON.stringify(deals));
    broadcastSync("deals");
  } catch {
    // ignore storage errors
  }
}

export interface ServiceListing {
  id: string;
  title: string;
  seller: string;
  location: string;
  category: string;
  tier: "Verified" | "Business";
  rating: number;
  reviews: number;
  escrowsCompleted: number;
  turnaround: string;
  usdPrice: number;
  tint: string;
  image: string;
  deliverables: string[];
}

const LISTINGS_STORAGE_KEY = "ep_shared_listings_v1";

export const DEFAULT_SERVICE_LISTINGS: ServiceListing[] = [
  {
    id: "l1",
    title: "Fastify + tRPC API Architecture & Security Audit",
    seller: "Albion Labs",
    location: "London, UK",
    category: "Audits",
    tier: "Business",
    rating: 4.98,
    reviews: 64,
    escrowsCompleted: 92,
    turnaround: "5 days",
    usdPrice: 2200,
    tint: "var(--lilac)",
    image: "/images/listings/api-audit.jpg",
    deliverables: ["STRIDE threat report", "tRPC schema review", "Prisma RLS audit"],
  },
  {
    id: "l2",
    title: "Product Launch Motion Kit (6 Loops + Lottie)",
    seller: "Studio Nord",
    location: "Copenhagen, DK",
    category: "Motion",
    tier: "Verified",
    rating: 4.95,
    reviews: 41,
    escrowsCompleted: 58,
    turnaround: "7 days",
    usdPrice: 2400,
    tint: "var(--mint)",
    image: "/images/listings/motion-kit.jpg",
    deliverables: ["6 seamless 4K loops", "Lottie JSON exports", "Source After Effects files"],
  },
  {
    id: "l3",
    title: "React 18 + Tailwind Design System & UI Kit",
    seller: "Pebble & Co",
    location: "Austin, US",
    category: "Design",
    tier: "Business",
    rating: 4.92,
    reviews: 53,
    escrowsCompleted: 77,
    turnaround: "10 days",
    usdPrice: 3100,
    tint: "var(--butter)",
    image: "/images/listings/design-system.jpg",
    deliverables: ["Figma token library", "32 accessible components", "Storybook docs"],
  },
  {
    id: "l4",
    title: "Stripe Connect + Webhook Integration Sprint",
    seller: "Dev Raman",
    location: "Toronto, CA",
    category: "Engineering",
    tier: "Verified",
    rating: 5.0,
    reviews: 29,
    escrowsCompleted: 34,
    turnaround: "4 days",
    usdPrice: 1850,
    tint: "var(--pink)",
    image: "/images/listings/stripe-sprint.jpg",
    deliverables: ["Express/Standard onboarding", "Idempotent webhook handler", "Automated payout tests"],
  },
  {
    id: "l5",
    title: "Brand Identity & Editorial Illustration Pack",
    seller: "Hana Kowalczyk",
    location: "Warsaw, PL",
    category: "Design",
    tier: "Verified",
    rating: 4.96,
    reviews: 38,
    escrowsCompleted: 49,
    turnaround: "6 days",
    usdPrice: 1450,
    tint: "var(--paper)",
    image: "/images/listings/brand-pack.jpg",
    deliverables: ["12 custom vector illustrations", "Color & type spec", "SVG + PNG assets"],
  },
  {
    id: "l6",
    title: "PCI SAQ A & GDPR Readiness Assessment",
    seller: "Vanguard Ops",
    location: "Berlin, DE",
    category: "Audits",
    tier: "Business",
    rating: 4.91,
    reviews: 19,
    escrowsCompleted: 27,
    turnaround: "5 days",
    usdPrice: 2750,
    tint: "var(--mint)",
    image: "/images/listings/compliance-audit.jpg",
    deliverables: ["SAQ A compliance checklist", "DPA & CCPA gap analysis", "Remediation roadmap"],
  },
];

export function getSharedListings(): ServiceListing[] {
  if (typeof window === "undefined") return DEFAULT_SERVICE_LISTINGS;
  try {
    const raw = window.localStorage.getItem(LISTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SERVICE_LISTINGS;
    const parsed = JSON.parse(raw) as ServiceListing[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SERVICE_LISTINGS;
  } catch {
    return DEFAULT_SERVICE_LISTINGS;
  }
}

export function saveSharedListings(listings: ServiceListing[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LISTINGS_STORAGE_KEY, JSON.stringify(listings));
    broadcastSync("listings");
  } catch {
    // ignore storage errors
  }
}

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = window.localStorage.getItem(TRUSTED_DEVICE_KEY);
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(TRUSTED_DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "device";
  }
}

function readUser(key: string): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

function writeUser(key: string, user: SessionUser) {
  if (typeof window === "undefined") return;
  try {
    const payload = JSON.stringify({ ...user, deviceId: getOrCreateDeviceId() });
    if (user.stayLoggedIn) {
      window.localStorage.setItem(key, payload);
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, payload);
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

function removeUser(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export const getSessionUser = () => readUser(SESSION_KEY);
export const setSessionUser = (user: SessionUser) => writeUser(SESSION_KEY, { ...user, role: "seller" });
export const clearSessionUser = () => removeUser(SESSION_KEY);

export const getBuyerUser = () => readUser(BUYER_SESSION_KEY);
export const setBuyerUser = (user: SessionUser) => writeUser(BUYER_SESSION_KEY, { ...user, role: "buyer" });
export const clearBuyerUser = () => removeUser(BUYER_SESSION_KEY);

export interface AdminUser {
  email: string;
  name: string;
  role: "admin";
  signedInAt: string;
}

export function getAdminUser(): AdminUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? (JSON.parse(raw) as AdminUser) : null;
  } catch {
    return null;
  }
}

export function setAdminUser(user: AdminUser) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function clearAdminUser() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // ignore
  }
}

export interface PlatformUserRecord {
  id: string;
  email: string;
  displayName: string;
  role: "seller" | "buyer";
  tier: "Basic" | "Verified" | "Business";
  kycStatus: "Verified" | "Pending" | "Suspended";
  stripeAccountId: string;
  location: string;
  deviceId: string;
  lastActiveAt: string;
  createdAt: string;
}

export const DEFAULT_PLATFORM_USERS: PlatformUserRecord[] = [
  { id: "usr_sel_01", email: "ops@albionlabs.co.uk", displayName: "Albion Labs", role: "seller", tier: "Business", kycStatus: "Verified", stripeAccountId: "acct_1QxAlbion92", location: "London, UK", deviceId: "dev_albion01", lastActiveAt: "2m ago", createdAt: "2026-11-04" },
  { id: "usr_sel_02", email: "hello@studionord.dk", displayName: "Studio Nord", role: "seller", tier: "Verified", kycStatus: "Verified", stripeAccountId: "acct_1QxNord58", location: "Copenhagen, DK", deviceId: "dev_nord02", lastActiveAt: "14m ago", createdAt: "2026-11-12" },
  { id: "usr_sel_03", email: "team@pebbleco.io", displayName: "Pebble & Co", role: "seller", tier: "Business", kycStatus: "Verified", stripeAccountId: "acct_1QxPebble77", location: "Austin, US", deviceId: "dev_pebble03", lastActiveAt: "1h ago", createdAt: "2026-11-18" },
  { id: "usr_sel_04", email: "dev@ramanstudio.ca", displayName: "Dev Raman", role: "seller", tier: "Verified", kycStatus: "Verified", stripeAccountId: "acct_1QxRaman34", location: "Toronto, CA", deviceId: "dev_raman04", lastActiveAt: "3h ago", createdAt: "2026-11-26" },
  { id: "usr_sel_05", email: "hana@kowalczyk.pl", displayName: "Hana Kowalczyk", role: "seller", tier: "Verified", kycStatus: "Verified", stripeAccountId: "acct_1QxHana49", location: "Warsaw, PL", deviceId: "dev_hana05", lastActiveAt: "Yesterday", createdAt: "2026-12-01" },
  { id: "usr_sel_06", email: "audit@vanguardops.de", displayName: "Vanguard Ops", role: "seller", tier: "Business", kycStatus: "Verified", stripeAccountId: "acct_1QxVang27", location: "Berlin, DE", deviceId: "dev_vang06", lastActiveAt: "Yesterday", createdAt: "2026-12-03" },
  { id: "usr_buy_01", email: "finance@nordicventures.eu", displayName: "Nordic Ventures", role: "buyer", tier: "Business", kycStatus: "Verified", stripeAccountId: "cus_Nv88412", location: "Stockholm, SE", deviceId: "dev_nv101", lastActiveAt: "8m ago", createdAt: "2026-11-09" },
  { id: "usr_buy_02", email: "cto@fintechforge.co.uk", displayName: "Fintech Forge", role: "buyer", tier: "Verified", kycStatus: "Verified", stripeAccountId: "cus_Ff77319", location: "London, UK", deviceId: "dev_ff102", lastActiveAt: "42m ago", createdAt: "2026-11-20" },
  { id: "usr_buy_03", email: "ops@harborapps.com", displayName: "Harbor Apps", role: "buyer", tier: "Verified", kycStatus: "Verified", stripeAccountId: "cus_Ha66201", location: "Seattle, US", deviceId: "dev_ha103", lastActiveAt: "Dec 14", createdAt: "2026-11-29" },
  { id: "usr_buy_04", email: "procurement@kestrelretail.in", displayName: "Kestrel Retail", role: "buyer", tier: "Basic", kycStatus: "Pending", stripeAccountId: "cus_Kr55104", location: "Bengaluru, IN", deviceId: "dev_kr104", lastActiveAt: "Dec 12", createdAt: "2026-12-05" },
];

export function getPlatformUsers(): PlatformUserRecord[] {
  if (typeof window === "undefined") return DEFAULT_PLATFORM_USERS;
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return DEFAULT_PLATFORM_USERS;
    const parsed = JSON.parse(raw) as PlatformUserRecord[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PLATFORM_USERS;
  } catch {
    return DEFAULT_PLATFORM_USERS;
  }
}

export function savePlatformUsers(users: PlatformUserRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    broadcastSync("users");
  } catch {
    // ignore
  }
}

export function upsertPlatformUser(input: {
  email: string;
  role: "seller" | "buyer";
  tier?: "Basic" | "Verified" | "Business";
  location?: string;
}) {
  if (typeof window === "undefined") return;
  const users = getPlatformUsers();
  const cleanEmail = input.email.trim().toLowerCase();
  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail && u.role === input.role);
  const nowStr = "Just now";
  if (existing) {
    savePlatformUsers(
      users.map((u) =>
        u.id === existing.id
          ? {
              ...u,
              tier: input.tier ?? u.tier,
              deviceId: getOrCreateDeviceId(),
              lastActiveAt: nowStr,
            }
          : u,
      ),
    );
    return;
  }
  const created: PlatformUserRecord = {
    id: `usr_${input.role === "buyer" ? "buy" : "sel"}_${Date.now().toString(36)}`,
    email: cleanEmail,
    displayName: cleanEmail.split("@")[0],
    role: input.role,
    tier: input.tier ?? "Basic",
    kycStatus: input.tier && input.tier !== "Basic" ? "Verified" : "Pending",
    stripeAccountId: `${input.role === "buyer" ? "cus" : "acct"}_${Math.random().toString(36).slice(2, 10)}`,
    location: input.location ?? "Remote",
    deviceId: getOrCreateDeviceId(),
    lastActiveAt: nowStr,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  savePlatformUsers([created, ...users]);
}

export interface DealInteractionMessage {
  id: string;
  dealId: string;
  senderRole: "buyer" | "seller" | "admin" | "system";
  senderName: string;
  message: string;
  type: "negotiation" | "payment" | "delivery" | "approval" | "dispute" | "mediation";
  timestamp: string;
}

export const DEFAULT_DEAL_MESSAGES: DealInteractionMessage[] = [
  { id: "msg_101", dealId: "ESC-4021", senderRole: "buyer", senderName: "Nordic Ventures", message: "Locked €2,400 in Stripe Connect for 6 seamless 4K loops + Lottie JSON exports.", type: "payment", timestamp: "Yesterday, 16:05" },
  { id: "msg_102", dealId: "ESC-4021", senderRole: "seller", senderName: "Studio Nord", message: "Received escrow confirmation. Exporting ProRes masters and interactive JSON keyframes now.", type: "negotiation", timestamp: "Yesterday, 18:10" },
  { id: "msg_103", dealId: "ESC-4021", senderRole: "seller", senderName: "Studio Nord", message: "Uploaded all 6x 4K ProRes + Lottie JSON bundles for client inspection.", type: "delivery", timestamp: "Today, 11:20" },
  { id: "msg_104", dealId: "ESC-4019", senderRole: "buyer", senderName: "Fintech Forge", message: "Funded £1,600 milestone. Please prioritize Prisma RLS & tRPC auth middleware first.", type: "payment", timestamp: "Yesterday, 09:30" },
  { id: "msg_105", dealId: "ESC-4019", senderRole: "seller", senderName: "Albion Labs", message: "Acknowledged! Running STRIDE threat scan and endpoint schema checks; report due in 3 days.", type: "negotiation", timestamp: "Yesterday, 12:15" },
  { id: "msg_106", dealId: "ESC-3998", senderRole: "buyer", senderName: "Harbor Apps", message: "Escrow $1,850 funded for Landing Page & Design System.", type: "payment", timestamp: "Dec 11" },
  { id: "msg_107", dealId: "ESC-3998", senderRole: "seller", senderName: "Pebble & Co", message: "Delivered 32 accessible Tailwind components + Storybook docs.", type: "delivery", timestamp: "Dec 13" },
  { id: "msg_108", dealId: "ESC-3998", senderRole: "buyer", senderName: "Harbor Apps", message: "Design tokens & Lighthouse scores verified. Releasing Stripe Connect payout!", type: "approval", timestamp: "Dec 14" },
  { id: "msg_109", dealId: "ESC-3984", senderRole: "buyer", senderName: "Kestrel Retail", message: "Funded ₹95,000 milestone for Stripe Connect checkout webhook refactor.", type: "payment", timestamp: "Dec 10" },
  { id: "msg_110", dealId: "ESC-3984", senderRole: "seller", senderName: "Dev Raman", message: "PR #142 merged + idempotent webhook retry suite uploaded.", type: "delivery", timestamp: "Dec 11" },
  { id: "msg_111", dealId: "ESC-3984", senderRole: "buyer", senderName: "Kestrel Retail", message: "Dispute opened: signature replay test on staging webhook endpoint timed out.", type: "dispute", timestamp: "Dec 12" },
  { id: "msg_112", dealId: "ESC-3984", senderRole: "admin", senderName: "Platform Compliance Ops", message: "Reviewing PR #142 commit hash and Stripe CLI webhook replay logs from both parties.", type: "mediation", timestamp: "Dec 12, 16:40" },
];

export function getDealMessages(dealId?: string): DealInteractionMessage[] {
  let all = DEFAULT_DEAL_MESSAGES;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(MESSAGES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DealInteractionMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) all = parsed;
      }
    } catch {
      all = DEFAULT_DEAL_MESSAGES;
    }
  }
  return dealId ? all.filter((m) => m.dealId === dealId) : all;
}

export function addDealMessage(entry: Omit<DealInteractionMessage, "id" | "timestamp"> & { timestamp?: string }) {
  if (typeof window === "undefined") return;
  const current = getDealMessages();
  const next: DealInteractionMessage = {
    ...entry,
    id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    timestamp: entry.timestamp ?? "Just now",
  };
  try {
    window.localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify([...current, next]));
    broadcastSync("messages");
  } catch {
    // ignore
  }
}

export interface PlatformAuditEvent {
  id: string;
  timestamp: string;
  actorRole: "buyer" | "seller" | "admin" | "system";
  actorName: string;
  action: string;
  targetId: string;
  summary: string;
  amountLabel?: string;
}

export const DEFAULT_AUDIT_EVENTS: PlatformAuditEvent[] = [
  { id: "evt_01", timestamp: "Today, 11:20", actorRole: "seller", actorName: "Studio Nord", action: "DELIVERABLE_SUBMITTED", targetId: "ESC-4021", summary: "Uploaded 6x 4K ProRes + Lottie JSON bundle for buyer acceptance", amountLabel: "€2,400.00" },
  { id: "evt_02", timestamp: "Yesterday", actorRole: "buyer", actorName: "Fintech Forge", action: "ESCROW_FUNDED", targetId: "ESC-4019", summary: "Authorized £1,600.00 into Stripe Connect custody with Albion Labs", amountLabel: "£1,600.00" },
  { id: "evt_03", timestamp: "Dec 14", actorRole: "buyer", actorName: "Harbor Apps", action: "PAYOUT_RELEASED", targetId: "ESC-3998", summary: "Confirmed delivery & released USD payout to Pebble & Co", amountLabel: "$1,850.00" },
  { id: "evt_04", timestamp: "Dec 12", actorRole: "buyer", actorName: "Kestrel Retail", action: "DISPUTE_OPENED", targetId: "ESC-3984", summary: "Opened structured dispute on Checkout Webhook Refactor", amountLabel: "₹95,000" },
];

export function getAuditEvents(): PlatformAuditEvent[] {
  if (typeof window === "undefined") return DEFAULT_AUDIT_EVENTS;
  try {
    const raw = window.localStorage.getItem(EVENTS_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIT_EVENTS;
    const parsed = JSON.parse(raw) as PlatformAuditEvent[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_AUDIT_EVENTS;
  } catch {
    return DEFAULT_AUDIT_EVENTS;
  }
}

export function logPlatformEvent(entry: Omit<PlatformAuditEvent, "id" | "timestamp">) {
  if (typeof window === "undefined") return;
  const current = getAuditEvents();
  const next: PlatformAuditEvent = {
    ...entry,
    id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
  try {
    window.localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify([next, ...current].slice(0, 120)));
    broadcastSync("events");
  } catch {
    // ignore
  }
}

export interface LedgerTransactionRow {
  txId: string;
  dealId: string;
  stripeIntentId: string;
  title: string;
  buyer: string;
  seller: string;
  grossAmount: number;
  feeAmount: number;
  netSellerAmount: number;
  currency: "USD" | "EUR" | "GBP" | "INR";
  usdEquivalent: number;
  status: SharedEscrowStatus;
  updatedAt: string;
}

export function toUsdEquivalent(amount: number, currency: "USD" | "EUR" | "GBP" | "INR"): number {
  const rate = CURRENCIES.find((c) => c.code === currency)?.rate ?? 1;
  return rate ? amount / rate : amount;
}

export function deriveLedgerTransactions(deals: SharedEscrowDeal[]): LedgerTransactionRow[] {
  return deals.map((d, idx) => {
    const fee = Math.round(d.amount * 0.025 * 100) / 100;
    const net = Math.round((d.amount - fee) * 100) / 100;
    const cleanNum = d.id.replace(/\D/g, "") || String(4000 + idx);
    return {
      txId: `TXN-${cleanNum}`,
      dealId: d.id,
      stripeIntentId: `pi_3Qx${cleanNum}Escrow`,
      title: d.title,
      buyer: d.buyer,
      seller: d.seller,
      grossAmount: d.amount,
      feeAmount: fee,
      netSellerAmount: net,
      currency: d.currency,
      usdEquivalent: toUsdEquivalent(d.amount, d.currency),
      status: d.status,
      updatedAt: d.updatedAt,
    };
  });
}

export function resetPlatformDatabase() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEALS_STORAGE_KEY, JSON.stringify(DEFAULT_SHARED_DEALS));
    window.localStorage.setItem(LISTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SERVICE_LISTINGS));
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(DEFAULT_PLATFORM_USERS));
    window.localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(DEFAULT_DEAL_MESSAGES));
    window.localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(DEFAULT_AUDIT_EVENTS));
    broadcastSync("deals");
    broadcastSync("listings");
    broadcastSync("users");
    broadcastSync("messages");
    broadcastSync("events");
  } catch {
    // ignore
  }
}

export const API_ENABLED = import.meta.env.VITE_ENABLE_API === "true";

async function postOtpJson(url: string, body: Record<string, unknown>) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach OTP server. Run `pnpm.cmd --filter @escrow-pigeon/api otp-dev` and set GMAIL_USER & GMAIL_APP_PASSWORD in .env.");
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error(
      data?.error ||
        "OTP server unavailable on port 3000. Run `pnpm.cmd --filter @escrow-pigeon/api otp-dev` with GMAIL_USER & GMAIL_APP_PASSWORD in .env.",
    );
  }
  return data;
}

export function sendGmailOtp(email: string, portal: "seller" | "buyer" | "admin") {
  return postOtpJson("/api/otp/send", { email, portal });
}

export function verifyGmailOtp(email: string, otp: string) {
  return postOtpJson("/api/otp/verify", { email, otp });
}

export function withBase(path: string) {
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
  if (!path.startsWith("/")) return `${cleanBase}/${path}`;
  return `${cleanBase}${path}`;
}

export const NAV_LINKS = [
  { href: withBase("/marketplace"), label: "Seller Studio" },
  { href: withBase("/escrow"), label: "Escrow" },
  { href: withBase("/client/marketplace"), label: "Client Portal" },
  { href: withBase("/verification"), label: "Verification" },
];

export interface Currency {
  code: string;
  name: string;
  rate: number;
  decimals: number;
  color: string;
}

// Sample escrow balance in USD converted across launch settlement currencies (USD, EUR, GBP, INR).
export const BASE_BALANCE = 18240.5;
export const CURRENCIES: Currency[] = [
  { code: "USD", name: "US dollar", rate: 1, decimals: 2, color: COLORS.mint },
  { code: "EUR", name: "Euro", rate: 0.92, decimals: 2, color: COLORS.lilac },
  { code: "GBP", name: "British pound", rate: 0.79, decimals: 2, color: COLORS.pink },
  { code: "INR", name: "Indian rupee", rate: 84.5, decimals: 0, color: COLORS.butter },
];

export function formatMoney(value: number, code: string, decimals = 2) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export const PHONE_STEPS = [
  {
    id: "home",
    kicker: "01 / Managed Escrow",
    title: "Held in Stripe Connect.",
    body: "Client funds the milestone upfront. Escrow Pigeon holds the payout in a regulated Stripe Connect account until both parties confirm delivery and acceptance.",
  },
  {
    id: "invoice",
    kicker: "02 / Identity",
    title: "Basic to Business tiers.",
    body: "Progressive identity verification powered by Stripe Identity — no crypto wallet, no seed phrases, just trusted real-world individuals and agencies.",
  },
  {
    id: "tax",
    kicker: "03 / Disputes",
    title: "Fair, structured resolution.",
    body: "Submit deliverables, milestones, and timestamps in one place. Platform review and chargeback representation protect both buyers and sellers.",
  },
  {
    id: "card",
    kicker: "04 / Marketplace",
    title: "List services. Get booked.",
    body: "Browse verified freelancers and agencies by category with reviews and seller analytics, settled in USD, EUR, GBP, or INR.",
  },
] as const;

export type PhoneScreenId = (typeof PHONE_STEPS)[number]["id"];

export const STICKERS = [
  {
    quote: "Client funded the milestone via card in 30 seconds. No crypto wallet, no awkward wire instructions.",
    name: "Inès Moreau",
    role: "Motion designer",
    color: "#FFFFFF",
    shape: "rect",
    rotate: -6,
    pos: { left: "3%", top: "6%" },
  },
  {
    quote: "Stripe Identity verification took two minutes and doubled our agency close rate.",
    name: "Dev Raman",
    role: "Product studio founder",
    color: COLORS.lilac,
    shape: "circle",
    rotate: 8,
    pos: { left: "34%", top: "0%" },
  },
  {
    quote: "We work in London and bill US clients — settling directly in GBP saves us every month.",
    name: "Hana Kowalczyk",
    role: "Brand illustrator",
    color: COLORS.mint,
    shape: "rect",
    rotate: 4,
    pos: { left: "67%", top: "8%" },
  },
  {
    quote: "When a scope dispute came up, structured evidence review settled it in 48 hours.",
    name: "Tomás Aguilar",
    role: "Full-stack contractor",
    color: COLORS.pink,
    shape: "rect",
    rotate: -3,
    pos: { left: "10%", top: "52%" },
  },
  {
    quote: "Knowing funds are actually held in Stripe Connect before we start coding changes everything.",
    name: "Priya Shah",
    role: "Engineering agency",
    color: COLORS.paper,
    shape: "rect",
    rotate: 7,
    pos: { left: "44%", top: "50%" },
  },
  {
    quote: "PCI SAQ A and GDPR compliance out of the box meant our procurement team said yes.",
    name: "Jonah Becker",
    role: "Head of Design Ops",
    color: COLORS.tang,
    shape: "circle",
    rotate: -9,
    pos: { left: "74%", top: "50%" },
  },
] as const;

export const PLANS = [
  {
    name: "Basic",
    monthly: 0,
    yearly: 0,
    pitch: "For your first peer-to-peer escrows.",
    features: ["Stripe Connect fund hold", "USD, EUR, GBP & INR support", "Basic email & ID check", "Mutual release workflow"],
    cta: "Start Basic",
    tone: "paper",
  },
  {
    name: "Verified",
    monthly: 19,
    yearly: 15,
    pitch: "For active freelancers & solo consultants.",
    features: [
      "Stripe Identity verified badge",
      "Seller chooses settlement currency",
      "Structured dispute resolution",
      "Marketplace listing & reviews",
      "Seller payout analytics",
    ],
    cta: "Get Verified",
    tone: "tang",
  },
  {
    name: "Business",
    monthly: 49,
    yearly: 39,
    pitch: "For agencies & high-volume teams.",
    features: [
      "Everything in Verified",
      "KYB business verification",
      "Chargeback representation",
      "PCI SAQ A, GDPR & CCPA ready",
    ],
    cta: "Go Business",
    tone: "lilac",
  },
] as const;

export const FAQS = [
  {
    q: "How does Escrow Pigeon work without crypto?",
    a: "Escrow Pigeon is a centralized, traditional escrow platform powered by Stripe Connect (Express + Standard). Clients pay with standard cards or bank methods — no crypto wallet, tokens, or gas fees required.",
  },
  {
    q: "When are escrowed funds released to the seller?",
    a: "Funds are held safely by the platform in Stripe Connect until both buyer and seller confirm delivery and acceptance, or until a formal dispute is resolved.",
  },
  {
    q: "How do the identity verification tiers work?",
    a: "We use progressive verification (Basic → Verified → Business) powered by Stripe Identity. You can start small quickly and unlock higher limits, marketplace badges, and agency KYB as you grow.",
  },
  {
    q: "What happens if there is a dispute or chargeback?",
    a: "Both parties can submit structured evidence — deliverables, milestone approvals, and communication logs. Our platform review team adjudicates fairly and handles Stripe chargeback representation.",
  },
  {
    q: "Which currencies and compliance standards are supported?",
    a: "We launch with USD, EUR, GBP, and INR, and the seller chooses their settlement currency. Escrow Pigeon is built for PCI SAQ A, GDPR, and CCPA compliance under an agent-of-payee MTL model via Stripe.",
  },
];

// Small deterministic RNG so SSR and client render the same decorative layout.
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
