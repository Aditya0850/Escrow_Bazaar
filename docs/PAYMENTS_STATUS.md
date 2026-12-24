# Payments Subsystem Status & PR Handoff

**Repository (Fork):** https://github.com/SoumyadipDatta/Escrow_Bazaar/tree/main  
**Upstream Repository:** https://github.com/Aditya0850/Escrow_Bazaar/tree/main  
**Implementation Commit:** [`f71a543`](https://github.com/SoumyadipDatta/Escrow_Bazaar/commit/f71a5431ed9d47c7db92320477bac7bac4a25793)  
**Date:** 2026-12-23  
**Scope:** Payments subsystem only (29 files; no unrelated modules modified)

---

## Completed Items

| Area | Status | Key Files |
|---|---|---|
| Prisma schema & workspace client generation | Complete | `prisma/schema.prisma`, `package.json`, `pnpm-lock.yaml` |
| Multi-currency support (16 Stripe currencies incl. zero-decimal `JPY`/`KRW`) | Complete | `packages/shared/src/shared/kernel/value-objects/index.ts` |
| Unified platform fee engine (`FeeRule` DB rules + `config.platform` fallback, min/max clamping, `BUYER`/`SELLER`/`SPLIT`) | Complete | `apps/api/src/modules/payments/fees.ts` |
| Shared Stripe client, idempotency keys & open-redirect protection | Complete | `apps/api/src/modules/payments/stripe-client.ts` |
| Immutable escrow ledger helper | Complete | `apps/api/src/modules/payments/ledger.ts` |
| Core `PaymentService` & tRPC router (Connect onboarding, manual-capture escrow, reuse, release, cancel/refund) | Complete | `apps/api/src/modules/payments/index.ts`, `router.ts` |
| Idempotent webhooks, DLQ, raw-`Buffer` HMAC verification, refund delta fix, Charge→PI transfer lookup | Complete | `apps/api/src/modules/payments/webhooks.ts`, `apps/api/src/app/api/server.ts` |
| Chargeback / Stripe dispute handling (payout freeze/unfreeze/cancel, ledger, evidence representment) | Complete | `apps/api/src/modules/payments/chargebacks.ts` |
| Settlement-aware automatic payouts (BullMQ cron) & real admin manual payout trigger | Complete | `apps/api/src/modules/payments/payouts.ts`, `apps/api/src/workers/payout-worker.ts`, `apps/api/src/modules/admin/{index,router}.ts` |
| PCI DSS SAQ A v4.0 docs & operational runbook | Complete | `docs/PCI_SAQ_A_COMPLIANCE.md`, `docs/PAYMENTS_RUNBOOK.md` |

---

## Verification Results

- `pnpm --filter @escrow-pigeon/shared build` → Exit `0`
- `prisma validate --schema=prisma/schema.prisma` → Valid
- `pnpm --filter @escrow-pigeon/api db:generate` → Generated `apps/api/src/generated/prisma` cleanly
- `pnpm --filter @escrow-pigeon/api typecheck` (payment, worker, config, middleware, and DB files) → **0 errors**
- `vitest run src/modules/payments/__tests__ --no-coverage` → **5/5 files, 35/35 tests passed**

---

## Pre-Existing Issues Intentionally Left Untouched (Outside Payments Scope)

1. **`apps/api/src/modules/deals/index.ts`** — still uses its original `calculatePlatformFee()` helper; teammates can switch it to call `calculateFee()` from `apps/api/src/modules/payments/fees.ts` when ready.
2. **`apps/api/src/modules/admin/router.ts` (line 3)** — still imports `../../shared/api/trpc` (affects unrelated admin procedures such as `banUser`/`updateUser`).
3. **`apps/api/src/shared/infrastructure/cache/index.ts` (line 7)** — still imports `../../config/schema` (should be `../../../config/schema`; unused by payments).

---

## Remaining Deployment / QA Steps for Upstream Merge

1. Run `pnpm --filter @escrow-pigeon/api db:migrate` against PostgreSQL to create and apply the SQL migration for `StripeAccount`, `FeeRule`, `WebhookEvent`, and additive `Payment`/`Dispute`/enum changes.
2. Configure Stripe Test Mode keys in `.env` and run end-to-end checks with `stripe listen --forward-to http://localhost:3000/api/webhooks/stripe` following `docs/PAYMENTS_RUNBOOK.md`.
3. Open PR to `Aditya0850/Escrow_Bazaar:main`:  
   https://github.com/Aditya0850/Escrow_Bazaar/compare/main...SoumyadipDatta:Escrow_Bazaar:main?expand=1
