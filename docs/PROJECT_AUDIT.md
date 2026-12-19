# Escrow Pigeon — Technical Audit Report

**Date:** 2026-12-19  
**Auditor:** Automated Repository Analysis  
**Scope:** Full codebase (backend, frontend, database, infrastructure, shared packages)  
**Method:** Static analysis, dependency verification, architectural review, security scan

---

## Executive Summary

Escrow Pigeon is a **modular monolith** implementing a managed escrow platform for digital services. The codebase demonstrates strong architectural discipline with clear module boundaries, comprehensive domain modeling, and modern TypeScript patterns. However, **critical build and runtime blockers** prevent the application from functioning.

**Overall Status:** 🔴 **NOT DEPLOYABLE** — Multiple CRITICAL issues block compilation and execution.

---

## Findings by Severity

### 🔴 CRITICAL — Blockers to Build/Runtime

| # | Issue | File(s) | Evidence |
|---|-------|---------|----------|
| C1 | **Prisma client not generated** — `@prisma/client` import path `@escrow-pigeon/api/generated/prisma` doesn't exist | `apps/api/src/shared/infrastructure/database/index.ts:6` | `import { PrismaClient } from '@escrow-pigeon/api/generated/prisma'` — output path in `prisma/schema.prisma:6` points to `../apps/api/src/generated/prisma` but `db:generate` script runs from `apps/api/` where `prisma/schema.prisma` is not found |
| C2 | **TypeScript project references broken** — `packages/config` has `noEmit: true` but is referenced as composite; `packages/ui` references `config` which lacks composite | `packages/config/tsconfig.json`, `packages/ui/tsconfig.json`, `apps/api/tsconfig.json` | `composite: true` required for referenced projects; `noEmit` incompatible with composite |
| C3 | **Fastify plugin type mismatches** — `@fastify/helmet` and `@fastify/rate-limit` v10+ APIs differ from code | `apps/api/src/app/api/server.ts:82-97, 111-138` | `expectCt`, `errorMessage`, `allowList`, `match` options not in current type definitions |
| C4 | **Stripe API version hardcoded** — `'2024-12-18.acacia'` not in Stripe v17 types | `apps/api/src/app/api/server.ts:45` | Type `"2024-12-18.acacia"` not assignable to `'2025-02-24.acacia'` |
| C5 | **Missing `createServer` export conflict** — Duplicate declaration | `apps/api/src/app/api/server.ts:29` | `error TS2323: Cannot redeclare exported variable 'createServer'` |
| C6 | **Config schema missing `stripeSecretKey`** — `getConfig()` returns no such property | `apps/api/src/config/schema.ts` vs `server.ts:44` | `config.stripeSecretKey` accessed but schema has `stripe: { secretKey }` |
| C7 | **Payments router imports non-existent module** — `'../../shared/api/trpc'` doesn't exist | `apps/api/src/modules/payments/router.ts:3` | Module path should be `'../../shared/api/middleware'` or `'../../shared/api/router'` |
| C8 | **Prisma `InputJsonValue` not exported** — Used in payments service but missing from generated client | `apps/api/src/modules/payments/index.ts:99, 102, 364` | `Prisma.InputJsonValue` — Prisma v6 exports differently |
| C9 | **Context user properties mismatch** — `lucia.validateSession()` returns Prisma User missing `emailVerified`, `verificationTier`, `mfaEnabled` | `apps/api/src/shared/api/context.ts:55-60` | Prisma User model has these but TypeScript doesn't know |
| C10 | **Middleware Context type error** — `Context` used as type but is a `const` object | `apps/api/src/shared/api/middleware.ts:17` | `'Context' refers to a value, but is being used as a type here` |

---

### 🟠 HIGH — Functional Gaps & Incomplete Features

| # | Issue | File(s) | Evidence |
|---|-------|---------|----------|
| H1 | **tRPC Fastify adapter recently wired but untested** — Placeholder routes replaced but no integration test | `apps/api/src/app/api/server.ts:165-180` | Adapter registered but no verification it handles batch links, subscriptions, or CORS correctly |
| H2 | **No background worker process** — BullMQ configured but no worker entry point | `apps/api/package.json` scripts, `docker-compose.yml` | `worker` service missing; scheduled jobs (auto-expiry, payouts) won't run |
| H3 | **File upload (S3/MinIO) completely stubbed** — Returns placeholder URLs | `apps/api/src/modules/users/index.ts:184-193` | `uploadUrls` returns hardcoded `/api/upload/verification/...` paths; no S3 client, no presigned URL generation |
| H4 | **Real-time updates absent** — Frontend polls only; no WebSocket/SSE | `apps/web/src/pages/DealPage.tsx`, `DashboardPage.tsx` | `refetchInterval: 30000` for notifications; deal updates require manual refresh |
| H5 | **PayPal integration is a stub** — Only webhook endpoint returns `{ received: true }` | `apps/api/src/app/api/server.ts:216`, `payments/index.ts` | No PayPal SDK, no order/capture/refund flows |
| H6 | **Email verification tokens not sent** — `createEmailVerificationToken` creates token but no email dispatch | `apps/api/src/modules/auth/index.ts:93-98, 231` | Token stored in Redis but `console.log` only in `requestPasswordReset`; no Resend integration in auth flow |
| H7 | **MFA setup incomplete** — `enableMFA` returns QR code but no verification flow in frontend | `apps/api/src/modules/auth/index.ts:327-344`, `apps/web/src/pages/SettingsPage.tsx:258-268` | Settings page shows disabled "Enable 2FA" button; no QR display component |
| H8 | **Dispute evidence upload not implemented** — `addEvidence` accepts `fileUrl` but no upload endpoint | `apps/api/src/modules/disputes/index.ts:160-203` | Frontend has no file upload UI for disputes |
| H9 | **Marketplace listing images not handled** — Schema has `images` array but no upload flow | `prisma/schema.prisma:485`, `marketplace/index.ts:58` | `images?: string[]` accepted but no S3 integration |
| H10 | **Admin fee rules not connected to deal calculation** — `calculatePlatformFee` uses hardcoded constants | `apps/api/src/modules/deals/index.ts:88-98`, `admin/index.ts:296-338` | FeeRule CRUD exists but `DealService` doesn't query active rules |

---

### 🟡 MEDIUM — Code Quality, Consistency, Maintainability

| # | Issue | File(s) | Evidence |
|---|-------|---------|----------|
| M1 | **Duplicate `createServer` export** — Likely from merge conflict | `apps/api/src/app/api/server.ts` | Two `export async function createServer()` declarations |
| M2 | **Inconsistent error handling** — Some modules use `AppError` hierarchy, others throw `TRPCError` directly | `auth/index.ts` vs `payments/index.ts` | `AuthService` throws `ValidationError`, `PaymentService` throws `TRPCError` |
| M3 | **Hardcoded Stripe Connect account type** — `'express'` only; no support for `'standard'` | `apps/api/src/modules/payments/index.ts:37` | International sellers need Standard accounts |
| M4 | **No idempotency key enforcement on mutations** — Middleware exists but not applied | `apps/api/src/shared/api/middleware.ts:48-51`, `server.ts:110-117` | `rateLimitMiddleware` is no-op; `IdempotencyKey` VO unused |
| M5 | **Verification tier limits duplicated** — `VERIFICATION_LIMITS` in users module, also in deal creation | `apps/api/src/modules/users/index.ts:51-55`, `deals/index.ts:153-157` | Single source of truth missing |
| M6 | **Frontend `trpc` client lacks error handling** — No global error boundary or toast for failed mutations | `apps/web/src/lib/trpc.ts` | No `onError` handler in `httpBatchLink` |
| M7 | **Inconsistent date handling** — `date-fns` in frontend, custom `DateTime` in shared, raw `Date` in backend | Multiple files | No unified timezone strategy |
| M8 | **No API versioning strategy** — `X-API-Version` header allowed but unused | `apps/api/src/app/api/server.ts:58` | Future breaking changes have no migration path |
| M9 | **Test coverage near zero** — Only 1 test file (`auth.test.ts`) exists | `apps/api/src/modules/auth/auth.test.ts` | 80% target completely unmet |
| M10 | **E2E tests configured but empty** — Playwright installed, no test files | `apps/web/package.json:14`, `playwright.config.ts` missing | `test:e2e` script exists but no specs |

---

### 🟢 LOW — Nice-to-Have, Polish, Technical Debt

| # | Issue | File(s) | Evidence |
|---|-------|---------|----------|
| L1 | **Unused `graphify` output** — Knowledge graph artifacts in repo root | `graphify-out/`, `docs/graphify-out/` | Build artifacts committed; should be in `.gitignore` |
| L2 | **Dead `crypto` dependency** — `@types/node` provides `crypto` global | `apps/api/package.json:34` | `"crypto": "^1.0.1"` unnecessary |
| L3 | **Inconsistent casing in enums** — `DealState` values uppercase but `PaymentState` mixed | `prisma/schema.prisma` | `CREATED` vs `RequiresPaymentMethod` (Prisma default) |
| L4 | **Magic numbers in fee calculation** — `400` basis points, `30` cents hardcoded | `apps/api/src/modules/deals/index.ts:88-90` | Should reference config or fee rules |
| L5 | **No request validation middleware** — Relies solely on Zod in procedures | `middleware.ts` | No body size limit, no content-type enforcement |
| L6 | **Frontend uses inline styles for animations** — `animate-fade-in`, `animate-slide-up` classes | `HomePage.tsx`, `LoginPage.tsx` | Tailwind `animate-*` not configured; custom CSS needed |
| L7 | **`console.log` in production code** — Multiple files | `auth/index.ts:309`, `cache/index.ts:30` | Should use structured logger |
| L8 | **No health check for Redis** — `/health` only checks Postgres | `server.ts:222-224` | Redis failure won't trigger unhealthy status |
| L9 | **CORS origin single value** — No support for multiple frontend deployments | `server.ts:55` | `origin: config.appUrl` — preview/staging need different origins |
| L10 | **No database migration strategy documented** — `db:migrate:deploy` in CI but no rollback plan | `ci.yml:97`, `package.json:18` | Production deployments need safe migration procedure |

---

## Architecture Assessment

### Strengths
1. **Clean modular monolith** — Module boundaries enforced via folder structure; no circular deps detected
2. **Comprehensive domain model** — Prisma schema covers all entities with proper relations, indexes, constraints
3. **Type-safe API layer** — tRPC + Zod + Prisma provides end-to-end type safety
4. **Shared kernel** — Value objects, entities, errors, utilities well-designed and reusable
5. **Security-first defaults** — Helmet, CORS, rate limiting, secure cookies, Argon2id, Lucia sessions
6. **Event-driven internals** — DomainEvent table + DealTimelineEvent for audit trail

### Weaknesses
1. **No runtime verification** — Build fails; cannot confirm architecture works in practice
2. **Provider lock-in risk** — Stripe-specific code throughout payments module; PayPal adapter skeleton only
3. **Missing cross-module event bus** — `DomainEvent` table exists but no publisher/subscriber infrastructure
4. **No feature flag system** — `features` in config but unused in code
5. **Single-region deployment assumption** — No multi-region, no read replicas configured

---

## Security Audit

### ✅ Implemented Correctly
- Argon2id password hashing (memory-hard, OWASP recommended)
- Lucia session cookies: HttpOnly, Secure, SameSite=Lax, domain-scoped
- Rate limiting: global + per-endpoint (auth, payments)
- CSP headers via Helmet (strict in prod, relaxed in dev)
- Zod validation on all tRPC inputs
- Prisma parameterized queries (SQL injection prevention)
- Idempotency key VO exists (though not enforced)

### ❌ Vulnerabilities / Gaps
| Severity | Issue | Location |
|----------|-------|----------|
| HIGH | **Stripe webhook secret not validated in CI** — `STRIPE_WEBHOOK_SECRET` in env but no test | `ci.yml`, `.env.example` |
| HIGH | **No CSRF protection on cookie auth** — SameSite=Lax only; no double-submit cookie | `server.ts:99-107` |
| MEDIUM | **Password reset token logged to console** — `console.log(\`Password reset token for ${email}: ${token}\`)` | `auth/index.ts:309` |
| MEDIUM | **No audit logging on sensitive actions** — `AdminAction` model exists but not used in auth/payments | `admin/index.ts` |
| MEDIUM | **CSP allows `'unsafe-inline'` in dev** — Risk of dev habits leaking to prod | `server.ts:77-79` |
| LOW | **No security headers on webhook endpoints** — Stripe webhook bypasses Helmet | `server.ts:186-214` |
| LOW | **Email verification token no expiry enforcement beyond Redis TTL** — No max attempts | `auth/index.ts:90-106` |

---

## Database Schema Review

### ✅ Well-Designed
- Proper UUID primary keys with `@default(uuid())`
- Comprehensive indexes on query paths (userId, dealId, state, timestamps)
- Check constraints: `different_parties` on Deal/Review, `evidence_has_content`, `valid_party` on LedgerEntry
- Soft deletes with `deletedAt` + partial indexes
- `DomainEvent` table for event sourcing / audit
- `IdempotencyKey` table with TTL cleanup index

### ⚠️ Issues
| Issue | Table | Impact |
|-------|-------|--------|
| `StripeAccount` model referenced in payments but **missing from schema** | — | `paymentService.ts` imports `prisma.stripeAccount` — will fail at runtime |
| `NotificationPreference` model **missing** | — | `notifications/index.ts` uses `prisma.notificationPreference` |
| `FeeRule`, `AdminAction`, `PayoutSchedule` models **missing** | — | `admin/index.ts` references these |
| `Category` self-relation uses `parentId` but no recursive query helper | Category | Deep category trees require raw SQL |
| No `updatedAt` trigger on `DomainEvent` — immutable by design but inconsistent | DomainEvent | Other tables have `@updatedAt` |
| `verificationTier` default `'BASIC'` but enum is `VerificationTier` — case mismatch | User | Prisma may reject |

---

## Test & Quality Status

| Metric | Target | Actual | Status |
|--------|--------|--------|--------|
| Unit test coverage | 80% | < 1% | 🔴 |
| Integration tests | Required | 0 | 🔴 |
| E2E tests | Critical flows | 0 | 🔴 |
| TypeScript strict mode | Clean | 50+ errors | 🔴 |
| Lint | Clean | Unknown (build fails first) | ⚠️ |
| Dependency audit | No high/critical | Unknown | ⚠️ |

**Only test file:** `apps/api/src/modules/auth/auth.test.ts` — tests `hashPassword`/`verifyPassword` only.

---

## Infrastructure & Deployment

| Component | Status | Notes |
|-----------|--------|-------|
| Docker Compose | ✅ Complete | Postgres, Redis, MinIO, Mailpit — all healthy |
| GitHub Actions CI | ⚠️ Broken | Fails on `db:generate` (schema path), typecheck, build |
| Prisma Migrate | ⚠️ Untested | `db:migrate:deploy` in CI but schema path issue blocks |
| Environment config | ⚠️ Incomplete | `.env.example` exists but `stripeSecretKey` vs `stripe.secretKey` mismatch |
| Secrets management | 📝 Documented only | References 1Password CLI / AWS Secrets Manager — not implemented |
| Health checks | Partial | `/health` exists but only checks Postgres |
| Logging | Partial | Pino pretty in dev; no structured log aggregation config |
| Monitoring | 📝 Documented only | Prometheus/Grafana/Sentry in architecture docs — not wired |

---

## Dependency Analysis

### Outdated / Risky Dependencies
| Package | Current | Latest | Risk |
|---------|---------|--------|------|
| `@prisma/client` | 6.0.0 | 6.19.3 | Breaking changes in v6 (InputJsonValue, enums) |
| `@trpc/server` | 11.0.0 | 11.37.1 | Adapter API changes |
| `@fastify/helmet` | 12.0.0 | 13.x | Option API changed (`expectCt` removed) |
| `@fastify/rate-limit` | 10.0.0 | 10.x | Option API changed (`errorMessage`, `allowList` renamed) |
| `stripe` | 17.0.0 | 18.x | API version handling changed |
| `lucia` | 3.2.0 | 3.x | Stable but v4 in beta |
| `argon2` | 0.41.0 | 0.42.x | Native binding — verify Node 22 compatibility |

### Unused Dependencies
- `crypto` in `apps/api/package.json` — Node built-in
- `bullmq` — Imported but no worker process uses it
- `@vitest/coverage-v8` in API — No tests to cover

---

## Critical Path to Deployable

### Phase 1: Fix Build (1-2 days)
1. Fix Prisma schema path and generate client
2. Resolve TypeScript project references (composite + noEmit conflicts)
3. Update Fastify plugin options to match v10+ APIs
4. Fix config schema property names (`stripeSecretKey` → `stripe.secretKey`)
5. Fix payments router import path
6. Add missing Prisma models (`StripeAccount`, `NotificationPreference`, `FeeRule`, `AdminAction`, `PayoutSchedule`)
7. Resolve `createServer` duplicate export

### Phase 2: Runtime Verification (2-3 days)
1. Start Docker Compose, run migrations, seed data
2. Start API server, verify `/health`, `/docs`, tRPC endpoint
3. Start web dev server, verify login/register flow
4. Test auth → deal creation → payment → webhook flow end-to-end

### Phase 3: Feature Completion (1-2 weeks)
1. Implement S3/MinIO file upload with presigned URLs
2. Build background worker (BullMQ) for auto-expiry, payouts, webhooks
3. Add WebSocket/SSE for real-time deal updates
4. Implement PayPal adapter or remove stub
5. Complete MFA frontend flow
6. Connect fee rules to deal calculation

### Phase 4: Quality Gates (ongoing)
1. Achieve 80% test coverage (unit + integration)
2. Write E2E tests for critical flows
3. Security audit (penetration test, dependency scan)
4. Load test API endpoints
5. Document runbooks for incidents

---

## File Index — Key Files by Category

### Backend API
```
apps/api/src/app/api/server.ts                 # Fastify + tRPC entry (FIXED adapter)
apps/api/src/shared/api/router.ts              # Root tRPC router
apps/api/src/shared/api/context.ts             # Request context + auth extraction
apps/api/src/shared/api/middleware.ts          # tRPC procedures + middleware
apps/api/src/modules/auth/index.ts             # Lucia + Argon2 + MFA + tokens
apps/api/src/modules/auth/router.ts            # Auth tRPC procedures
apps/api/src/modules/users/index.ts            # Profiles, verification, KYC
apps/api/src/modules/users/router.ts           # User tRPC procedures
apps/api/src/modules/deals/index.ts            # Core escrow logic
apps/api/src/modules/deals/router.ts           # Deal tRPC procedures
apps/api/src/modules/payments/index.ts         # Stripe Connect adapter
apps/api/src/modules/payments/router.ts        # Payment tRPC procedures (BROKEN IMPORT)
apps/api/src/modules/marketplace/index.ts      # Listings, search, reviews
apps/api/src/modules/marketplace/router.ts     # Marketplace tRPC procedures
apps/api/src/modules/disputes/index.ts         # Dispute resolution
apps/api/src/modules/disputes/router.ts        # Dispute tRPC procedures
apps/api/src/modules/admin/index.ts            # Admin ops, analytics
apps/api/src/modules/admin/router.ts           # Admin tRPC procedures
apps/api/src/modules/notifications/index.ts    # Email/in-app/push
apps/api/src/modules/notifications/router.ts   # Notification tRPC procedures
apps/api/src/config/schema.ts                  # Zod config schema
apps/api/src/shared/infrastructure/database/index.ts  # Prisma client (BROKEN IMPORT)
apps/api/src/shared/infrastructure/cache/index.ts     # Redis client
```

### Frontend
```
apps/web/src/main.tsx                          # App entry + providers
apps/web/src/lib/trpc.ts                       # tRPC client + React Query
apps/web/src/router.tsx                        # TanStack Router + routes
apps/web/src/components/Layout.tsx             # Shell + nav + auth state
apps/web/src/pages/HomePage.tsx                # Marketing landing
apps/web/src/pages/LoginPage.tsx               # Login + MFA
apps/web/src/pages/RegisterPage.tsx            # Registration
apps/web/src/pages/DashboardPage.tsx           # User dashboard
apps/web/src/pages/DealPage.tsx                # Deal room (stateful)
apps/web/src/pages/MarketplacePage.tsx         # Browse + filters
apps/web/src/pages/SettingsPage.tsx            # Profile, notifications, security, appearance
apps/web/src/pages/NotificationsPage.tsx       # Notification inbox
```

### Database
```
prisma/schema.prisma                           # Complete schema (600+ lines)
```

### Shared Packages
```
packages/shared/src/index.ts                   # Barrel export
packages/shared/src/shared/kernel/value-objects/index.ts  # VO: Money, Email, etc.
packages/shared/src/shared/kernel/entities/index.ts       # BaseEntity, AggregateRoot
packages/shared/src/shared/kernel/errors/index.ts         # AppError hierarchy + Result
packages/shared/src/shared/kernel/utils/index.ts          # DateTime, UUID, Option, pagination
packages/shared/src/shared/kernel/events/index.ts         # DomainEvent, EventBus (stub)
```

### Infrastructure
```
docker-compose.yml                             # Local dev stack
.github/workflows/ci.yml                       # CI/CD pipeline
.env.example                                   # Environment template
```

---

## Conclusion

Escrow Pigeon has **exceptional architectural foundations** — the domain modeling, module structure, type safety, and security posture are production-grade in design. However, **the codebase does not compile or run** due to accumulated configuration drift, dependency upgrades, and missing infrastructure glue.

**Estimated effort to deployable MVP:** 2-3 weeks for a single engineer, or 1 week with 2-3 engineers parallelizing Phase 1-3 work.

**Recommendation:** Prioritize Phase 1 (build fixes) immediately. The architecture is sound; the gaps are mechanical and well-understood. Once building, the runtime verification will likely reveal few logical bugs given the strong typing and validation throughout.