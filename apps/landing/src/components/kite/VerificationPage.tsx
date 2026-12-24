import { useState } from "react";
import { Building2, Check, FileCheck2, Globe, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { PageShell } from "./PageShell";
import { Reveal, SectionKicker } from "./ui";
import { getBuyerUser, getSessionUser, logPlatformEvent, upsertPlatformUser, withBase } from "./data";

const TIERS = [
  {
    id: "basic",
    name: "Basic",
    limit: "Up to $2,500 / escrow",
    badge: "var(--paper)",
    Icon: UserCheck,
    requirements: ["Verified email & phone", "Basic Stripe Connect onboarding", "USD, EUR, GBP & INR support"],
  },
  {
    id: "verified",
    name: "Verified",
    limit: "Up to $25,000 / escrow",
    badge: "var(--mint)",
    Icon: ShieldCheck,
    requirements: ["Government ID + selfie via Stripe Identity", "Verified badge in Marketplace", "Priority dispute adjudication"],
  },
  {
    id: "business",
    name: "Business",
    limit: "Unlimited milestone volume",
    badge: "var(--lilac)",
    Icon: Building2,
    requirements: ["KYB entity & beneficial owner check", "Multi-seat agency workspace", "Full chargeback representation"],
  },
] as const;

const COMPLIANCE = [
  {
    title: "PCI SAQ A",
    desc: "Card data never touches Escrow Pigeon servers. Stripe Elements & Connect handle all sensitive payment fields.",
    Icon: Lock,
    tint: "var(--butter)",
  },
  {
    title: "Stripe Identity",
    desc: "Progressive biometric & document verification with zero manual spreadsheet reviews.",
    Icon: FileCheck2,
    tint: "var(--mint)",
  },
  {
    title: "GDPR & CCPA",
    desc: "Data export, deletion requests, and strict row-level security (RLS) baked into PostgreSQL 16.",
    Icon: Globe,
    tint: "var(--lilac)",
  },
];

export default function VerificationPage() {
  const [activeTier, setActiveTier] = useState<"basic" | "verified" | "business">("basic");
  const [upgraded, setUpgraded] = useState(false);

  return (
    <PageShell>
      <section className="bg-(--paper) px-5 pt-32 pb-24 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionKicker>Identity &amp; Compliance</SectionKicker>
            <h1 className="kt-display mt-5 text-[clamp(2.8rem,6.5vw,5.2rem)] leading-[0.9]">
              Progressive trust.
              <br />
              Stripe Identity inside.
            </h1>
            <p className="mt-4 max-w-xl text-lg font-medium opacity-80">
              Start transacting in minutes at Basic, then unlock higher limits, Marketplace trust badges, and Business KYB without ever touching a crypto wallet.
            </p>
          </Reveal>

          {/* Interactive Tier Cards */}
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {TIERS.map((tier, idx) => {
              const Icon = tier.Icon;
              const isCurrent = activeTier === tier.id;
              return (
                <div
                  key={tier.id}
                  className={`kt-sticker flex flex-col justify-between rounded-[30px] p-6 transition-transform ${
                    isCurrent ? "-translate-y-1 ring-4 ring-(--tang)" : ""
                  }`}
                  style={{ background: tier.badge }}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-full border-2 border-(--ink) bg-(--paper) px-3 py-1 text-xs font-black uppercase">
                        Tier {idx + 1}
                      </span>
                      <Icon className="h-7 w-7" strokeWidth={2.5} />
                    </div>
                    <h2 className="kt-display mt-4 text-4xl leading-none">{tier.name}</h2>
                    <p className="mt-2 font-extrabold opacity-80">{tier.limit}</p>

                    <ul className="mt-5 space-y-2.5 border-t-2 border-dashed border-(--ink)/20 pt-4">
                      {tier.requirements.map((req) => (
                        <li key={req} className="flex items-start gap-2 text-sm font-bold">
                          <Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} />
                          {req}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTier(tier.id);
                      setUpgraded(true);
                      const seller = getSessionUser();
                      const buyer = getBuyerUser();
                      const active = seller ?? buyer;
                      if (active) {
                        upsertPlatformUser({
                          email: active.email,
                          role: active.role ?? (seller ? "seller" : "buyer"),
                          tier: tier.name as "Basic" | "Verified" | "Business",
                        });
                      }
                      logPlatformEvent({
                        actorRole: active?.role === "buyer" ? "buyer" : "seller",
                        actorName: active ? active.email.split("@")[0] : "Guest User",
                        action: "KYC_TIER_UPGRADED",
                        targetId: tier.name,
                        summary: `Initiated Stripe Identity verification for ${tier.name} tier`,
                      });
                    }}
                    className={`kt-btn mt-6 w-full rounded-full px-5 py-3 text-sm font-extrabold ${
                      isCurrent ? "bg-(--ink) text-(--paper)" : "bg-(--paper)"
                    }`}
                  >
                    {isCurrent ? "Selected Tier" : `Upgrade to ${tier.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          {upgraded && (
            <div className="kt-sticker-sm mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[22px] bg-(--butter) px-6 py-4">
              <p className="font-black">
                Stripe Identity flow ready for <span className="uppercase">{activeTier}</span> tier.
              </p>
              <a href={withBase("/escrow")} className="kt-btn rounded-full bg-(--ink) px-5 py-2 text-sm font-extrabold text-(--paper)">
                Continue to Escrow Workspace
              </a>
            </div>
          )}

          {/* Compliance Architecture */}
          <div className="mt-16">
            <h2 className="kt-display text-4xl">Compliance &amp; Regulatory Readiness</h2>
            <p className="mt-2 max-w-2xl font-medium opacity-75">
              Built on an agent-of-payee MTL model via Stripe Connect so freelancers and agencies stay protected across USD, EUR, and GBP.
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {COMPLIANCE.map((c) => {
                const Icon = c.Icon;
                return (
                  <div key={c.title} className="kt-sticker-sm rounded-[24px] p-6" style={{ background: c.tint }}>
                    <Icon className="h-7 w-7" strokeWidth={2.5} />
                    <h3 className="kt-display mt-3 text-2xl">{c.title}</h3>
                    <p className="mt-2 text-sm leading-snug font-semibold opacity-85">{c.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
