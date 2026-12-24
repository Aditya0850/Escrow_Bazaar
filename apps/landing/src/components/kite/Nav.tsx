import { useEffect, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { Menu, X } from "lucide-react";
import { EASE_OUT, NAV_LINKS, clearSessionUser, getSessionUser, withBase, type SessionUser } from "./data";
import { KiteMark, Magnetic } from "./ui";

export function Nav() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  useEffect(() => {
    setUser(getSessionUser());
  }, []);
  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 40));

  return (
    <motion.header
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.1 }}
      className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5"
    >
      <nav
        aria-label="Main"
        className={`mx-auto flex max-w-6xl items-center justify-between rounded-[22px] px-3 py-2.5 transition-[background-color,box-shadow,border-color] duration-300 sm:px-4 ${
          scrolled || mobileOpen ? "kt-sticker bg-(--paper)" : "border-[2.5px] border-transparent"
        }`}
      >
        <a href={withBase("/")} className="group flex items-center gap-2" aria-label="Escrow Pigeon home">
          <KiteMark className="h-8 w-8 transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-[-14deg]" />
          <span className="kt-display text-[1.5rem] leading-none">escrow pigeon</span>
        </a>

        <ul className="hidden items-center gap-1 md:flex" onPointerLeave={() => setHovered(null)}>
          {NAV_LINKS.map((link) => (
            <li key={link.href} className="relative">
              {hovered === link.href && (
                <motion.span
                  layoutId="kt-nav-hover"
                  className="absolute inset-0 rounded-full border-2 border-(--ink) bg-(--butter)"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <a
                href={link.href}
                onPointerEnter={() => setHovered(link.href)}
                className="relative block whitespace-nowrap rounded-full px-3.5 py-2 text-[14px] font-bold"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

          <div className="flex items-center gap-2">
          {user ? (
            <button
              type="button"
              onClick={() => {
                clearSessionUser();
                setUser(null);
              }}
              className="hidden rounded-full border-2 border-(--ink) bg-(--mint) px-3.5 py-1.5 text-[13px] font-extrabold sm:block"
              title={`Signed in as ${user.email} — click to log out`}
            >
              {user.email.split("@")[0]} · Log out
            </button>
          ) : (
            <>
              <a href={withBase("/client/login")} className="hidden rounded-full border-2 border-(--ink) bg-(--butter) px-3.5 py-1.5 text-[13px] font-extrabold hover:bg-(--mint) lg:block">
                Client Login
              </a>
              <a href={withBase("/login")} className="hidden rounded-full px-3.5 py-2 text-[14px] font-bold underline-offset-4 hover:underline sm:block">
                Escrow Login
              </a>
            </>
          )}
          <Magnetic>
            <a href={withBase("/escrow")} className="kt-btn rounded-full bg-(--ink) px-5 py-2.5 text-[15px] font-extrabold text-(--paper)">
              Start Escrow
            </a>
          </Magnetic>
          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((o) => !o)}
            className="grid h-10 w-10 place-items-center rounded-full border-2 border-(--ink) bg-(--paper) md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="kt-sticker mx-auto mt-2 max-w-6xl rounded-[22px] bg-(--paper) p-4 md:hidden"
          >
            <ul className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-xl px-4 py-2.5 text-base font-extrabold hover:bg-(--butter)"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={withBase("/login")}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-xl px-4 py-2.5 text-base font-extrabold hover:bg-(--butter)"
                >
                  Escrow / Seller Log in
                </a>
              </li>
              <li>
                <a
                  href={withBase("/client/login")}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-xl px-4 py-2.5 text-base font-extrabold hover:bg-(--mint)"
                >
                  Client / Buyer Log in
                </a>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
