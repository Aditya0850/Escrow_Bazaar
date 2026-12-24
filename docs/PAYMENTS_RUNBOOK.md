# Payments Operational Runbook — `Escrow_Bazaar`

This runbook covers local setup, Stripe CLI testing, worker operations, webhook replay, and reconciliation for `apps/api/src/modules/payments/`.

---

## 1. Environment Variables

Copy `.env.example` to `.env` and fill in your Stripe Test Mode values:

```env
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
STRIPE_API_VERSION="2025-02-24.acacia"

PLATFORM_FEE_PERCENT="4.0"
PLATFORM_FIXED_FEE_CENTS="30"
PLATFORM_MIN_FEE_CENTS="50"
PLATFORM_MAX_FEE_CENTS="10000"
PLATFORM_CURRENCY="USD"

PAYOUT_DELAY_DAYS_DOMESTIC="2"
PAYOUT_DELAY_DAYS_INTERNATIONAL="7"
MIN_PAYOUT_AMOUNT_CENTS="2500"
AUTO_PAYOUT_CRON="0 2 * * *"
```

> **Note:** Active `FeeRule` records in PostgreSQL override `PLATFORM_FEE_*` env fallbacks by `priority DESC`. For currencies other than `PLATFORM_CURRENCY` without a dedicated `FeeRule`, only `PLATFORM_FEE_PERCENT` is applied (to prevent applying USD cents to zero-decimal currencies such as `JPY` or `KRW`).

---

## 2. Database Migration & Client Generation

```bash
pnpm --filter @escrow-pigeon/api db:generate
pnpm --filter @escrow-pigeon/api db:migrate
```

New models added for payments:
- `StripeAccount` (`stripe_accounts`)
- `FeeRule` (`fee_rules`)
- `WebhookEvent` (`webhook_events`)

New additive columns/enum values:
- `Payment`: `applicationFeeCents`, `refundedAmountCents`, `stripeAccountId`, `stripeChargeId`, `stripeTransferId`, `releasedAt`
- `PaymentState`: `PARTIALLY_REFUNDED`, `DISPUTED`
- `PayoutState`: `FROZEN`
- `Dispute`: `providerDisputeId`, `chargebackStatus`, `chargebackDueBy`
- `DisputeReason`: `CHARGEBACK`

---

## 3. Running Locally with Stripe CLI

```bash
# 1. Start Postgres & Redis
docker compose up -d postgres redis

# 2. Forward Stripe webhooks (copy printed whsec_... into .env)
stripe listen --forward-to http://localhost:3000/api/webhooks/stripe

# 3. Start API server
pnpm --filter @escrow-pigeon/api dev

# 4. Start automatic payout cron worker (separate terminal)
pnpm --filter @escrow-pigeon/api worker:dev
```

---

## 4. Stripe Test Mode Verification Matrix

| Scenario | Stripe Test Card / Trigger | Expected Result |
|---|---|---|
| Standard escrow hold | `4242 4242 4242 4242` | `payment_intent.amount_capturable_updated` → `Payment.state = AUTHORIZED`, `Deal.state = PAYMENT_AUTHORIZED` (funds uncaptured) |
| 3DS / SCA challenge | `4000 0025 0000 3220` | `nextAction` returned; after auth, `Payment.state = AUTHORIZED` |
| Payment declined | `4000 0000 0000 0002` | `payment_intent.payment_failed` → `Payment.state = FAILED`, buyer notified |
| Release funds | `payments.releaseFunds` | Captures PI, `Payment.state = RELEASED`, `LedgerEntry(PLATFORM_FEE)`, `Payout.state = SCHEDULED` (`T+2` US / `T+7` intl) |
| Uncaptured cancel | `payments.requestRefund` | Cancels PI hold, `Payment.state = VOIDED`, `Deal.state = REFUNDED` |
| Partial refunds (×2) | `payments.adminDisputeRefund` | Two sequential partial refunds set absolute `refundedAmountCents` without double-counting; `LedgerEntry(BUYER_REFUND)` records each delta only |
| Chargeback opened | `4000 0000 0000 0259` | `charge.dispute.created` → `Payment.state = DISPUTED`, `Payout.state = FROZEN`, `Dispute` upserted (`CHARGEBACK`), `LedgerEntry(CHARGEBACK)` negative delta |
| Chargeback won/lost | `stripe trigger charge.dispute.closed` | Won → unfreezes payout + reversing `ADJUSTMENT`; Lost → cancels payout + `Deal.state = REFUNDED` |
| Automatic payout | Set `Payout.scheduledFor` to past; run worker | Atomic claim → `PROCESSING` → `stripe.payouts.create` → `payout.paid` → `COMPLETED` + `LedgerEntry(SELLER_PAYOUT)` |

---

## 5. Operational Procedures

### Replaying `DEAD_LETTER` Webhooks
1. Inspect failed rows:
   ```sql
   SELECT "eventId", "eventType", attempts, "lastError", "createdAt"
   FROM webhook_events
   WHERE status = 'DEAD_LETTER'
   ORDER BY "createdAt" DESC;
   ```
2. Fix the root cause (e.g., transient DB issue or missing account mapping).
3. Reset status to `FAILED` (with `attempts = 0`) and resend via Stripe Dashboard → **Developers → Webhooks → Resend**.

### Investigating `FROZEN` or `FAILED` Payouts
- `FROZEN`: Active Stripe chargeback (`disputes.providerDisputeId`). Do **not** unfreeze until `charge.dispute.closed` with `won`.
- `FAILED`: Check `payouts.failureReason` (typically bank account error or insufficient settled balance). After the seller resolves requirements in Express Dashboard, trigger retry via `admin.triggerPayout`.

### Daily Reconciliation
Compare per-deal `LedgerEntry` totals (`getDealLedgerSummary(dealId)`) against Stripe's Balance Transactions CSV/API report. Discrepancies should trigger manual investigation before running the next batch payout.

---

## 6. Note on Existing `deals/index.ts` Integration

`apps/api/src/modules/deals/index.ts` still contains its original `calculatePlatformFee()` helper. Once teammates are ready to unify it, replace the body with a call to `calculateFee()` from `apps/api/src/modules/payments/fees.ts`.
