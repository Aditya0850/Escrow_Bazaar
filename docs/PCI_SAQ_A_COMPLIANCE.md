# PCI DSS SAQ A Compliance Documentation — Escrow Pigeon

**Version:** 1.0  
**Scope:** Payment Processing Subsystem (`apps/api/src/modules/payments/`)  
**Target Validation Level:** PCI DSS v4.0 Self-Assessment Questionnaire A (**SAQ A**)  
**Last Updated:** 2026-12-23

---

## 1. Executive Summary

Escrow Pigeon qualifies for **PCI DSS SAQ A** because **zero cardholder data (PAN, CVV/CVC, PIN, or magnetic-stripe track data)** is ever collected, transmitted, processed, or stored by Escrow Pigeon servers, databases, or logs.

All card entry, tokenization, and Strong Customer Authentication (3DS/SCA) are fully outsourced to **Stripe** (a PCI DSS Level 1 Service Provider) via **Stripe Elements / Stripe-hosted pages**.

---

## 2. Cardholder Data Flow Boundary

```text
[Buyer Browser]
    │  (1) Card PAN/CVC typed directly into Stripe-hosted iframe (js.stripe.com)
    ▼
[Stripe PCI Level 1 Vault (api.stripe.com)]
    │  (2) Returns opaque token: PaymentMethod ID (pm_xxx) / PaymentIntent client_secret
    ▼
[Escrow Pigeon API (Fastify + tRPC)]
    │  (3) Handles ONLY opaque IDs: pi_xxx, pm_xxx, ch_xxx, tr_xxx, po_xxx, dp_xxx
    │  (4) Stores NO PAN, NO CVV, NO full expiry, NO cardholder track data
    ▼
[PostgreSQL (payments, payouts, ledger_entries, webhook_events)]
```

---

## 3. SAQ A v4.0 Eligibility Checklist

| Criterion | Status | Evidence / Implementation |
|---|---|---|
| Platform accepts only card-not-present (CNP) e-commerce payments | ✅ Met | Card-present hardware is not supported. |
| All payment-account data processing is outsourced to PCI DSS validated TPSP | ✅ Met | Stripe Connect (`stripe` SDK v17, API `2025-02-24.acacia`). |
| Platform does not electronically store, process, or transmit account data | ✅ Met | `prisma/schema.prisma` contains zero PAN/CVV/track columns. |
| Payment pages/elements are delivered directly by Stripe iframe | ✅ Met | Client uses Stripe Elements; API accepts only `pm_*` / `pi_*` tokens. |
| Webhook payloads are cryptographically verified | ✅ Met | Encapsulated raw-`Buffer` parser on `/api/webhooks/stripe` + `stripe.webhooks.constructEvent()`. |
| No PAN/secrets logged to stdout/errors | ✅ Met | Payment errors log message/code only; webhook secrets loaded via Zod-validated env config. |
| TPSP compliance verified annually | ⏳ Ops action | Retain current Stripe Attestation of Compliance (AoC) annually. |

---

## 4. Technical & Security Controls

### 4.1 Transport & Headers
- **TLS 1.2+** enforced in production with HSTS (`maxAge: 31536000; includeSubDomains; preload`) via `@fastify/helmet`.
- **Content Security Policy (CSP):** For the web frontend serving Stripe Elements, allow only:
  - `script-src 'self' https://js.stripe.com`
  - `frame-src 'self' https://js.stripe.com https://hooks.stripe.com`
  - `connect-src 'self' https://api.stripe.com`
- **No wildcard CORS** with credentials; strict origin allowlist configured in `server.ts`.

### 4.2 API & Webhook Hardening
- **Rate Limiting:** Dedicated stricter limit on `/api/trpc/payments.*` (`5 req/min` default via `RATE_LIMIT_PAYMENT_MAX`).
- **Idempotency:** Every mutating Stripe API call uses a deterministic SHA-256 `idempotencyKey` (`ep_*`). Every incoming Stripe webhook is deduplicated via `WebhookEvent.eventId` (`UNIQUE`).
- **Open-Redirect Protection:** `isSafeRedirectUrl()` enforces that Connect onboarding `refreshUrl` and `returnUrl` match `config.appUrl`'s origin.
- **Role & Ownership Enforcement:** All payment mutations verify caller identity (`buyerId`/`sellerId` ownership or `adminProcedure`).
- **Input Validation:** Zod enforces UUID IDs, supported ISO-4217 currencies, integer amounts, and `pi_`/`pm_` prefixes.
- **Auditability:** Immutable `LedgerEntry` records track fees, refunds, chargebacks, adjustments, and payouts; `AuditLog` captures manual admin actions and Radar early fraud warnings.

### 4.3 PCI DSS v4.0 Client-Side Script Requirements (Req 6.4.3 & 11.6.1)
Before production go-live, the deployment owner must:
1. Maintain an inventory and business justification for every script loaded on checkout pages (strictly `js.stripe.com` + app bundle).
2. Enable CSP reporting (`report-uri` / `report-to`) and change-detection monitoring on the checkout HTML/headers (at least every 7 days).
3. Restrict Stripe API keys using **Restricted Keys** in production (least privilege) and rotate secrets immediately upon personnel change or suspected exposure.

---

## 5. Shared Responsibility Matrix

| Control Area | Stripe (TPSP) | Escrow Pigeon (Platform) |
|---|---|---|
| Card vaulting, PAN encryption, tokenization | ✅ Responsible | N/A (out of scope) |
| 3DS / SCA authentication UI | ✅ Responsible | Trigger via Elements / `confirmPayment` |
| Seller KYC / KYB & sanctions screening | ✅ Responsible (Connect Express/Standard) | Track `charges_enabled`, `payouts_enabled`, `requirements` |
| Webhook signature verification & idempotency | Signs events | ✅ Responsible (`constructEvent` + `WebhookEvent`) |
| Escrow release/refund/chargeback state & ledger | Executes money movement | ✅ Responsible (`PaymentService`, `LedgerEntry`) |
| Production secret storage & key rotation | Provides keys | ✅ Responsible (KMS / Secrets Manager) |
| Annual SAQ A signing & AoC archive | Provides Stripe AoC | ✅ Responsible (Merchant/Client officer) |

---

## 6. Incident Response Checklist (Payment Security)

1. Immediately rotate `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in Stripe Dashboard and deployment secrets.
2. Freeze affected seller payouts (`Payout.state = 'FROZEN'`) and review `AuditLog` for `RADAR_EARLY_FRAUD_WARNING` or anomalous `MANUAL_PAYOUT` events.
3. Inspect `WebhookEvent` rows in `DEAD_LETTER` or `FAILED` status.
4. Reconcile `LedgerEntry` totals per deal against Stripe Balance Transactions report.
5. Notify affected parties and legal/compliance contact within regulatory windows (e.g., 72h GDPR if PII impacted).
