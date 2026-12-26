import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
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
  setAdminUser,
  subscribeSync,
  withBase,
  type AdminUser,
  type DealInteractionMessage,
  type PlatformAuditEvent,
  type PlatformUserRecord,
  type ServiceListing,
  type SharedEscrowDeal,
  type SharedEscrowStatus,
} from "./data";

type AdminTab = "overview" | "transactions" | "deals" | "database" | "users";
type DbTableName = "users" | "deals" | "transactions_ledger" | "listings" | "deal_messages" | "audit_events";

const ADMIN_ALLOWED_EMAIL = "mondals8481@gmail.com";
const ADMIN_PASSKEY = "IRL@TBH875";

const STATUS_BADGE: Record<SharedEscrowStatus, { label: string; bg: string; ink?: string }> = {
  funded: { label: "HELD IN STRIPE CONNECT", bg: "#c6ef4e", ink: "#121411" },
  delivered: { label: "DELIVERY SUBMITTED", bg: "#e5eadb", ink: "#121411" },
  released: { label: "RELEASED TO SELLER", bg: "#121411", ink: "#c6ef4e" },
  disputed: { label: "IN DISPUTE REVIEW", bg: "#f97316", ink: "#ffffff" },
  refunded: { label: "REFUNDED TO BUYER", bg: "#ffffff", ink: "#121411" },
};

const ROLE_PILL: Record<string, { bg: string; ink: string }> = {
  buyer: { bg: "#c6ef4e", ink: "#121411" },
  seller: { bg: "#e5eadb", ink: "#121411" },
  admin: { bg: "#121411", ink: "#c6ef4e" },
  system: { bg: "#ffffff", ink: "#121411" },
};

function StradeStyles() {
  return (
    <style>{`
@import url('https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400;500;600;700&family=Schibsted+Grotesk:wght@500;600;700&display=swap');
.str-root {
  --s-bg: #f4f7ec;
  --s-ink: #121411;
  --s-lime: #c6ef4e;
  --s-backing: #e5eadb;
  --s-rule: #cfd6c3;
  --s-surface: #ffffff;
  --s-cap: #a9ae9f;
  --s-rule-dark: #1f231d;
  --s-sec: #5d6254;
  --s-font-display: 'Schibsted Grotesk', Arial, sans-serif;
  --s-font-body: 'Host Grotesk', Arial, sans-serif;
  --s-gutter: clamp(16px, 3.4vw, 48px);
  font-family: var(--s-font-body);
  background: var(--s-bg);
  color: var(--s-ink);
  min-height: 100vh;
  -webkit-font-smoothing: antialiased;
}
.str-display {
  font-family: var(--s-font-display);
  font-weight: 600;
  text-transform: uppercase;
  line-height: 0.92;
  letter-spacing: -0.01em;
}
.str-wordmark {
  font-family: var(--s-font-display);
  font-weight: 700;
  text-transform: uppercase;
  line-height: 0.84;
  letter-spacing: -0.02em;
}
.str-label {
  font-family: var(--s-font-body);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--s-sec);
}
.str-btn {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 22px;
  border: 0;
  border-radius: 999px;
  background: var(--s-lime);
  color: var(--s-ink);
  font-family: var(--s-font-body);
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  cursor: pointer;
  transition: color 0.35s;
}
.str-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--s-ink);
  clip-path: inset(0 50%);
  transition: clip-path 0.45s cubic-bezier(0.65, 0, 0.35, 1);
}
.str-btn:hover { color: var(--s-lime); }
.str-btn:hover::before { clip-path: inset(0 0); }

.str-btn-2 {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 18px;
  border: 1px solid var(--s-ink);
  border-radius: 999px;
  background: transparent;
  color: var(--s-ink);
  font-family: var(--s-font-body);
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  cursor: pointer;
  transition: color 0.35s, border-color 0.35s;
}
.str-btn-2::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--s-lime);
  clip-path: inset(0 50%);
  transition: clip-path 0.45s cubic-bezier(0.65, 0, 0.35, 1);
}
.str-btn-2:hover { color: var(--s-ink); border-color: var(--s-lime); }
.str-btn-2:hover::before { clip-path: inset(0 0); }

.str-btn-dark {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 18px;
  border: 1px solid var(--s-ink);
  border-radius: 999px;
  background: var(--s-ink);
  color: var(--s-lime);
  font-family: var(--s-font-body);
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}

.str-surface {
  background: var(--s-surface);
  color: var(--s-ink);
  border-radius: 14px;
  border: 1px solid var(--s-rule);
}
.str-panel-dark {
  background: var(--s-ink);
  color: var(--s-surface);
  border-radius: 24px;
}
.str-field {
  display: block;
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border: 1px solid var(--s-rule);
  border-radius: 14px;
  background: var(--s-surface);
  color: var(--s-ink);
  font-family: var(--s-font-body);
  font-size: 15px;
  font-weight: 500;
  transition: border-color 0.25s;
}
.str-field:focus-visible {
  outline: 2px solid var(--s-ink);
  outline-offset: 2px;
  border-color: var(--s-ink);
}
.str-spec-grid {
  display: grid;
  border-top: 1px dashed var(--s-rule);
  border-left: 1px dashed var(--s-rule);
}
.str-spec-cell {
  padding: 16px 18px 20px;
  border-right: 1px dashed var(--s-rule);
  border-bottom: 1px dashed var(--s-rule);
}
.str-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  background: var(--s-lime);
  color: var(--s-ink);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
.str-link-underline {
  background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat;
  padding-bottom: 2px;
  transition: background-size 0.4s cubic-bezier(0.65, 0, 0.35, 1);
}
.str-link-underline:hover { background-size: 100% 1px; }
.str-dashed-row {
  border-bottom: 1px dashed var(--s-rule);
  transition: background-color 0.25s ease;
}
.str-dashed-row:hover {
  background-color: rgba(198, 239, 78, 0.16);
}
.str-pulse-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--s-ink);
  animation: str-live-pulse 1.6s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
@keyframes str-live-pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.45); opacity: 0.45; }
}
.str-dashed-row-dark { border-top: 1px dashed var(--s-rule-dark); }
.str-dashed-row-dark:last-child { border-bottom: 1px dashed var(--s-rule-dark); }

/* STRADE Top Nav auto-hide */
#top-nav {
  transition: transform 0.45s cubic-bezier(0.65, 0, 0.35, 1);
}
#top-nav[data-hidden="true"] {
  transform: translateY(-100%);
}

/* STRADE Motion Engine ([data-8b-live]) */
[data-8b-live] {
  --ease-6a9d03: linear(0, 0.1254, 0.2419, 0.3497, 0.4492, 0.5406, 0.6243, 0.7005, 0.7696, 0.8318, 0.8875, 0.9369, 0.9804, 1.0182, 1.0507, 1.0781, 1.1008, 1.119, 1.1331, 1.1433, 1.15, 1.1534, 1.1539, 1.1517, 1.1472, 1.1406, 1.1323, 1.1225, 1.1116, 1.0998, 1.0875, 1.0749, 1.0624, 1.0502, 1.0387, 1.0281, 1.0188, 1.011, 1.0051, 1.0013, 1);
}
[data-8b-live] [data-8b-motion~="pop"] {
  animation-name: str-motion-pop-scale, str-motion-pop-rotate;
  animation-duration: 0.6s;
  animation-delay: calc(var(--i, 0) * 0.05s);
  animation-timing-function: var(--ease-6a9d03);
  animation-fill-mode: both;
  animation-play-state: paused;
}
[data-8b-live] [data-8b-motion~="pop"].is-in {
  animation-play-state: running;
}
[data-8b-live] [data-8b-motion~="open"] {
  animation-name: str-motion-open-clippath;
  animation-duration: 1.05s;
  animation-delay: 0s;
  animation-timing-function: cubic-bezier(0.76, 0, 0.24, 1);
  animation-fill-mode: both;
  animation-play-state: paused;
}
[data-8b-live] [data-8b-motion~="open"].is-in {
  animation-play-state: running;
}
[data-8b-live] [data-8b-motion~="open"] img {
  animation-name: str-motion-open-img-scale;
  animation-duration: 1.25s;
  animation-timing-function: cubic-bezier(0.25, 1, 0.5, 1);
  animation-fill-mode: both;
  animation-play-state: paused;
}
[data-8b-live] [data-8b-motion~="open"].is-in img {
  animation-play-state: running;
}
[data-8b-live] [data-8b-motion~="slab"] .ln,
[data-8b-live] [data-8b-motion~="slab"]:not(:has(.ln)) {
  display: block;
  animation-name: str-motion-slab;
  animation-duration: 0.9s;
  animation-delay: calc(var(--i, 0) * 0.09s);
  animation-timing-function: cubic-bezier(0.25, 1, 0.5, 1);
  animation-fill-mode: both;
  animation-play-state: paused;
  --motion-slab-x: -22%;
  --motion-slab-clip: inset(-15% 100% -15% 0%);
}
[data-8b-live] [data-8b-motion~="slab"] .ln:nth-child(even) {
  --motion-slab-x: 22%;
  --motion-slab-clip: inset(-15% 0% -15% 100%);
}
[data-8b-live] [data-8b-motion~="slab"].is-in .ln,
[data-8b-live] [data-8b-motion~="slab"].is-in:not(:has(.ln)) {
  animation-play-state: running;
}

@keyframes str-motion-slab {
  0% { translate: var(--motion-slab-x) 0px; clip-path: var(--motion-slab-clip); }
  99.998% { translate: 0px 0px; clip-path: inset(-15% 0% -15% 0%); }
  100% { translate: 0px 0px; clip-path: none; }
}
@keyframes str-motion-pop-scale {
  0% { scale: 0; }
  100% { scale: 1; }
}
@keyframes str-motion-pop-rotate {
  0% { rotate: 0deg; }
  0.002% { rotate: -34.97deg; }
  100% { rotate: 0deg; }
}
@keyframes str-motion-open-clippath {
  0% { clip-path: inset(0% 44% round 24px); }
  99.998% { clip-path: inset(0% round 24px); }
  100% { clip-path: none; }
}
@keyframes str-motion-open-img-scale {
  0% { scale: 1.22; }
  100% { scale: 1; }
}

/* scene:drop Tile Assembly */
.drop__photo {
  position: relative;
  overflow: hidden;
  border-radius: 24px;
  background: var(--s-backing);
}
[data-8b-live] .drop__photo:not([data-set]) > img { visibility: hidden; }
[data-8b-live] .drop__photo[data-tiled] { overflow: visible; background: transparent; }
[data-8b-live] .drop__photo[data-tiled][data-set] { overflow: hidden; }
[data-8b-live] .drop__photo[data-set] .drop__tiles { visibility: hidden; }
.drop__tiles { position: absolute; inset: 0; pointer-events: none; }
.drop__tile {
  position: absolute;
  overflow: hidden;
  will-change: translate, rotate;
  animation-name: str-drop-tile;
  animation-duration: 1s;
  animation-delay: calc(0.15s + var(--drop-delay, 0s));
  animation-timing-function: cubic-bezier(0.3333, 1, 0.6667, 1);
  animation-fill-mode: both;
}
.drop__tile img {
  position: absolute;
  max-width: none;
  object-fit: cover;
  object-position: 50% 50%;
}
@keyframes str-drop-tile {
  0% { translate: var(--drop-x) var(--drop-y); rotate: var(--drop-turn); }
  100% { translate: 0% 0%; rotate: 0deg; }
}

/* scene:club Scroll-Driven Currency Lanes */
[data-8b-live] .club__lanes {
  view-timeline: --club-t1 block;
  view-timeline-inset: 0;
}
[data-8b-live] .club__panel { overflow: clip; }
[data-8b-live] .club__lanes > div > .club__run {
  animation-name: str-club-run;
  animation-timeline: --club-t1;
  animation-range: cover 4vh cover 62vh;
  animation-timing-function: cubic-bezier(0.3333, 0.6667, 0.6667, 1);
  animation-fill-mode: both;
}
@keyframes str-club-run {
  0% { translate: calc(var(--club-lane, 80px) * 0.28) 0px; }
  100% { translate: 0px 0px; }
}

/* scene:repair Scattered Pile Cards */
[data-8b-live] .rep__cards {
  view-timeline: --repair-t1 block;
  view-timeline-inset: 0;
}
[data-8b-live] .rep__cards > div {
  --repair-from: calc(var(--i, 0) * 0.05 / (1 + (var(--n, 3) - 1) * 0.05));
  --repair-to: calc((1 + var(--i, 0) * 0.05) / (1 + (var(--n, 3) - 1) * 0.05));
  animation-name: str-repair-card;
  animation-timeline: --repair-t1;
  animation-timing-function: var(--ease-6a9d03);
  animation-fill-mode: both;
}
@keyframes str-repair-card {
  0% { translate: var(--repair-x, 0px) var(--repair-y, 24px); rotate: var(--repair-rot, -6deg); }
  100% { translate: 0px 0px; rotate: 0deg; }
}
@media (min-width: 900px) {
  [data-8b-live] .rep__cards > div {
    animation-range: cover calc(8vh + (44% - 10vh) * var(--repair-from)) cover calc(8vh + (44% - 10vh) * var(--repair-to));
  }
}
@media (max-width: 899.98px) {
  [data-8b-live] .rep__cards > div {
    animation-range: cover calc(10vh + 52vh * var(--repair-from)) cover calc(10vh + 52vh * var(--repair-to));
  }
}

/* scene:contact Scattered Wordmark Letter Assembly */
[data-8b-live] .contact__mark {
  view-timeline: --contact-mark block;
  view-timeline-inset: 0;
}
[data-8b-live] .cm__letter {
  display: inline-block;
  animation-name: str-contact-letter;
  animation-timeline: --contact-mark;
  animation-range: cover 2vh cover 58vh;
  animation-timing-function: cubic-bezier(0.3333, 1, 0.6667, 1);
  animation-fill-mode: both;
}
@keyframes str-contact-letter {
  0% {
    translate: calc((var(--i, 0) - (var(--n, 9) - 1) / 2) * 3.2vw) calc((mod(var(--i, 0) * 37, 7) - 3) * 2.2vh);
    rotate: calc((mod(var(--i, 0) * 5, 7) - 3) * 3.8deg);
  }
  100% { translate: 0px 0px; rotate: 0deg; }
}
    `}</style>
  );
}

function DropTileFrame({ src, alt }: { src: string; alt: string }) {
  const [settled, setSettled] = useState(false);
  const [isDesk, setIsDesk] = useState(true);

  useEffect(() => {
    setIsDesk(window.matchMedia("(min-width: 900px)").matches);
    const mq = window.matchMedia("(min-width: 900px)");
    const onChange = () => setIsDesk(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cols = isDesk ? 4 : 3;
  const rows = 3;
  const spread = isDesk ? 1 : 0.55;
  const count = cols * rows;
  const middle = (count - 1) / 2;
  const nearest = count % 2 ? 0 : 0.5;
  const furthest = middle;

  return (
    <div
      className="drop__photo aspect-4/3"
      data-tiled={reduced ? undefined : ""}
      data-set={reduced || settled ? "" : undefined}
    >
      <img src={withBase(src)} alt={alt} className="h-full w-full object-cover" />
      {!reduced && (
        <div className="drop__tiles" aria-hidden="true">
          {Array.from({ length: count }).map((_, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const delay = ((Math.abs(i - middle) - nearest) / (furthest - nearest)) * 0.025 * (count - 1);
            const dx = (((c * 7 + r * 3) % 5 - 2) * 55 + (c - (cols - 1) / 2) * 45) * spread;
            const dy = (((c * 3 + r * 5) % 5 - 2) * 50 + (r - 1) * 60) * spread;
            const turn = ((c + r * 2) % 5 - 2) * 5;
            return (
              <div
                key={`${cols}-${i}`}
                className="drop__tile"
                onAnimationEnd={i === count - 1 ? () => setSettled(true) : undefined}
                style={{
                  left: `${(c * 100) / cols}%`,
                  top: `${(r * 100) / rows}%`,
                  width: `${100 / cols}%`,
                  height: `${100 / rows}%`,
                  borderTopLeftRadius: r === 0 && c === 0 ? "24px" : undefined,
                  borderTopRightRadius: r === 0 && c === cols - 1 ? "24px" : undefined,
                  borderBottomLeftRadius: r === rows - 1 && c === 0 ? "24px" : undefined,
                  borderBottomRightRadius: r === rows - 1 && c === cols - 1 ? "24px" : undefined,
                  // @ts-expect-error CSS custom properties
                  "--drop-x": `${dx}%`,
                  "--drop-y": `${dy}%`,
                  "--drop-turn": `${turn}deg`,
                  "--drop-delay": `${delay}s`,
                }}
              >
                <img
                  src={withBase(src)}
                  alt=""
                  style={{
                    width: `${cols * 100}%`,
                    height: `${rows * 100}%`,
                    left: `${-c * 100}%`,
                    top: `${-r * 100}%`,
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WordmarkLetters({ words }: { words: string[] }) {
  const letters: { ch: string; idx: number; total: number }[] = [];
  const total = words.reduce((acc, w) => acc + w.length, 0);
  let cursor = 0;
  return (
    <span className="contact__mark block" aria-label={words.join(" ")}>
      {words.map((w, wIdx) => (
        <span key={wIdx} className="cm__word inline-block mr-[0.28em] last:mr-0">
          {[...w].map((ch) => {
            const i = cursor++;
            void letters;
            return (
              <span
                key={i}
                className="cm__letter"
                aria-hidden="true"
                style={{
                  // @ts-expect-error CSS custom properties
                  "--i": i,
                  "--n": total,
                }}
              >
                {ch}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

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
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>("overview");
  const selectTab = (next: AdminTab) => {
    setTab(next);
    setNavHidden(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const TAB_HERO: Record<AdminTab, { kicker: string; l1: string; l2: string }> = {
    overview: { kicker: "Platform Admin · Real-Time Sync Active", l1: "ADMIN DATABASE &", l2: "DEAL OPS." },
    transactions: { kicker: "Stripe Connect · 2.5% Fee Ledger", l1: "TRANSACTIONS &", l2: "PAYOUT LEDGER." },
    deals: { kicker: "Escrow Custody · Mediation Desk", l1: "BUYER ↔ SELLER", l2: "DEAL ROOM." },
    database: { kicker: "PostgreSQL Mirror · 6 Live Models", l1: "LIVE DATABASE", l2: "EXPLORER." },
    users: { kicker: "Stripe Identity · Catalog Control", l1: "USERS, KYC &", l2: "CATALOG." },
  };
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
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollY = useRef(0);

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

  // Activate original STRADE scroll-driven motion gate + intersection reveals + header auto-hide
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const supportsScroll = typeof CSS !== "undefined" && CSS.supports("animation-timeline: view()");
    if (!reduced && supportsScroll) {
      document.documentElement.setAttribute("data-8b-live", "");
    }

    // Index slab lines & item groups
    document.querySelectorAll<HTMLElement>('[data-8b-motion~="slab"]').forEach((el) => {
      el.querySelectorAll<HTMLElement>(".ln").forEach((ln, idx) => ln.style.setProperty("--i", String(idx)));
    });
    document.querySelectorAll<HTMLElement>("[data-8b-items]").forEach((group) => {
      const children = Array.from(group.children) as HTMLElement[];
      children.forEach((child, idx) => {
        child.style.setProperty("--i", String(idx));
        child.style.setProperty("--n", String(children.length));
        if (group.classList.contains("rep__cards")) {
          const rot = (idx % 2 === 0 ? -1 : 1) * (4 + (idx % 3) * 2);
          const ox = idx % 3 === 0 ? 40 : idx % 3 === 2 ? -40 : 0;
          child.style.setProperty("--repair-x", `${ox}px`);
          child.style.setProperty("--repair-y", `${18 + (idx % 2) * 14}px`);
          child.style.setProperty("--repair-rot", `${rot}deg`);
        }
      });
    });

    // Observe [data-8b-motion] reveals + immediate viewport pass
    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-8b-motion]"));
    const revealVisible = () => {
      targets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.94) {
          el.classList.add("is-in");
        }
      });
    };
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05 },
    );
    targets.forEach((el) => observer.observe(el));
    revealVisible();

    // Auto-hide top nav on downward scroll
    const onScroll = () => {
      const y = window.scrollY;
      setNavHidden(y > 90 && y > lastScrollY.current + 6);
      lastScrollY.current = y;
      revealVisible();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [adminUser, tab, listings.length]);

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

  const handleAdminSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPasskey = loginCode.trim();
    if (cleanEmail !== ADMIN_ALLOWED_EMAIL || cleanPasskey !== ADMIN_PASSKEY) {
      setLoginError("Access denied. Invalid authorized admin email or passkey.");
      return;
    }
    const admin: AdminUser = {
      email: cleanEmail,
      name: "Platform Admin Ops",
      role: "admin",
      signedInAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setAdminUser(admin);
    setAdminState(admin);
    setLoginCode("");
    logPlatformEvent({
      actorRole: "admin",
      actorName: admin.name,
      action: "ADMIN_SESSION_OPENED",
      targetId: admin.email,
      summary: "Administrator verified custom passkey and entered Console",
    });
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
      <div className="str-root flex flex-col">
        <StradeStyles />

        {/* STRADE Minimal Restricted Top Bar */}
        <header
          className="sticky top-0 z-40 grid grid-cols-[1fr_auto] items-center gap-4 py-3.5"
          style={{ paddingInline: "var(--s-gutter)", background: "var(--s-bg)", borderBottom: "1px dashed var(--s-rule)" }}
        >
          <span className="str-wordmark text-[26px] tracking-[0.01em]">PIGEON // OPS</span>
          <span className="str-badge">Restricted Gate</span>
        </header>

        <main className="flex-1 py-12 lg:py-20" style={{ paddingInline: "var(--s-gutter)" }}>
          <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
            {/* Left Spec Editorial Column */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="lg:col-span-7"
            >
              <span className="str-badge" data-8b-motion="pop">Platform Administration · Spec Console</span>
              <h1 className="str-display mt-5 text-[clamp(42px,6.4vw,88px)]" data-8b-motion="slab">
                <span className="ln">ADMIN CONTROL</span>
                <span className="ln">CENTER.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base text-(--s-sec)">
                Inspect live relational database tables, Stripe Connect escrow ledger records, real-time buyer ↔ seller deal negotiations, and arbitration evidence.
              </p>

              {/* STRADE Drop Tile Assembly + Spec Grid */}
              <div className="mt-8 grid gap-6 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-5">
                  <DropTileFrame src="/images/listings/compliance-audit.jpg" alt="Escrow Pigeon Compliance Spec" />
                </div>
                <dl className="str-spec-grid grid-cols-1 sm:grid-cols-2 lg:col-span-7">
                <div className="str-spec-cell sm:col-span-2">
                  <dt className="str-label">Access Model</dt>
                  <dd className="str-display mt-2 text-[clamp(28px,3.2vw,44px)]">PASSKEY GATE</dd>
                </div>
                <div className="str-spec-cell">
                  <dt className="str-label">Tracked Tables</dt>
                  <dd className="mt-1.5 text-lg font-semibold">6 Live Prisma Models</dd>
                </div>
                <div className="str-spec-cell">
                  <dt className="str-label">Multi-Currency Ledger</dt>
                  <dd className="mt-1.5 text-lg font-semibold">USD · EUR · GBP · INR</dd>
                </div>
                <div className="str-spec-cell">
                  <dt className="str-label">Monitoring Scope</dt>
                  <dd className="mt-1.5 text-lg font-semibold">Buyer ↔ Seller Threads</dd>
                </div>
                <div className="str-spec-cell">
                  <dt className="str-label">Dispute Arbitration</dt>
                  <dd className="mt-1.5 text-lg font-semibold">Direct Release / Refund</dd>
                </div>
              </dl>
              </div>
            </motion.div>

            {/* Right Passkey Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1 }}
              className="str-surface p-6 sm:p-8 lg:col-span-5"
            >
              <div className="flex items-center gap-3 pb-5 str-dashed-row">
                <span
                  className="grid h-10 w-10 place-items-center rounded-full"
                  style={{ background: "var(--s-ink)", color: "var(--s-lime)" }}
                >
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <p className="str-label">Restricted Admin · Passkey Gate</p>
                  <h2 className="str-display mt-0.5 text-2xl">Restricted Access</h2>
                </div>
              </div>

              <form onSubmit={handleAdminSignIn} className="mt-6 space-y-5">
                <div>
                  <label className="str-label block">Authorized Admin Email</label>
                  <input
                    type="email"
                    required
                    autoComplete="off"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Enter authorized admin email"
                    className="str-field mt-2"
                  />
                </div>
                <div>
                  <label className="str-label block">Admin Passkey</label>
                  <div className="relative mt-2">
                    <input
                      type={showPasskey ? "text" : "password"}
                      required
                      autoComplete="off"
                      value={loginCode}
                      onChange={(e) => setLoginCode(e.target.value)}
                      placeholder="Enter secret admin passkey"
                      className="str-field pr-11!"
                    />
                    <button
                      type="button"
                      aria-label={showPasskey ? "Hide passkey" : "Show passkey"}
                      onClick={() => setShowPasskey((v) => !v)}
                      className="absolute top-1/2 right-3.5 -translate-y-1/2 text-(--s-sec) hover:text-(--s-ink)"
                    >
                      {showPasskey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {loginError && (
                  <p className="rounded-[14px] border border-(--s-ink) bg-(--s-lime) px-4 py-2.5 text-xs font-semibold">
                    {loginError}
                  </p>
                )}

                <button type="submit" className="str-btn w-full">
                  <KeyRound className="h-4 w-4" /> Unlock Admin Console
                </button>
              </form>
            </motion.div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="str-root flex flex-col overflow-x-clip">
      <StradeStyles />

      {/* STRADE Sticky Top Nav (auto-hides on scroll down) */}
      <header
        id="top-nav"
        data-hidden={navHidden ? "true" : undefined}
        className="sticky top-0 z-40 grid grid-cols-[1fr_auto] items-center gap-4 py-3.5 md:grid-cols-[auto_1fr_auto]"
        style={{ paddingInline: "var(--s-gutter)", background: "var(--s-bg)", borderBottom: "1px dashed var(--s-rule)" }}
      >
        <div className="flex items-center gap-3 justify-self-start">
          <span className="str-wordmark text-[26px]">PIGEON</span>
          <span className="str-badge" data-8b-motion="pop">Admin Ops</span>
        </div>

        <nav
          aria-label="Admin Tabs"
          className="col-span-full order-last flex flex-wrap items-center justify-center gap-4 pt-2 md:order-none md:col-span-1 md:flex-nowrap md:gap-5 md:pt-0"
        >
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "transactions", label: `Transactions (${ledger.length})` },
              { id: "deals", label: `Deal Room (${deals.length})` },
              { id: "database", label: "Database" },
              { id: "users", label: "Users & Catalog" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`str-link-underline whitespace-nowrap text-[14px] font-medium ${
                tab === item.id ? "font-semibold underline underline-offset-4" : "text-(--s-sec)"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 justify-self-end">
          <span className="hidden text-xs font-semibold text-(--s-sec) xl:inline">{adminUser.email}</span>
          <button type="button" onClick={handleCheckApiHealth} className="str-btn-2 hidden sm:inline-flex">
            <RefreshCw className="h-3.5 w-3.5" /> API: {apiHealth}
          </button>
          <button
            type="button"
            onClick={() => {
              clearAdminUser();
              setAdminState(null);
            }}
            className="str-btn-2"
          >
            Sign out Admin
          </button>
        </div>
      </header>

      <main className="flex-1 py-10 lg:py-14" style={{ paddingInline: "var(--s-gutter)" }}>
        {/* Header Row (adapts per active tab) */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="min-w-0 lg:col-span-8">
            <span className="str-badge" data-8b-motion="pop">{TAB_HERO[tab].kicker}</span>
            <h1 key={tab} className="str-display mt-4 text-[clamp(38px,5.6vw,78px)]" data-8b-motion="slab">
              <span className="ln">{TAB_HERO[tab].l1}</span>
              <span className="ln">{TAB_HERO[tab].l2}</span>
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 lg:col-span-4 lg:justify-end">
            <button type="button" onClick={handleExportDbJson} className="str-btn">
              <Download className="h-4 w-4" /> Export DB JSON
            </button>
            <a href={withBase("/escrow")} className="str-btn-2 no-underline">
              Seller Portal <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <a href={withBase("/client/dashboard")} className="str-btn-2 no-underline">
              Buyer Portal <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* TAB 1: LIVE OVERVIEW (includes dark Escrow Book telemetry panel) */}
        <AnimatePresence mode="wait">
          {tab === "overview" && (
            <motion.div
              key="tab-overview"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 space-y-10"
            >
              {/* STRADE Dark Telemetry Panel (#121411 rounded 24px with dashed currency lanes + open/club scroll motion) */}
              <section id="club" className="str-panel-dark club__panel p-6 sm:p-10" data-8b-motion="open">
                <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
                  <div className="lg:col-span-5">
                    <span className="str-badge" data-8b-motion="pop">Live Custody Telemetry</span>
                    <h2 className="str-display mt-4 text-[clamp(32px,4vw,52px)] text-white" data-8b-motion="slab">
                      <span className="ln">ESCROW BOOK &amp;</span>
                      <span className="ln">MULTI-CURRENCY.</span>
                    </h2>
                    <p className="mt-3 max-w-md text-sm text-(--s-cap)">
                      Unified ledger synchronized across Seller Studio, Client Flight Dashboard, and Stripe Connect custody holds.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-6 lg:col-span-7 sm:grid-cols-4" data-8b-items>
                    <div>
                      <p className="str-label text-(--s-cap)!">Gross Volume</p>
                      <p className="str-display mt-2 text-3xl text-(--s-lime) sm:text-4xl" data-8b-motion="pop">
                        {formatMoney(metrics.grossUsd, "USD", 0)}
                      </p>
                      <p className="mt-1 text-xs text-(--s-cap)">{deals.length} tracked deals</p>
                    </div>
                    <div>
                      <p className="str-label text-(--s-cap)!">Held In Stripe</p>
                      <p className="str-display mt-2 text-3xl text-white sm:text-4xl" data-8b-motion="pop">
                        {formatMoney(metrics.activeHeldUsd, "USD", 0)}
                      </p>
                      <p className="mt-1 text-xs text-(--s-cap)">2.5% fee: {formatMoney(metrics.feeUsd, "USD", 2)}</p>
                    </div>
                    <div>
                      <p className="str-label text-(--s-cap)!">Open Disputes</p>
                      <p className="str-display mt-2 text-3xl text-(--s-lime) sm:text-4xl" data-8b-motion="pop">
                        {metrics.disputeCount}
                      </p>
                      <p className="mt-1 text-xs text-(--s-cap)">Arbitration desk</p>
                    </div>
                    <div>
                      <p className="str-label text-(--s-cap)!">Accounts</p>
                      <p className="str-display mt-2 text-3xl text-white sm:text-4xl" data-8b-motion="pop">
                        {users.length}
                      </p>
                      <p className="mt-1 text-xs text-(--s-cap)">
                        {metrics.buyersCount}B · {metrics.sellersCount}S · {events.length} logs
                      </p>
                    </div>
                  </div>
                </div>

                {/* Dashed Currency Lanes (STRADE club__lanes scroll-glide) */}
                <div className="club__lanes mt-8 grid sm:grid-cols-2 lg:grid-cols-4" data-8b-items>
                  {currencyTotals.map((c, idx) => (
                    <div
                      key={c.code}
                      className="str-dashed-row-dark py-4 sm:pr-6"
                      // @ts-expect-error CSS custom properties
                      style={{ "--club-lane": `${120 + idx * 60}px` }}
                    >
                      <div className="club__run">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="str-display text-3xl text-(--s-lime)">{c.code}</span>
                          <span className="str-label text-(--s-cap)!">{c.count} DEALS</span>
                        </div>
                        <p className="str-display mt-2 text-2xl text-white">{formatMoney(c.total, c.code, c.decimals)}</p>
                        <p className="mt-1 text-xs text-(--s-cap)">Custody hold: {formatMoney(c.held, c.code, c.decimals)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              {/* Wear-Test Styled Activity Log */}
              <div className="min-w-0 lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3" style={{ borderBottom: "1px solid var(--s-ink)" }}>
                  <div className="min-w-0">
                    <h2 className="str-display text-2xl sm:text-3xl" data-8b-motion="slab">
                      <span className="ln">LIVE BUYER ↔ SELLER LOG</span>
                    </h2>
                    <p className="mt-1 text-xs text-(--s-sec)">Every account action, booking, delivery, release &amp; dispute synced live</p>
                  </div>
                  <span className="str-badge shrink-0" data-8b-motion="pop">
                    <span className="str-pulse-dot" aria-hidden="true" /> {events.length} Events
                  </span>
                </div>

                <div className="max-h-[540px] overflow-x-auto overflow-y-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="str-label text-(--s-sec)" style={{ borderBottom: "1px solid var(--s-ink)" }}>
                        <th className="py-3 pr-3">Actor &amp; Action</th>
                        <th className="py-3 pr-3">Summary</th>
                        <th className="py-3 text-right">Amount / Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((ev, idx) => {
                        const pill = ROLE_PILL[ev.actorRole] ?? ROLE_PILL.system;
                        return (
                          <motion.tr
                            key={ev.id}
                            initial={{ opacity: 0, x: -16 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.38, delay: Math.min(idx * 0.045, 0.35), ease: [0.22, 1, 0.36, 1] }}
                            className="str-dashed-row"
                          >
                            <td className="py-3.5 pr-3 align-top">
                              <span
                                className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase"
                                style={{ background: pill.bg, color: pill.ink }}
                              >
                                {ev.actorRole} · {ev.actorName}
                              </span>
                              <div className="mt-1 break-all text-[11px] font-semibold text-(--s-sec)">
                                {ev.action} · #{ev.targetId}
                              </div>
                            </td>
                            <td className="py-3.5 pr-3 align-top text-sm">{ev.summary}</td>
                            <td className="py-3.5 text-right align-top whitespace-nowrap">
                              {ev.amountLabel && <div className="font-semibold">{ev.amountLabel}</div>}
                              <div className="text-xs text-(--s-sec)">{ev.timestamp}</div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Priority Arbitration Desk */}
              <div className="min-w-0 space-y-4 lg:col-span-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3" style={{ borderBottom: "1px solid var(--s-ink)" }}>
                  <h2 className="str-display text-2xl sm:text-3xl" data-8b-motion="slab">
                    <span className="ln">ARBITRATION DESK</span>
                  </h2>
                  <span className="str-label shrink-0">Disputes &amp; Reviews</span>
                </div>

                {deals
                  .filter((d) => d.status === "disputed" || d.status === "delivered")
                  .map((deal, idx) => (
                    <motion.div
                      key={deal.id}
                      initial={{ opacity: 0, y: 22, rotate: idx % 2 === 0 ? -2.2 : 2.2, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
                      whileHover={{ y: -3 }}
                      transition={{ duration: 0.45, delay: 0.08 + idx * 0.09, ease: [0.22, 1, 0.36, 1] }}
                      className="str-surface p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="str-label">{deal.id}</span>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase"
                          style={{ background: STATUS_BADGE[deal.status].bg, color: STATUS_BADGE[deal.status].ink }}
                        >
                          {STATUS_BADGE[deal.status].label}
                        </span>
                      </div>
                      <h3 className="str-display mt-2.5 text-xl">{deal.title}</h3>
                      <p className="mt-1 text-xs text-(--s-sec)">
                        {deal.buyer} ↔ {deal.seller} ·{" "}
                        <span className="font-semibold text-(--s-ink)">{formatMoney(deal.amount, deal.currency)}</span>
                      </p>
                      {deal.evidence && (
                        <p className="mt-3 rounded-[10px] bg-(--s-backing) px-3 py-2 text-xs font-medium">
                          Evidence: {deal.evidence}
                        </p>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDealId(deal.id);
                            selectTab("deals");
                          }}
                          className="str-btn-2"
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
                              className="str-btn"
                            >
                              Release Seller
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                adminResolveDeal(deal, "refunded", "Admin adjudicated dispute · Refunded milestone to Buyer")
                              }
                              className="str-btn-2"
                            >
                              Refund Buyer
                            </button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  ))}

                {deals.filter((d) => d.status === "disputed" || d.status === "delivered").length === 0 && (
                  <div className="str-surface p-5 text-sm font-medium">Zero open disputes or pending reviews.</div>
                )}
              </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* TAB 2: TRANSACTIONS & FINANCIAL LEDGER */}
        {tab === "transactions" && (
          <motion.div
            key="tab-transactions"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8 space-y-6"
          >
            <div className="str-surface flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-(--s-sec)" />
                <input
                  type="search"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Search TXN ID, Escrow ID, Stripe Intent, Buyer, or Seller..."
                  className="str-field pl-10!"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(["all", "funded", "delivered", "released", "disputed", "refunded"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setTxStatus(s)}
                    className={txStatus === s ? "str-btn-dark" : "str-btn-2"}
                  >
                    {s.toUpperCase()}
                  </button>
                ))}
                <select
                  aria-label="Filter currency"
                  value={txCurrency}
                  onChange={(e) => setTxCurrency(e.target.value as any)}
                  className="str-field w-auto! min-h-[40px]! py-1.5! text-xs font-semibold"
                >
                  <option value="ALL">All Currencies</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="INR">INR</option>
                </select>
                <button type="button" onClick={handleExportCsv} className="str-btn">
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
              </div>
            </div>

            <div className="str-surface overflow-x-auto p-5">
              <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                <thead>
                  <tr className="str-label text-(--s-sec)" style={{ borderBottom: "1px solid var(--s-ink)" }}>
                    <th className="py-3 pr-4">TXN / Escrow</th>
                    <th className="py-3 pr-4">Stripe Intent</th>
                    <th className="py-3 pr-4">Buyer ↔ Seller</th>
                    <th className="py-3 pr-4">Milestone</th>
                    <th className="py-3 pr-4">Gross</th>
                    <th className="py-3 pr-4">Fee (2.5%)</th>
                    <th className="py-3 pr-4">Net Seller</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Admin Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLedger.map((row, idx) => {
                    const deal = deals.find((d) => d.id === row.dealId);
                    return (
                      <motion.tr
                        key={row.txId}
                        initial={{ opacity: 0, x: -14 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.35, delay: Math.min(idx * 0.05, 0.3) }}
                        className="str-dashed-row"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold">{row.txId}</div>
                          <div className="text-xs text-(--s-sec)">{row.dealId}</div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <code className="text-xs font-semibold">{row.stripeIntentId}</code>
                          <div className="text-[11px] text-(--s-sec)">{row.updatedAt}</div>
                        </td>
                        <td className="py-3.5 pr-4 text-xs font-medium">
                          <span className="rounded bg-(--s-backing) px-2 py-0.5">{row.buyer}</span>
                          <span className="mx-1.5">→</span>
                          <span className="rounded bg-(--s-lime)/60 px-2 py-0.5">{row.seller}</span>
                        </td>
                        <td className="max-w-[220px] py-3.5 pr-4 text-xs">{row.title}</td>
                        <td className="py-3.5 pr-4 font-semibold">{formatMoney(row.grossAmount, row.currency)}</td>
                        <td className="py-3.5 pr-4 text-xs text-(--s-sec)">{formatMoney(row.feeAmount, row.currency)}</td>
                        <td className="py-3.5 pr-4 font-semibold">{formatMoney(row.netSellerAmount, row.currency)}</td>
                        <td className="py-3.5 pr-4">
                          <span
                            className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase"
                            style={{ background: STATUS_BADGE[row.status].bg, color: STATUS_BADGE[row.status].ink }}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDealId(row.dealId);
                                selectTab("deals");
                              }}
                              className="str-btn-2 min-h-[32px]! px-3! text-[11px]!"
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
                                  className="str-btn min-h-[32px]! px-3! text-[11px]!"
                                >
                                  Release
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    adminResolveDeal(deal, "refunded", "Admin refunded Stripe Connect hold to buyer")
                                  }
                                  className="str-btn-2 min-h-[32px]! px-3! text-[11px]!"
                                >
                                  Refund
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* TAB 3: BUYER <-> SELLER DEAL ROOM */}
        {tab === "deals" && (
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Deal List */}
            <div className="str-surface p-5 lg:col-span-5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-(--s-sec)" />
                <input
                  type="search"
                  value={dealSearch}
                  onChange={(e) => setDealSearch(e.target.value)}
                  placeholder="Filter deals by ID, buyer, or seller..."
                  className="str-field pl-10!"
                />
              </div>

              <div className="mt-4 max-h-[620px] space-y-2.5 overflow-y-auto pr-1">
                {filteredDeals.map((d) => {
                  const isSelected = activeDeal?.id === d.id;
                  const msgCount = messages.filter((m) => m.dealId === d.id).length;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDealId(d.id)}
                      className="w-full rounded-[14px] border p-4 text-left transition-colors"
                      style={{
                        borderColor: isSelected ? "var(--s-ink)" : "var(--s-rule)",
                        background: isSelected ? "var(--s-lime)" : "var(--s-bg)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="str-label text-(--s-ink)!">{d.id}</span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                          style={{ background: STATUS_BADGE[d.status].bg, color: STATUS_BADGE[d.status].ink }}
                        >
                          {d.status}
                        </span>
                      </div>
                      <p className="str-display mt-2 text-lg">{d.title}</p>
                      <div className="mt-1.5 flex items-center justify-between text-xs font-medium">
                        <span>
                          {d.buyer} ↔ {d.seller}
                        </span>
                        <span className="font-semibold">{formatMoney(d.amount, d.currency)}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-(--s-sec)">{msgCount} deal interactions logged</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Deal Detail & Mediation */}
            {activeDeal && (
              <div className="str-surface p-6 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 str-dashed-row">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="str-badge">{activeDeal.id}</span>
                      <span
                        className="rounded-full px-3 py-1 text-[11px] font-semibold uppercase"
                        style={{ background: STATUS_BADGE[activeDeal.status].bg, color: STATUS_BADGE[activeDeal.status].ink }}
                      >
                        {STATUS_BADGE[activeDeal.status].label}
                      </span>
                    </div>
                    <h2 className="str-display mt-3 text-3xl">{activeDeal.title}</h2>
                    <p className="mt-1 text-sm text-(--s-sec)">{activeDeal.deliverable}</p>
                  </div>
                  <div className="text-right">
                    <p className="str-display text-4xl">{formatMoney(activeDeal.amount, activeDeal.currency)}</p>
                    <p className="str-label mt-1">Settlement: {activeDeal.currency}</p>
                  </div>
                </div>

                {/* Spec Grid Party Profiles */}
                <dl className="str-spec-grid mt-5 grid-cols-1 sm:grid-cols-2">
                  <div className="str-spec-cell">
                    <dt className="str-label">Client / Buyer Party</dt>
                    <dd className="mt-1 text-base font-semibold">{activeDeal.buyer}</dd>
                    <dd className="text-xs text-(--s-sec)">
                      Tier:{" "}
                      {users.find((u) => u.displayName.toLowerCase() === activeDeal.buyer.toLowerCase())?.tier ?? "Basic"} ·
                      Stripe Customer Hold
                    </dd>
                  </div>
                  <div className="str-spec-cell">
                    <dt className="str-label">Freelancer / Seller Party</dt>
                    <dd className="mt-1 text-base font-semibold">{activeDeal.seller}</dd>
                    <dd className="text-xs text-(--s-sec)">
                      Tier:{" "}
                      {users.find((u) => u.displayName.toLowerCase() === activeDeal.seller.toLowerCase())?.tier ??
                        "Verified"}{" "}
                      · Stripe Connect Express
                    </dd>
                  </div>
                </dl>

                {/* 4-Stage Pipeline */}
                <div className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px] font-semibold uppercase">
                  {(["funded", "delivered", "released", "disputed"] as const).map((step) => {
                    const reached =
                      activeDeal.status === step ||
                      (activeDeal.status === "delivered" && step === "funded") ||
                      (activeDeal.status === "released" && (step === "funded" || step === "delivered"));
                    return (
                      <div
                        key={step}
                        className="rounded-full border py-2"
                        style={{
                          borderColor: "var(--s-ink)",
                          background: reached ? STATUS_BADGE[step].bg : "var(--s-bg)",
                          color: reached ? STATUS_BADGE[step].ink : "var(--s-sec)",
                          opacity: reached ? 1 : 0.55,
                        }}
                      >
                        {step}
                      </div>
                    );
                  })}
                </div>

                {activeDeal.evidence && (
                  <div className="mt-4 rounded-[14px] bg-(--s-backing) p-3.5 text-xs font-semibold">
                    <ShieldAlert className="mr-1.5 inline h-4 w-4" /> Dispute Evidence: {activeDeal.evidence}
                  </div>
                )}

                {/* Chronological Buyer <-> Seller Deal History */}
                <div className="mt-6">
                  <h3 className="str-label">
                    How Buyer &amp; Seller Are Dealing ({activeDealMessages.length} Events)
                  </h3>
                  <div
                    className="mt-2.5 max-h-64 space-y-2.5 overflow-y-auto rounded-[14px] p-3.5"
                    style={{ background: "var(--s-bg)", border: "1px dashed var(--s-rule)" }}
                  >
                    {activeDealMessages.map((m, idx) => {
                      const pill = ROLE_PILL[m.senderRole] ?? ROLE_PILL.system;
                      return (
                        <motion.div
                          key={m.id}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.25) }}
                          className="str-surface p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                                style={{ background: pill.bg, color: pill.ink }}
                              >
                                {m.senderRole}
                              </span>
                              <span className="text-xs font-semibold">{m.senderName}</span>
                              <span className="text-[11px] uppercase text-(--s-sec)">· {m.type}</span>
                            </div>
                            <span className="text-[11px] text-(--s-sec)">{m.timestamp}</span>
                          </div>
                          <p className="mt-1.5 text-sm">{m.message}</p>
                        </motion.div>
                      );
                    })}
                    {activeDealMessages.length === 0 && (
                      <p className="text-xs text-(--s-sec)">No interaction messages recorded yet for this milestone.</p>
                    )}
                  </div>

                  {/* Admin Mediation Composer */}
                  <form onSubmit={handleSendMediation} className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      value={mediationText}
                      onChange={(e) => setMediationText(e.target.value)}
                      placeholder="Post official Admin mediation note visible in deal log..."
                      className="str-field flex-1"
                    />
                    <button type="submit" className="str-btn">
                      <Send className="h-3.5 w-3.5" /> Post Mediation Note
                    </button>
                  </form>
                </div>

                {/* Settlement Override Bar */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4" style={{ borderTop: "1px dashed var(--s-rule)" }}>
                  <span className="str-label">Admin Settlement Override</span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        adminResolveDeal(activeDeal, "released", "Admin released escrow payout to Seller via Stripe Connect")
                      }
                      className="str-btn"
                    >
                      <Check className="h-3.5 w-3.5" /> Release Payout to Seller
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        adminResolveDeal(activeDeal, "refunded", "Admin refunded escrowed funds back to Buyer card/bank")
                      }
                      className="str-btn-2"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Refund to Buyer
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        adminResolveDeal(activeDeal, "disputed", "Admin placed hold in Compliance Dispute Review")
                      }
                      className="str-btn-2"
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
          <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
            <div className="str-panel-dark h-fit p-5">
              <p className="str-label text-(--s-cap)!">PostgreSQL / Prisma Tables</p>
              <div className="mt-3 space-y-2">
                {(Object.keys(dbTables) as DbTableName[]).map((t) => {
                  const active = dbTable === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDbTable(t)}
                      className="flex w-full items-center justify-between rounded-[14px] px-3.5 py-2.5 text-left text-xs font-semibold transition-colors"
                      style={{
                        background: active ? "var(--s-lime)" : "rgba(255,255,255,0.06)",
                        color: active ? "var(--s-ink)" : "var(--s-surface)",
                      }}
                    >
                      <span>
                        <span className="block">{t}</span>
                        <span className="text-[10px] opacity-70">{dbTables[t].model}</span>
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px]"
                        style={{
                          background: active ? "var(--s-ink)" : "var(--s-lime)",
                          color: active ? "var(--s-lime)" : "var(--s-ink)",
                        }}
                      >
                        {dbTables[t].rows.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 pt-4" style={{ borderTop: "1px dashed var(--s-rule-dark)" }}>
                <button
                  type="button"
                  onClick={() => {
                    resetPlatformDatabase();
                    syncAll();
                  }}
                  className="str-btn w-full"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Seed Database
                </button>
              </div>
            </div>

            <div className="str-surface min-w-0 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 str-dashed-row">
                <div>
                  <h2 className="str-display text-2xl">
                    TABLE: <code>{dbTable}</code>
                  </h2>
                  <p className="text-xs text-(--s-sec)">
                    Model: {dbTables[dbTable].model} · Showing {activeDbData.length} of {dbTables[dbTable].rows.length} rows
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-(--s-sec)" />
                    <input
                      type="search"
                      value={dbSearch}
                      onChange={(e) => setDbSearch(e.target.value)}
                      placeholder="Query rows..."
                      className="str-field min-h-[38px]! py-1.5! pl-9! text-xs!"
                    />
                  </div>
                  <button type="button" onClick={() => setDbRawJson((v) => !v)} className="str-btn">
                    {dbRawJson ? "Switch to Table View" : "Raw JSON View"}
                  </button>
                </div>
              </div>

              {dbRawJson ? (
                <pre
                  className="mt-4 max-h-[540px] overflow-auto rounded-[14px] p-4 text-xs"
                  style={{ background: "var(--s-ink)", color: "var(--s-lime)" }}
                >
                  {JSON.stringify(activeDbData, null, 2)}
                </pre>
              ) : (
                <div className="mt-4 max-h-[540px] overflow-auto">
                  {activeDbData.length > 0 ? (
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="str-label text-(--s-sec)" style={{ borderBottom: "1px solid var(--s-ink)" }}>
                          {Object.keys(activeDbData[0]).map((col) => (
                            <th key={col} className="py-2.5 pr-4 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {activeDbData.map((row, rIdx) => (
                          <tr key={rIdx} className="str-dashed-row">
                            {Object.keys(activeDbData[0]).map((col) => {
                              const val = row[col];
                              const str = typeof val === "object" ? JSON.stringify(val) : String(val ?? "");
                              return (
                                <td key={col} className="max-w-[260px] truncate py-2.5 pr-4" title={str}>
                                  {str}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="p-4 text-sm text-(--s-sec)">No matching database rows.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: USERS & CATALOG MODERATION */}
        {tab === "users" && (
          <div className="mt-8 space-y-10">
            <div className="str-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 str-dashed-row">
                <div>
                  <h2 className="str-display text-2xl">REGISTERED BUYERS &amp; SELLERS</h2>
                  <p className="text-xs text-(--s-sec)">Manage progressive Stripe Identity tiers and KYC verification states</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, or Stripe ID..."
                    className="str-field min-h-[38px]! w-auto! py-1.5! text-xs!"
                  />
                  {(["all", "buyer", "seller"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setUserRoleFilter(r)}
                      className={userRoleFilter === r ? "str-btn-dark" : "str-btn-2"}
                    >
                      {r.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="str-label text-(--s-sec)" style={{ borderBottom: "1px solid var(--s-ink)" }}>
                      <th className="py-3 pr-4">Account</th>
                      <th className="py-3 pr-4">Role</th>
                      <th className="py-3 pr-4">Stripe ID / Device</th>
                      <th className="py-3 pr-4">Identity Tier</th>
                      <th className="py-3 pr-4">KYC Status</th>
                      <th className="py-3">Last Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => {
                      const pill = ROLE_PILL[u.role] ?? ROLE_PILL.system;
                      return (
                        <tr key={u.id} className="str-dashed-row">
                          <td className="py-3.5 pr-4">
                            <div className="font-semibold">{u.displayName}</div>
                            <div className="text-xs text-(--s-sec)">
                              {u.email} · {u.location}
                            </div>
                          </td>
                          <td className="py-3.5 pr-4">
                            <span
                              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase"
                              style={{ background: pill.bg, color: pill.ink }}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 text-xs">
                            <code className="font-semibold">{u.stripeAccountId}</code>
                            <div className="text-(--s-sec)">{u.deviceId}</div>
                          </td>
                          <td className="py-3.5 pr-4">
                            <select
                              aria-label={`Tier for ${u.displayName}`}
                              value={u.tier}
                              onChange={(e) => handleUpdateUserTier(u.id, e.target.value as PlatformUserRecord["tier"])}
                              className="str-field min-h-[36px]! w-auto! py-1! text-xs font-semibold"
                            >
                              <option value="Basic">Basic</option>
                              <option value="Verified">Verified</option>
                              <option value="Business">Business</option>
                            </select>
                          </td>
                          <td className="py-3.5 pr-4">
                            <select
                              aria-label={`KYC status for ${u.displayName}`}
                              value={u.kycStatus}
                              onChange={(e) =>
                                handleUpdateKycStatus(u.id, e.target.value as PlatformUserRecord["kycStatus"])
                              }
                              className="str-field min-h-[36px]! w-auto! py-1! text-xs font-semibold"
                              style={{
                                background:
                                  u.kycStatus === "Verified"
                                    ? "var(--s-lime)"
                                    : u.kycStatus === "Suspended"
                                      ? "#fecaca"
                                      : "var(--s-backing)",
                              }}
                            >
                              <option value="Verified">Verified</option>
                              <option value="Pending">Pending</option>
                              <option value="Suspended">Suspended</option>
                            </select>
                          </td>
                          <td className="py-3.5 text-xs text-(--s-sec)">{u.lastActiveAt}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Lookbook-Style Marketplace Catalog Grid with STRADE scattered repair spread */}
            <div id="repair">
              <div className="flex items-baseline justify-between pb-3" style={{ borderBottom: "1px solid var(--s-ink)" }}>
                <div>
                  <h2 className="str-display text-2xl sm:text-3xl" data-8b-motion="slab">
                    <span className="ln">MARKETPLACE CATALOG</span>
                    <span className="ln">MODERATION</span>
                  </h2>
                  <p className="mt-1 text-xs text-(--s-sec)">Synchronized services visible across Seller Studio and Buyer Marketplace</p>
                </div>
                <span className="str-badge" data-8b-motion="pop">
                  <Store className="h-3.5 w-3.5" /> {listings.length} Active Listings
                </span>
              </div>

              <div className="rep__cards mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-8b-items>
                {listings.map((item) => (
                  <div key={item.id} className="str-surface flex flex-col justify-between p-3.5">
                    <div>
                      <div className="overflow-hidden rounded-[12px]" data-8b-motion="open" style={{ background: "var(--s-backing)" }}>
                        <img
                          src={item.image.startsWith("data:") ? item.image : withBase(item.image)}
                          alt={item.title}
                          className="aspect-4/3 w-full object-cover"
                        />
                      </div>
                      <h3 className="str-display mt-3.5 px-1 text-xl">{item.title}</h3>
                      <ul className="mt-2.5 px-1 text-xs">
                        <li className="flex justify-between py-1.5" style={{ borderTop: "1px dashed var(--s-rule)" }}>
                          <span className="text-(--s-sec)">Seller</span>
                          <span className="font-semibold">{item.seller}</span>
                        </li>
                        <li className="flex justify-between py-1.5" style={{ borderTop: "1px dashed var(--s-rule)" }}>
                          <span className="text-(--s-sec)">Category / Tier</span>
                          <span className="font-semibold">
                            {item.category} · <ShieldCheck className="inline h-3.5 w-3.5" /> {item.tier}
                          </span>
                        </li>
                        <li className="flex justify-between py-1.5" style={{ borderTop: "1px dashed var(--s-rule)" }}>
                          <span className="text-(--s-sec)">Fixed Escrow Price</span>
                          <span className="font-semibold">{formatMoney(item.usdPrice, "USD", 0)}</span>
                        </li>
                      </ul>
                    </div>

                    <button type="button" onClick={() => handleRemoveListing(item)} className="str-btn-2 mt-4 w-full">
                      <Trash2 className="h-3.5 w-3.5" /> Remove Listing
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* STRADE Dark Wordmark Footer with scene:contact Letter Assembly */}
      <footer
        id="contact"
        className="str-panel-dark mt-12 p-6 sm:p-10"
        style={{ marginInline: "var(--s-gutter)", marginBottom: "24px" }}
      >
        <div className="grid gap-8 sm:grid-cols-2 lg:items-end">
          <div>
            <p className="str-label text-(--s-cap)!">Escrow Pigeon Operations</p>
            <p className="str-wordmark mt-3 text-[clamp(44px,7.2vw,112px)] text-(--s-lime)">
              <WordmarkLetters words={["PIGEON", "OPS"]} />
            </p>
          </div>
          <div className="flex flex-wrap gap-3 sm:justify-end">
            <a href={withBase("/escrow")} className="str-btn-2 border-(--s-cap)! text-white! no-underline">
              Seller Escrow
            </a>
            <a href={withBase("/marketplace")} className="str-btn-2 border-(--s-cap)! text-white! no-underline">
              Seller Studio
            </a>
            <a href={withBase("/client/dashboard")} className="str-btn-2 border-(--s-cap)! text-white! no-underline">
              Client Dashboard
            </a>
            <a href={withBase("/client/marketplace")} className="str-btn-2 border-(--s-cap)! text-white! no-underline">
              Client Marketplace
            </a>
          </div>
        </div>
        <div
          className="mt-8 flex flex-wrap items-center justify-between gap-4 pt-5 text-xs text-(--s-cap)"
          style={{ borderTop: "1px dashed var(--s-rule-dark)" }}
        >
          <span>Centralized Stripe Connect Custody · No Crypto Wallet Required</span>
          <span>PCI SAQ A · GDPR · CCPA Spec Console</span>
        </div>
      </footer>
    </div>
  );
}
