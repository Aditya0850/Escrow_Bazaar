import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { KiteMark, KiteStyles } from "./ui";
import { withBase } from "./data";
import { Nav } from "./Nav";

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="kt-root relative flex min-h-screen flex-col overflow-x-clip">
        <KiteStyles />
        <Nav />
        <main className="flex-1">{children}</main>
        <footer className="border-t-2 border-(--ink)/15 bg-(--paper) px-5 py-5 text-xs font-bold opacity-75 sm:px-8 lg:px-12">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <KiteMark className="h-4 w-4" /> © 2026 Escrow Pigeon · Stripe Connect &amp; PCI SAQ A
            </span>
            <div className="flex gap-4">
              <a href={withBase("/security")} className="hover:underline">Security</a>
              <a href={withBase("/verification")} className="hover:underline">Compliance</a>
              <a href={withBase("/")} className="hover:underline">Home</a>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
