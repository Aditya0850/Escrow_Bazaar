import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Cloud, Menu, Plane, ShieldCheck, X } from "lucide-react";
import { clearBuyerUser, getBuyerUser, withBase, type SessionUser } from "../kite/data";

export function BuyerStyles() {
  return (
    <style>{`
@import url('https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400;500;600;700&family=Playpen+Sans:wght@700;800&family=Playwrite+US+Modern:wght@400&display=swap');
.bp-root {
  --bp-bg: #e6e6e2;
  --bp-ink: #121212;
  --bp-sec: #4a4a46;
  --bp-cobalt: #2b48e0;
  --bp-yellow: #f8cc2e;
  --bp-orange: #f25c1f;
  --bp-surface: #ffffff;
  --bp-grey: #d2d2cc;
  font-family: 'Host Grotesk', Arial, sans-serif;
  background-color: var(--bp-bg);
  background-image:
    linear-gradient(to right, rgba(18, 18, 18, 0.06) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(18, 18, 18, 0.06) 1px, transparent 1px);
  background-size: 64px 64px;
  color: var(--bp-ink);
  -webkit-font-smoothing: antialiased;
}
.bp-display {
  font-family: 'Playpen Sans', Arial, sans-serif;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: -0.01em;
  line-height: 0.92;
}
.bp-script {
  font-family: 'Playwrite US Modern', cursive;
  font-weight: 400;
}
.bp-label {
  font-family: 'Host Grotesk', Arial, sans-serif;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--bp-sec);
}
.bp-btn {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 24px;
  border: 2px solid var(--bp-ink);
  border-radius: 999px;
  background: var(--bp-ink);
  color: var(--bp-surface);
  font-family: 'Host Grotesk', Arial, sans-serif;
  font-size: 15px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  cursor: pointer;
  transition: color .3s, transform .2s;
}
.bp-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--bp-yellow);
  border-radius: 999px;
  transform: translateX(100%);
  transition: transform .35s cubic-bezier(.22,1,.36,1);
}
.bp-btn:hover { color: var(--bp-ink); transform: translateY(-2px); }
.bp-btn:hover::before { transform: translateX(0); }
.bp-btn-outline {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 20px;
  border: 2px solid var(--bp-ink);
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-ink);
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  cursor: pointer;
  transition: background-color .25s, transform .2s;
}
.bp-btn-outline:hover { background: var(--bp-yellow); transform: translateY(-2px); }
.bp-card {
  background: var(--bp-surface);
  color: var(--bp-ink);
  border: 2px solid var(--bp-ink);
  border-radius: 16px;
}
.bp-tape {
  background: var(--bp-surface);
  color: var(--bp-ink);
  border: 1.5px solid var(--bp-ink);
  box-shadow: 0 10px 24px -16px rgba(18, 18, 18, 0.35);
  clip-path: polygon(1% 0%, 99% 2%, 100% 97%, 0% 99%);
}
.bp-panel-cobalt {
  background: var(--bp-cobalt);
  color: var(--bp-surface);
  border: 2px solid var(--bp-ink);
  border-radius: 26px;
}
.bp-panel-dark {
  background: var(--bp-ink);
  color: var(--bp-surface);
  border-radius: 26px;
}
.bp-field {
  display: block;
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border: 2px solid var(--bp-ink);
  border-radius: 16px;
  background: var(--bp-surface);
  color: var(--bp-ink);
  font-size: 15px;
  font-weight: 500;
}
.bp-field:focus-visible {
  outline: 3px solid var(--bp-cobalt);
  outline-offset: 2px;
}
.bp-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 0 12px;
  border: 1.5px solid var(--bp-ink);
  border-radius: 999px;
  background: var(--bp-yellow);
  color: var(--bp-ink);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.bp-dashed-t { border-top: 1.5px dashed rgba(18, 18, 18, 0.25); }
.bp-dashed-b { border-bottom: 1.5px dashed rgba(18, 18, 18, 0.25); }
@keyframes bp-contrail {
  to { stroke-dashoffset: -48; }
}
.bp-contrail {
  animation: bp-contrail 1.4s linear infinite;
}
`}</style>
  );
}

/** Illustrated cargo plane SVG flying across the sky corridor. */
function CargoPlaneSvg({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 56" className={className} aria-hidden="true">
      {/* Tail fin */}
      <path d="M16 26 L6 8 L24 8 L32 24 Z" fill="#f25c1f" stroke="#121212" strokeWidth="2.5" strokeLinejoin="round" />
      {/* Fuselage */}
      <path
        d="M14 26 C 14 20, 34 18, 76 18 C 98 18, 112 24, 116 30 C 110 36, 94 38, 70 38 L 20 36 C 14 35, 14 30, 14 26 Z"
        fill="#f8cc2e"
        stroke="#121212"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Cockpit window */}
      <path d="M88 21 L102 24 L98 29 L86 27 Z" fill="#2b48e0" stroke="#121212" strokeWidth="2" strokeLinejoin="round" />
      {/* Wing */}
      <path d="M46 28 L68 28 L52 48 L36 48 Z" fill="#ffffff" stroke="#121212" strokeWidth="2.5" strokeLinejoin="round" />
      {/* Cargo hatch */}
      <rect x="44" y="21" width="22" height="5" rx="2" fill="#2b48e0" stroke="#121212" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Continuous in-flight sky corridor with animated cargo plane, moving contrail,
 * drifting clouds, and a "Replay Flight Drop" trigger.
 */
export function FlightSkyBanner({
  routeLabel,
  replayKey = 0,
  onReplay,
}: {
  routeLabel: string;
  replayKey?: number;
  onReplay?: () => void;
}) {
  return (
    <div className="relative overflow-hidden border-b-2 border-(--bp-ink) bg-(--bp-surface) px-4 py-3 sm:px-8 lg:px-12">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
        <div className="relative flex flex-1 items-center gap-3 overflow-hidden">
          <span className="bp-badge shrink-0 bg-(--bp-cobalt)! text-(--bp-surface)!">
            <motion.span
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.2, repeat: Infinity }}
              className="h-2 w-2 rounded-full bg-(--bp-yellow)"
            />
            In-Flight
          </span>

          {/* Continuous sky corridor with drifting clouds & cruising cargo plane */}
          <div className="relative hidden h-10 min-w-[180px] flex-1 items-center overflow-hidden sm:flex">
            {/* Drifting clouds */}
            <motion.div
              animate={{ x: ["110%", "-20%"] }}
              transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
              className="pointer-events-none absolute top-0.5 text-(--bp-sec)/25"
            >
              <Cloud className="h-5 w-5 fill-(--bp-bg)" />
            </motion.div>
            <motion.div
              animate={{ x: ["120%", "-20%"] }}
              transition={{ duration: 19, repeat: Infinity, ease: "linear", delay: 4 }}
              className="pointer-events-none absolute bottom-0 text-(--bp-sec)/20"
            >
              <Cloud className="h-4 w-4 fill-(--bp-bg)" />
            </motion.div>

            {/* Contrail */}
            <svg viewBox="0 0 600 32" preserveAspectRatio="none" className="h-8 w-full" aria-hidden="true">
              <path
                d="M 0 20 Q 150 6, 300 18 T 600 12"
                fill="none"
                stroke="#121212"
                strokeWidth="2"
                strokeDasharray="8 8"
                opacity="0.45"
                className="bp-contrail"
              />
            </svg>

            {/* Continuously cruising cargo plane */}
            <motion.div
              key={`plane-${replayKey}`}
              animate={{
                left: ["-10%", "84%"],
                y: [5, -5, 4, -4, 3],
                rotate: [-5, 3, -4, 2, -2],
              }}
              transition={{
                left: { duration: 7.5, repeat: Infinity, ease: "linear" },
                y: { duration: 3.2, repeat: Infinity, ease: "easeInOut" },
                rotate: { duration: 3.2, repeat: Infinity, ease: "easeInOut" },
              }}
              className="pointer-events-none absolute top-0.5 flex items-center gap-1"
            >
              <CargoPlaneSvg className="h-8 w-16" />
            </motion.div>
          </div>

          <span className="hidden truncate text-xs font-bold text-(--bp-sec) lg:inline">{routeLabel}</span>
        </div>

        {onReplay && (
          <button
            type="button"
            onClick={onReplay}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-(--bp-ink) bg-(--bp-yellow) px-4 py-1.5 text-xs font-black uppercase transition-transform hover:-translate-y-0.5 hover:bg-(--bp-orange) hover:text-white"
          >
            <Plane className="h-3.5 w-3.5" /> Replay Flight Drop
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Dramatic parachute / airplane airdrop entrance: drops down from high altitude
 * with sway & spring bounce, and lifts on hover.
 */
export function AirdropSection({
  children,
  delay = 0,
  tilt = 0,
  replayKey = 0,
  onScroll = false,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  tilt?: number;
  replayKey?: number;
  onScroll?: boolean;
  className?: string;
}) {
  const initialState = { opacity: 0, y: -220, x: -70, scale: 0.62, rotate: tilt - 12 };
  const landedState = { opacity: 1, y: 0, x: 0, scale: 1, rotate: tilt };

  if (onScroll) {
    return (
      <motion.div
        key={replayKey}
        initial={initialState}
        whileInView={landedState}
        viewport={{ once: true, amount: 0.15 }}
        whileHover={{ y: -8, rotate: 0, scale: 1.015 }}
        transition={{ type: "spring", stiffness: 95, damping: 13, mass: 0.9, delay }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      key={replayKey}
      initial={initialState}
      animate={landedState}
      transition={{ type: "spring", stiffness: 95, damping: 13, mass: 0.9, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function BuyerShell({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setUser(getBuyerUser());
  }, []);

  return (
    <div className="bp-root flex min-h-screen flex-col overflow-x-clip">
      <BuyerStyles />

      <header className="sticky top-0 z-40 border-b-2 border-(--bp-ink) bg-(--bp-bg)/92 backdrop-blur-xs">
        <nav
          aria-label="Buyer Portal"
          className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12"
        >
          <a href={withBase("/client/dashboard")} className="flex items-center gap-2.5 no-underline">
            <span className="bp-display -rotate-2 text-2xl sm:text-[28px]">PIGEON</span>
            <span className="bp-badge rotate-1">Client Flight</span>
          </a>

          <div className="hidden items-center gap-5 text-[15px] font-semibold md:flex lg:gap-7">
            <a href={withBase("/client/dashboard")} className="whitespace-nowrap hover:underline underline-offset-4">
              Buyer Dashboard
            </a>
            <a href={withBase("/client/marketplace")} className="whitespace-nowrap hover:underline underline-offset-4">
              Marketplace
            </a>
            <a href={withBase("/escrow")} className="inline-flex items-center gap-1 whitespace-nowrap text-(--bp-sec) hover:text-(--bp-ink)">
              Seller / Escrow Portal <ArrowUpRight className="h-4 w-4 shrink-0" />
            </a>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  clearBuyerUser();
                  setUser(null);
                  window.location.reload();
                }}
                className="bp-btn-outline"
                title={`Signed in as ${user.email} — click to log out`}
              >
                {user.email.split("@")[0]} · Log out
              </button>
            ) : (
              <a href={withBase("/client/login")} className="bp-btn no-underline">
                Client Login
              </a>
            )}
            <button
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((v) => !v)}
              className="grid h-11 w-11 place-items-center rounded-full border-2 border-(--bp-ink) bg-(--bp-yellow) md:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </nav>

        {menuOpen && (
          <div className="fixed inset-x-0 top-[72px] z-50 border-b-2 border-(--bp-ink) bg-(--bp-cobalt) p-6 text-white md:hidden">
            <div className="flex flex-col gap-3">
              <a href={withBase("/client/dashboard")} className="bp-display text-3xl text-white">
                Buyer Dashboard
              </a>
              <a href={withBase("/client/marketplace")} className="bp-display text-3xl text-white">
                Marketplace
              </a>
              <a href={withBase("/client/login")} className="bp-display text-3xl text-(--bp-yellow)">
                Client Login
              </a>
              <a href={withBase("/escrow")} className="mt-2 text-sm font-bold underline">
                Switch to Seller / Escrow Portal →
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mx-auto mt-12 w-full max-w-[1440px] px-4 pb-6 sm:px-8 lg:px-12">
        <div className="bp-panel-dark p-6 sm:p-10">
          <div className="grid gap-8 md:grid-cols-[1.2fr_1fr]">
            <div>
              <span className="bp-badge">
                <ShieldCheck className="h-3.5 w-3.5" /> In-Flight Escrow Protection
              </span>
              <h2 className="bp-display mt-4 -rotate-1 text-3xl sm:text-5xl">
                Pay on landing.
                <br />
                Never before.
              </h2>
              <p className="mt-3 max-w-md text-sm text-white/70">
                Your milestone funds stay inside regulated Stripe Connect custody throughout delivery until you inspect and clear payout.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-6 text-sm">
              <div>
                <p className="bp-label text-white/50!">Buyer Portal</p>
                <ul className="mt-3 space-y-2 text-white">
                  <li><a href={withBase("/client/dashboard")} className="hover:text-(--bp-yellow)">Buyer Dashboard</a></li>
                  <li><a href={withBase("/client/marketplace")} className="hover:text-(--bp-yellow)">Buyer Marketplace</a></li>
                  <li><a href={withBase("/client/login")} className="hover:text-(--bp-yellow)">Client Login</a></li>
                </ul>
              </div>
              <div>
                <p className="bp-label text-white/50!">Seller &amp; Trust</p>
                <ul className="mt-3 space-y-2 text-white">
                  <li><a href={withBase("/login")} className="hover:text-(--bp-yellow)">Escrow / Seller Login</a></li>
                  <li><a href={withBase("/escrow")} className="hover:text-(--bp-yellow)">Seller Dashboard</a></li>
                  <li><a href={withBase("/security")} className="hover:text-(--bp-yellow)">Security &amp; SAQ A</a></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5 text-xs text-white/60">
            <span>© 2026 Escrow Pigeon · Client In-Flight Protection</span>
            <span>USD · EUR · GBP · INR · PCI SAQ A</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
