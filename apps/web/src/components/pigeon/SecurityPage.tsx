import { Database, Eye, KeyRound, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageShell } from "./PageShell";
import { Reveal, SectionKicker } from "./ui";

const CONTROLS = [
  {
    title: "Lucia Auth + Argon2id + MFA",
    desc: "Passwords are hashed with Argon2id. Sessions use HTTP-only, SameSite=Strict cookies with automatic rotation, TOTP 2FA, and WebAuthn passkeys.",
    Icon: KeyRound,
    tint: "var(--mint)",
  },
  {
    title: "PCI SAQ A Card Isolation",
    desc: "Zero raw cardholder data touches our Fastify API. All payment capture and escrow holds execute inside Stripe Connect & Stripe Elements.",
    Icon: Lock,
    tint: "var(--butter)",
  },
  {
    title: "PostgreSQL 16 Row-Level Security",
    desc: "Strict RLS policies isolate buyer/seller escrow records, dispute evidence, and audit logs at the database layer.",
    Icon: Database,
    tint: "var(--lilac)",
  },
  {
    title: "STRIDE Threat Model & Fraud Controls",
    desc: "Idempotency keys on BullMQ jobs, Stripe webhook signature verification, rate-limiting, and progressive Stripe Identity KYC/KYB.",
    Icon: ShieldAlert,
    tint: "var(--pink)",
  },
  {
    title: "Real-Time Observability",
    desc: "OpenTelemetry tracing, Sentry error capture, and immutable audit trails for every milestone state change and dispute submission.",
    Icon: Eye,
    tint: "var(--paper)",
  },
  {
    title: "GDPR, CCPA & Agent-of-Payee",
    desc: "Full data export/deletion workflows and regulated agent-of-payee money transmission handling via Stripe Connect.",
    Icon: ShieldCheck,
    tint: "var(--mint)",
  },
];

export default function SecurityPage() {
  return (
    <PageShell>
      <section className="bg-(--paper) px-5 pt-32 pb-24 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionKicker>Security &amp; Threat Model</SectionKicker>
            <h1 className="kt-display mt-5 text-[clamp(2.8rem,6.5vw,5.2rem)] leading-[0.9]">
              Defense in depth.
              <br />
              Built for real money.
            </h1>
            <p className="mt-4 max-w-2xl text-lg font-medium opacity-80">
              Escrow Pigeon combines regulated Stripe Connect custody with hardened session security, database-level isolation, and full STRIDE threat mitigation.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {CONTROLS.map((c) => {
              const Icon = c.Icon;
              return (
                <div key={c.title} className="kt-sticker rounded-[28px] p-6" style={{ background: c.tint }}>
                  <span className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-(--ink) bg-(--paper)">
                    <Icon className="h-6 w-6" strokeWidth={2.5} />
                  </span>
                  <h2 className="kt-display mt-4 text-2xl leading-tight">{c.title}</h2>
                  <p className="mt-2 text-sm leading-snug font-semibold opacity-85">{c.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </PageShell>
  );
}
