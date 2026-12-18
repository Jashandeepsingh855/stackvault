# Technical Audit Report — QRNova Dynamic QR & Digital Menu Platform

**Audit Date:** 2026-12-15  
**Audited Commit:** `33d7158` (`main` branch, repository `Dynamic QR maker`)  
**Audit Mode:** Strict Read-Only Inspection (no application code modified, no production database mutations, no live penetration or load tests executed).

---

## Executive Summary & Architecture Overview

QRNova (`package.json` name: `tapreview-manager`) is a Next.js `16.4.6` (App Router, React `19.3.0`) application compiled via `@opennextjs/cloudflare` (`1.20.20`) and deployed to Cloudflare Workers / Pages (`wrangler.jsonc` name: `stackvault`) with Supabase (`@supabase/supabase-js` `2.120.0`, `@supabase/ssr` `0.12.7`) providing authentication, PostgreSQL persistence, RPCs, and object storage.

Since earlier iterations, major foundational hardening has landed in the repository:
- **Security & Auth Hardening:** Platform-admin RLS (`public.is_platform_admin()` + `public.admin_users`), fail-closed API/middleware checks, `/supabase/*` reverse-proxy path allowlisting, security headers + CSP in `next.config.ts`, SSRF redirect-loop validation in `/api/resolve-review-link`, magic-byte/URL sanitization, and `service_role`-only scan counter RPCs with HTTP deduplication cookies.
- **Billing/Invoice Removal:** All invoice maker routes, UI components, billing libs, and heavy PDF dependencies (`jspdf`, `html-to-image`) have already been removed from application source code.
- **QR Reliability, Performance & Export:** `deleted_at` soft delete (Trash/Restore), `slug_aliases` `308` permanent redirects, `/media/logos/[...path]` storage abstraction, 50-row `/dashboard` pagination, CSV/JSON client export with formula-injection protection, extended All-in-One Hub social channels (`facebook`, `youtube`, `x_twitter`, `social_link`), opt-in edge read cache (`ENABLE_EDGE_QR_CACHE`), and automated daily GPG-encrypted GitHub Actions backup workflows (`.github/workflows/daily-backup.yml`, `DISASTER_RECOVERY.md`).

However, **critical product and readiness gaps remain** relative to the stated two-service commercial target:
1. **Service 2 (Digital QR Menu with Cart & WhatsApp Ordering) is currently paused/disabled in code** (`/menus` redirects to `/dashboard`, `/menu/[slug]` returns HTTP `404`, `/api/parse-menu` returns `410 Gone`, and all menu UI/store modules were deleted), even though the target platform requires both All-in-One Dynamic QR Codes and Digital QR Menus.
2. **Multi-admin queries mismatch RLS:** `app/dashboard/page.tsx`, `components/DashboardClient.tsx`, and `components/EditCardModal.tsx` still filter `.eq("user_id", ...)` even after `2026121501` switched RLS from per-user ownership to `public.is_platform_admin()`.
3. **Database uniqueness & live-state gaps:** `public.cards` enforces case-sensitive `slug unique`, whereas `resolve_card_destination()` matches `lower(slug)`. Live Supabase policies/data and live Cloudflare/GitHub Secrets could not be inspected in audit-only mode.
4. **Commercial SaaS gaps:** `public.clients` and `public.admin_audit_logs` tables exist in SQL migrations (`2026121503`), but have zero UI wiring; MFA (`aal2`) is not enforced on admin login; and phone normalization assumes `+91` for bare 10-digit WhatsApp numbers.

---

## Readiness Assessment

| Dimension | Status | Evidence & Limitations |
| --- | --- | --- |
| **Code Quality** | **Moderate–Strong** | `node --test --experimental-strip-types lib/*.test.ts` passed **45/45** tests; `npx tsc --noEmit` passed (`0` errors); `npm run lint` passed (`0` errors, `0` warnings). Deduplication is clean in `lib/`, though `components/CardCreatorClient.tsx` remains monolithic (`2,286` lines) with hidden `upi`/`wifi` JSX. |
| **Security** | **Moderate** | SSRF validation, CSP/HSTS/XFO headers, proxy allowlists, `service_role` scan RPCs, and URL sanitization are verified in code. Gaps: no MFA/`aal2` enforcement, no login/API rate limiting beyond Supabase defaults, missing explicit `Origin` check on mutating API routes, hardcoded fallback Supabase URL in `lib/supabase/config.ts`, and live DB RLS cannot be verified in read-only audit mode. |
| **Database Architecture** | **Moderate (Unverified Live)** | Five forward-only migrations (`2026121401`–`2026121504`) define `ON DELETE RESTRICT`, `deleted_at`, `slug_aliases`, `clients`, `admin_audit_logs`, and `is_platform_admin()`. However, live execution status in production Supabase is unverified, `cards.slug` lacks a `lower(slug)` unique index, `cards` vs `slug_aliases` collision checks are missing, and `supabase-billing-setup.sql` lingers in root. |
| **Performance** | **Strong (QR Reads)** | Public `/[slug]` and `/q/[slug]` routes exclude Lenis & GSAP runtime chunks (verified via Next build manifest; `1.4M` total static chunks), scan tracking runs asynchronously via `after()`, `/media/logos` emits 24h `Cache-Control` + 7d SWR, and `/dashboard` paginates `50` rows/page. Remaining bottlenecks: single-POP `caches.default` purge and unoptimized `next/image`. |
| **Scalability** | **Moderate (Plan-Bound)** | Architecture cleanly fits **100–500 clients** on Free plans (with `ENABLE_EDGE_QR_CACHE=true`). Above **1,000–3,000 clients** under active scan traffic or ad spikes, Cloudflare Workers Free (`100,000 req/day`, `10 ms CPU`) becomes the first hard ceiling, followed by Supabase Free (`5 GB` egress, `500 MB` DB, 7-day inactivity pause). No live/staging load test was executed. |
| **Backup & Disaster Recovery** | **Configured (Unverified Drill)** | `.github/workflows/daily-backup.yml`, `scripts/backup-storage-logos.mjs`, and `DISASTER_RECOVERY.md` implement daily AES-256 GPG backups + R2/Google Drive 30-day retention + failure webhooks. Neither GitHub Secrets nor an actual staging `pg_restore` drill has been executed yet. |
| **UI/UX** | **Incomplete vs Product Scope** | Service 1 (All-in-One QR + Standees + CSV/JSON Export + Trash/Restore) is polished in code; **Service 2 (Digital QR Menu + Cart + WhatsApp Ordering) is disabled (`404`/`410`/redirect)**. Live browser/mobile (`375×812`) rendering and iOS WebClip download flows were not visually executed during this audit. |
| **Maintainability** | **Moderate** | Pure tested `lib/*` modules with `.test.ts` coverage (`45` tests) and clean CI (`.github/workflows/ci.yml`), offset by large `CardCreatorClient.tsx`, duplicate root SQL files, and partial `menu` stubs (`lib/edge-cache.ts`, `lib/supabase/scan.ts`). |
| **Production Readiness** | **Not Ready for Commercial Launch (Both Services)** | Ready only for **single-admin Service 1 (QR standees/hubs) beta** *after* confirming live Supabase migrations (`2026121501`–`2026121503`), running a staging backup/restore drill, and enforcing admin MFA. **Not ready** for dual-service launch until Service 2 (Digital QR Menu + Cart/WhatsApp ordering) is restored and tested. |

---

## Verified Tool & Check Results

Ran safely against the local repository on `2026-12-15` (read-only):

| Check Command | Outcome | Observed Result |
| --- | --- | --- |
| `node --test --experimental-strip-types lib/*.test.ts` | **Passed** | `45` tests passed, `0` failed, `0` skipped (`920.3 ms`) |
| `npx tsc --noEmit` | **Passed** | `0` TypeScript errors |
| `npm run lint` | **Passed** | `0` ESLint errors, `0` warnings |
| `npm audit --json` | **1 Advisory Chain** | `terser` (`GHSA-6jpm-p5cq-9q44`, moderate, build-time transitive dep via `@opennextjs/cloudflare` -> `@opennextjs/aws` -> `@node-minify/terser`) |
| Git History & Workspace Secret Scan | **Clean** | Zero `sb_secret_`, `AIzaSy`, `sk-or-v1`, private keys, or `.env*`/`.dev.vars` tracked in Git history (`only .env.example` & `.dev.vars.example` present in commits) |

*(Note: Live `npm run cf:build` size metrics from commit `33d7158` pre-audit build showed `41` static assets, `Total Upload: 10465.00 KiB / gzip: 2238.59 KiB`, `.open-next/assets/_next/static/chunks: 1.4M`; `cf:build` was not re-run in this read-only turn because `.next` and `.open-next` build artifacts are already generated at HEAD `33d7158`.)*

---

## Categorized Issues & Findings

### CRITICAL Issues

#### `MISS-01` — Core Service 2 (Digital QR Menu, Cart & WhatsApp Ordering) Is Completely Disabled
- **Severity:** **CRITICAL** (Missing Core Product Feature)
- **Status:** Confirmed Missing / Disabled
- **Affected Files & Lines:**
  - `app/menus/page.tsx:10-13` (redirects to `/dashboard` / `/login`)
  - `app/menu/[slug]/page.tsx:8-10` (calls `notFound()` returning HTTP `404`)
  - `app/api/parse-menu/route.ts:3-20` (returns HTTP `410 Gone`)
  - `components/AppShell.tsx:34-46, 97-128` (no Menu navigation item)
  - `lib/scan-guard.ts:129` (`// Digital QR menus (/menu/slug) are temporarily disabled`)
- **Affected DB Table / API:** `public.menus`, `resolve_public_menu`, `increment_menu_scan`, `/api/parse-menu`, `/menu/[slug]`, `/menus`.
- **Technical Evidence:** All menu studio UI (`MenuStudioClient`), diner menu view (`PublicMenuView`), client menu store, and AI menu parser implementation were removed in recent QR-only commits, leaving only empty redirect/`404`/`410` stubs and database schema definitions. Additionally, even prior to pausing, interactive cart/quantity state and WhatsApp itemized ordering were not implemented.
- **Root Cause:** Intentional temporary pause to isolate QR standee hardening (Phases 5–8), leaving the second half of the stated product scope absent.
- **Business Impact:** Any client onboarding expecting digital menus, dish search, cart management, or WhatsApp ordering—or any existing `/menu/[slug]` QR standee if deployed in production—fails (`404`).
- **Recommended Solution:** Rebuild/restore Service 2 cleanly in a dedicated `staging` phase using normalized Supabase tables (`public.menus`), mobile-first `PublicMenuView` with category tabs, search, veg/non-veg filters, localStorage/session cart, quantity steppers, formatted WhatsApp checkout (`https://wa.me/...`), and All-in-One Hub digital menu picker integration.
- **Effort:** Large (3–5 days)
- **Verification:** End-to-end Playwright mobile (`375×812`) test: import/create menu, publish `/menu/[slug]`, search dish, add quantities to cart, verify formatted WhatsApp order link, and confirm All-in-One Hub links directly to `/menu/[slug]`.

---

### HIGH Severity Issues

#### `HIGH-01` — Live Production Supabase Schema, RLS & Secret State Cannot Be Verified
- **Severity:** **HIGH**
- **Status:** Areas That Could Not Be Verified (Potential Drift Risk)
- **Affected Files & Lines:**
  - `supabase/migrations/2026121401_baseline_core_schema.sql` through `2026121504_phase5_strip_svg_and_perf.sql`
  - `supabase-setup.sql`, `supabase-subscription-migration.sql`, `supabase-menus-migration.sql`
  - `scripts/audit-live-state.sql`
- **Affected DB Tables / RPCs:** `public.cards`, `public.menus`, `public.admin_users`, `public.clients`, `public.slug_aliases`, `public.admin_audit_logs`, `increment_card_scan`, `resolve_card_destination`, `storage.buckets` (`business-logos`).
- **Technical Evidence:** Audit-only rules prohibit connecting to production Postgres or inspecting Cloudflare runtime secrets. Meanwhile, `app/[slug]/page.tsx:135-160` still includes error-fallback `.from("cards").select(...)` queries explicitly guarding against missing Phase 4 columns (`deleted_at`, `start_date`, `end_date`), confirming the codebase anticipates schemas where migrations may not yet be applied.
- **Root Cause:** SQL migrations in `supabase/migrations/` are manually applied via Supabase SQL Editor rather than an automated Supabase CLI migration pipeline (`supabase db push`) in CI/CD.
- **Business Impact:** If `2026121501` and `2026121502` are not applied in production, public/authenticated users could still exploit legacy permissive policies or invoke `increment_card_scan` directly. If `2026121503` is not applied, Trash/Restore, `slug_aliases` `308` redirects, `clients`, and `admin_audit_logs` will fail at runtime.
- **Recommended Solution:** Run `scripts/audit-live-state.sql` read-only in production Supabase SQL Editor, apply missing migrations `2026121401`–`2026121503` cleanly in order, confirm `SUPABASE_SERVICE_ROLE_KEY` is bound in Cloudflare `stackvault` Secrets, and adopt `supabase db push` in staging first.
- **Effort:** Small (1–2 hours)
- **Verification:** Output of `pg_policies`, `pg_proc` ACLs (`increment_card_scan` executable only by `service_role`), and `cards` column inspection in SQL Editor.

#### `HIGH-02` — Dashboard & Edit Queries Enforce Per-User `user_id` Filter Despite Multi-Admin RLS
- **Severity:** **HIGH**
- **Status:** Confirmed Issue
- **Affected Files & Lines:**
  - `app/dashboard/page.tsx:28` (`.eq("user_id", auth.userId)`)
  - `components/DashboardClient.tsx:101, 137, 165, 258, 324, 394, 430, 477`
  - `components/EditCardModal.tsx:215` (`.eq("user_id", userId)`)
- **Affected DB Table:** `public.cards`
- **Technical Evidence:** Migration `2026121501_admin_rls_and_security.sql:46-80` replaced user-owned RLS (`user_id = auth.uid()`) with `public.is_platform_admin()` so authorized admins in `public.admin_users` or JWT `app_metadata.role = 'admin'` manage the entire platform fleet. Yet the frontend/SSR queries still filter `.eq("user_id", userId)`.
- **Root Cause:** Leftover multi-tenant query predicates from before Phase 2A admin-only refactoring.
- **Business Impact:** If a second operator/admin account is added to `public.admin_users`, `ADMIN_USER_IDS`, or `ADMIN_EMAILS`, that admin sees an empty `/dashboard` (`0` standees) and cannot edit/archive/renew standees created by the original admin UUID.
- **Recommended Solution:** Remove `.eq("user_id", ...)` from admin read/update queries in `app/dashboard/page.tsx`, `DashboardClient.tsx`, and `EditCardModal.tsx` (relying on verified `public.is_platform_admin()` RLS in Postgres), while keeping `user_id: userId` on `INSERT` (`CardCreatorClient.tsx:739`) for creator attribution.
- **Effort:** Small (1 hour)
- **Verification:** Authenticate as a second seeded `admin_users` account in staging and confirm all existing standees load, edit, pause, archive, and export properly.

#### `HIGH-03` — `cards.slug` Unique Constraint Is Case-Sensitive While Resolution RPC Uses `lower(slug)`
- **Severity:** **HIGH**
- **Status:** Confirmed Issue
- **Affected Files & Lines:**
  - `supabase/migrations/2026121401_baseline_core_schema.sql:11` (`slug text not null unique`)
  - `supabase/migrations/2026121503_phase4_db_qr_reliability.sql:150` (`where lower(c.slug) = normalized_slug ... limit 1`)
  - `supabase/migrations/2026121503_phase4_db_qr_reliability.sql:258` (`slug_aliases.old_slug` requires `old_slug = lower(old_slug)`)
- **Affected DB Tables:** `public.cards`, `public.menus`, `public.slug_aliases`
- **Technical Evidence:** While UI helpers (`sanitizeSlug`) lowercase slugs, the database constraint on `public.cards(slug)` and `public.menus(slug)` is case-sensitive `UNIQUE`. Meanwhile `resolve_card_destination`, `resolve_public_menu`, and `increment_card_scan` filter by `where lower(slug) = normalized_slug`. Furthermore, no DB constraint prevents inserting a `cards.slug` that already exists in `slug_aliases.old_slug`.
- **Root Cause:** Baseline `slug text unique` was never supplemented with `unique index on (lower(slug))` or cross-table collision validation.
- **Business Impact:** Direct SQL imports, future API writes, or manual edits could create `'Cafe'` and `'cafe'`, causing non-deterministic `LIMIT 1` routing and corrupting scan attribution. Reusing an `old_slug` from `slug_aliases` on a new card would silently shadow the `308` redirect.
- **Recommended Solution:** Add `create unique index if not exists cards_lower_slug_uidx on public.cards (lower(slug))` (and same for `menus`), normalize slugs in a `BEFORE INSERT OR UPDATE` trigger (`new.slug = lower(trim(new.slug))`), and reject `cards.slug` matching an active `slug_aliases.old_slug` unless intentionally reclaiming it.
- **Effort:** Small–Medium (2–3 hours, check existing rows for case duplicates first)
- **Verification:** Query `select lower(slug), count(*) from public.cards group by 1 having count(*) > 1` on staging/prod, apply index migration, and verify mixed-case insert fails with `23505`.

---

### MEDIUM Severity Issues

#### `MED-01` — No MFA (`aal2`) Enforcement or Brute-Force Throttling on Admin Login
- **Severity:** **MEDIUM**
- **Status:** Confirmed Missing Control
- **Affected Files & Lines:**
  - `components/LoginForm.tsx:39-44`
  - `lib/supabase/proxy.ts:133-150`
  - `lib/supabase/server.ts:108-123, 171-200`
  - `supabase/migrations/2026121501_admin_rls_and_security.sql:25-39`
- **Affected API / Auth:** `/login`, `/supabase/auth/v1/token`, all admin routes and RLS policies.
- **Technical Evidence:** Admin authentication uses single-factor email + password (`signInWithPassword`), and neither `verifyPlatformAdminSession()`, `proxy.ts`, nor `public.is_platform_admin()` checks `aal = 'aal2'`. Login rate limiting relies exclusively on Supabase Auth project defaults.
- **Root Cause:** Single-factor admin setup prioritized rapid MVP access.
- **Business Impact:** Because one admin controls 100% of business QR redirects and Google Review URLs for every paying customer, credential stuffing or password compromise gives full control over thousands of physical standees.
- **Recommended Solution:** Enable TOTP MFA in Supabase Auth for the admin user, add an AAL2 verification UI step when `supabase.auth.mfa.getAuthenticatorAssuranceLevel()` returns `nextLevel === 'aal2'`, and enforce `(auth.jwt() ->> 'aal') = 'aal2'` in `public.is_platform_admin()` once enrolled (feature-flagged carefully to avoid locking out local dev).
- **Effort:** Medium (0.5–1 day)
- **Verification:** Verify `aal1` admin JWT is rejected on `/dashboard` and RLS updates until TOTP MFA challenge completes.

#### `MED-02` — Hardcoded Production Supabase URL Fallback Remains in `lib/supabase/config.ts`
- **Severity:** **MEDIUM**
- **Status:** Confirmed Issue
- **Affected Files & Lines:** `lib/supabase/config.ts:1-2, 44-81, 124-130`
- **Technical Evidence:** `DEFAULT_SUPABASE_UPSTREAM_URL = "https://azofzwtwsnrhutjitjdt.supabase.co"` is committed in source code. Although `isNonProductionOrStagingEnv()` returns `true` for staging/local hosts, any Cloudflare Pages/Workers deployment or Docker container where `NODE_ENV=production` and `APP_ENV`, `CF_PAGES_BRANCH`, `VERCEL_ENV`, and `NEXT_PUBLIC_SITE_URL` are omitted will silently fall back to the hardcoded production project URL.
- **Root Cause:** Legacy default convenience fallback kept for production compatibility.
- **Business Impact:** Exposes the internal production project ref in public Git history and risks accidental cross-environment data writes on misconfigured deployments.
- **Recommended Solution:** Confirm `SUPABASE_UPSTREAM_URL` and `NEXT_PUBLIC_SUPABASE_URL` are explicitly configured in Cloudflare Production (`stackvault`), then delete `DEFAULT_SUPABASE_UPSTREAM_URL` and fail closed (`return null`) across all environments when upstream is unconfigured.
- **Effort:** Trivial (30 minutes)
- **Verification:** Confirm unit tests in `lib/supabase-config.test.ts` expect `null` when both env vars are absent regardless of `NODE_ENV`.

#### `MED-03` — Mutating Admin API Routes Lack Explicit `Origin` CSRF Verification & Per-User Rate Limiting
- **Severity:** **MEDIUM**
- **Status:** Confirmed Potential Risk
- **Affected Files & Lines:**
  - `app/api/cache/purge/route.ts:11-56`
  - `app/api/resolve-review-link/route.ts:168-279`
- **Technical Evidence:** Both routes validate JSON body + `requireAdminApiContext()`, relying on Supabase `SameSite=Lax` auth cookies and `Content-Type: application/json` preflight rules for CSRF defense. Neither route verifies the incoming `Origin` / `Referer` header against `NEXT_PUBLIC_SITE_URL` / request `Host`, nor do they apply request throttling.
- **Root Cause:** Standard browser JSON/SameSite assumptions without explicit defense-in-depth header checks.
- **Business Impact:** Low immediate exploitability in modern browsers, but fails strict OWASP API defense-in-depth checks and exposes `/api/resolve-review-link` (outbound Google Maps fetches) to repeated outbound subrequests if an admin session is automated/misused.
- **Recommended Solution:** Add a shared `assertSameOriginRequest(request)` guard on all mutating `/api/*` handlers and enforce Cloudflare WAF Rate Limiting rules on `/login`, `/api/*`, and `/supabase/auth/v1/*`.
- **Effort:** Small (1–2 hours)
- **Verification:** Unit-test cross-origin `Origin: https://evil.example` `POST` returning `403`.

#### `MED-04` — Single-POP Edge Cache Invalidation & Per-Isolate Scan Rate Limiting
- **Severity:** **MEDIUM**
- **Status:** Confirmed Architectural Limitation
- **Affected Files & Lines:**
  - `lib/edge-cache.ts:11-15, 79-167`
  - `app/api/cache/purge/route.ts:11-62`
  - `lib/scan-guard.ts:25-65`
- **Technical Evidence:**
  1. `caches.default` on Cloudflare Workers is **datacenter/POP-local**, and `memoryCache` is **isolate-local**. Calling `POST /api/cache/purge` deletes the key only in the single Cloudflare POP handling the admin's request; visitors scanning from other regions continue seeing cached payloads up to the `120s` TTL (`s-maxage=120`) when `ENABLE_EDGE_QR_CACHE=true`.
  2. `rateLimitMap` in `lib/scan-guard.ts` lives in V8 isolate memory, resetting across cold starts/POPs (though the `HttpOnly` `qrnova_scan_history` cookie handles real-browser refresh dedup globally).
- **Root Cause:** Avoidance of paid/external stores like Workers KV, Redis, or Durable Objects.
- **Business Impact:** When `ENABLE_EDGE_QR_CACHE=true`, pausing a fraudulent/expired standee or changing a destination URL can take up to 2 minutes to reflect globally.
- **Recommended Solution:** Keep `ENABLE_EDGE_QR_CACHE` disabled unless DB load requires it; for multi-region instant invalidation on Cloudflare, store active slug payloads in **Cloudflare KV** or **Cache Tags (Enterprise)**, or reduce `s-maxage` to `30s–60s` with Cloudflare WAF throttling on public abuse.
- **Effort:** Medium (3–4 hours for Cloudflare KV integration)
- **Verification:** Test two POPs / staging curl before and after `EditCardModal` save.

#### `MED-05` — Dashboard Summary Tiles Under-Report When Account Exceeds 50 Standees
- **Severity:** **MEDIUM**
- **Status:** Confirmed Bug
- **Affected Files & Lines:**
  - `app/dashboard/page.tsx:24-31` (`.range(0, 49)`)
  - `components/DashboardClient.tsx:199, 480-491, 665-745`
- **Technical Evidence:** `DashboardPage` queries only the first 50 rows (`range(0, 49)`), and `DashboardClient` computes `stats = computeDashboardStats(cards)` in client memory over `cards` (initially those 50 rows). Filter tab badges (`All`, `Active`, `Expired`, `Paused`, `Trash`) and KPI cards (`Lifetime NFC & QR taps`, `Top Standee`) show partial counts whenever `totalCount > 50`.
- **Root Cause:** Client-side aggregation was retained unchanged when 50-row pagination was introduced in Phase 5.
- **Business Impact:** Misleading analytics (`Total Scans`, `Active` count, `Top Standee`) once the platform manages `> 50` businesses.
- **Recommended Solution:** Add a lightweight SQL RPC (`get_dashboard_summary()` returning `total_active`, `total_paused`, `total_expired`, `total_archived`, `total_scans`, and `top_card` across all non-deleted rows) called alongside the paginated query in `app/dashboard/page.tsx`.
- **Effort:** Small (2 hours)
- **Verification:** Seed `75` standees in staging and confirm `All`, `Active`, `Trash`, and `Lifetime Scans` match Postgres `COUNT`/`SUM` totals on initial page load.

#### `MED-06` — Hardcoded `+91` Country Code Assumption for 10-Digit WhatsApp Numbers
- **Severity:** **MEDIUM**
- **Status:** Confirmed Logic Limitation
- **Affected Files & Lines:** `lib/qr-modes.ts:252-258` (`if (digits.length === 10) return '91' + digits`)
- **Technical Evidence:** Any 10-digit WhatsApp phone number entered without a `+` country prefix automatically receives `91` (India), breaking US/UK/EU/Sri Lanka/UAE 10-digit local numbers unless the admin manually enters `+1...` / `+44...` / `+94...`. (Also note `AllInOneHubBuilder.tsx:49` defaults phone inputs to `"+91 "`.)
- **Root Cause:** Region-specific default built for initial Indian clientele.
- **Business Impact:** Misrouted WhatsApp chat QR links (`wa.me/91...`) for non-Indian commercial clients if admins omit `+`.
- **Recommended Solution:** Keep optional country selector or configurable default prefix (`NEXT_PUBLIC_DEFAULT_COUNTRY_CODE`, defaulting to `91`) and show live normalized `wa.me/<digits>` preview right below every WhatsApp input.
- **Effort:** Small (1–2 hours)
- **Verification:** Unit tests in `lib/qr-modes.test.ts` with explicit `+1...`, `+94...`, and bare 10-digit inputs.

#### `MED-07` — Missing Commercial CRM UI for Existing `public.clients` & `public.admin_audit_logs` Tables
- **Severity:** **MEDIUM**
- **Status:** Missing Feature / Partial Wiring
- **Affected Files & Lines:**
  - `supabase/migrations/2026121503_phase4_db_qr_reliability.sql:49-105, 328-446` (`public.clients`, `cards.client_id`, `public.admin_audit_logs`)
  - `lib/types.ts:22, 27-38` (`ClientProfile` defined, unused)
- **Technical Evidence:** Schema tables, indexes, RLS policies, and audit triggers (`cards_audit_mutation`) are defined in Phase 4 SQL, and `ClientProfile` exists in `lib/types.ts`, yet zero pages or components query `public.clients`, assign `cards.client_id`, or display `public.admin_audit_logs`.
- **Root Cause:** Phase 4 deferred UI CRM wiring while establishing DB integrity first.
- **Business Impact:** Standees for the same multi-location client cannot be grouped under one client account in the UI, and admins must open Supabase Dashboard to inspect who paused/renamed/archived a standee.
- **Recommended Solution:** Add a lightweight Client selector/drawer (optional `client_id` link when creating/editing standees & menus) and an admin-only Audit Log drawer/filter.
- **Effort:** Medium (1–2 days)
- **Verification:** Create a client record, link two standees, verify client export & audit log feed in staging.

#### `MED-08` — Unresolved Transitive `terser` Vulnerability (`GHSA-6jpm-p5cq-9q44`) & Unused Runtime Deps (`gsap`/`lenis`)
- **Severity:** **MEDIUM** (Build Dependency / Bloat)
- **Status:** Confirmed
- **Affected Files & Lines:** `package.json:15, 18, 19, 27` (`@gsap/react`, `gsap`, `lenis`, `@opennextjs/cloudflare`)
- **Technical Evidence:**
  - `npm audit` flags moderate `terser` vulnerability (`GHSA-6jpm-p5cq-9q44`) pulled transitively through `@opennextjs/cloudflare` -> `@opennextjs/aws` -> `@node-minify/terser` (`devDependency` only; does not ship in runtime Worker unless sourcemaps are exposed—and `opennextjs` outputs standard server worker).
  - `gsap`, `@gsap/react`, and `lenis` remain installed purely for admin dashboard/login entrance reveals (`SmoothScrollProvider.tsx`, `useEditorialReveal.ts`), adding unnecessary bundle weight to admin views (`44bcztfe-4hcr.js`, `06iwcv6pg3e0j.js`, `10o_bkq9x8d8r.js`) and breaking clean Tailwind-only styling consistency.
- **Recommended Solution:** Track `@opennextjs/cloudflare` upstream updates for `terser`; optionally replace `useEditorialReveal` + `SmoothScrollProvider` on admin views with lightweight CSS transitions and uninstall `gsap`, `@gsap/react`, and `lenis` to shrink admin JS bundles.
- **Effort:** Small (1–2 hours)

---

### LOW Severity Issues & Code Cleanup

#### `LOW-01` — Legacy `upi` / `wifi` Creator State & Monolithic `CardCreatorClient.tsx` (`2,286` lines)
- **Affected Files:** `components/CardCreatorClient.tsx` (lines ~90–96, ~1444–1610), `lib/qr-modes.ts` (lines 430–595)
- **Evidence:** `upi` and `wifi` creation buttons were hidden from the UI selector in Phase 3 (`POT-02`), while their form state and legacy creator JSX remain inside `CardCreatorClient.tsx`. Keep public read renderers (`PublicAllInOneHub`, `qr-modes` parsers) for any pre-existing printed QR codes, and extract mode form panels into focused subcomponents when cleaning up.

#### `LOW-02` — Legacy Root SQL Scripts (`supabase-billing-setup.sql`, etc.) & Empty `public/` Folder
- **Affected Files:** `supabase-billing-setup.sql`, `supabase-setup.sql`, `supabase-subscription-migration.sql`, `supabase-menus-migration.sql`, `public/` (empty), `design-system/MASTER.md`.
- **Evidence:** `supabase-billing-setup.sql` documents removed invoice/billing tables (`billing_profiles`, `invoices`, `invoice_items`), while `supabase/migrations/` holds canonical timestamped migrations. Keeping old un-namespaced SQL scripts at repo root risks accidental execution of older permissive RLS scripts (`supabase-setup.sql`).

#### `LOW-03` — Static `"Qrnova"` Metadata / `scan-guard.ts` Unused `"menu"` Dead Branches & `next/image` Unoptimized
- **Affected Files:** `next.config.ts:27` (`unoptimized: true`), `lib/edge-cache.ts:1`, `lib/supabase/scan.ts:9`, `lib/supabase/proxy.ts:18`.
- **Evidence:** `images: { unoptimized: true }` means client-uploaded logos (`LogoUploader.tsx`, up to `5 MB`) and future menu food images are served verbatim at uploaded resolution (mitigated partially by `86400s` CDN cache headers in `/media/logos/[...path]`, though client-side downscaling in `LogoUploader.tsx` to `512px` WebP/PNG is strongly advised).

#### `LOW-04` — In-Process Backup Script Missing `menus.json` Once Service 2 Is Re-Enabled
- **Affected Files:** `.github/workflows/daily-backup.yml:101-106, 113-116`
- **Evidence:** `daily-backup.yml` runs `pg_dump` (which includes `public.menus` if it exists in Postgres), **but** explicitly snapshots only `cards`, `slug_aliases`, `clients`, and `admin_audit_logs` under `json/` and only `business-logos` under `storage/`. Once Service 2 (Digital Menus + Dish Photos) is restored, add `menus` to the JSON snapshot loop and include menu photos bucket/folder in storage export.

---

## Detailed Audit Sections

### 1. Complete Codebase Audit
- **Verified Passes:**
  - `node --test --experimental-strip-types lib/*.test.ts`: **45/45 tests passing** across 8 test suites (`cards.test.ts`, `cards-export.test.ts`, `edge-cache.test.ts`, `file-download.test.ts`, `media.test.ts`, `qr-modes.test.ts`, `review-link.test.ts`, `scan-guard.test.ts`, `supabase-admin-proxy.test.ts`, `supabase-config.test.ts`).
  - `npx tsc --noEmit`: **0 errors** across app, components, and libs.
  - `npm run lint`: **0 errors, 0 warnings** (`eslint-config-next/core-web-vitals` + `typescript`).
- **Active Routes (`app/`):**
  - `/` -> auth-checked redirect (`/dashboard` or `/login`).
  - `/login` -> admin password login (`LoginForm.tsx`).
  - `/dashboard` -> paginated (`50`/page) Standee Fleet overview + `StandeeDirectorySection` + `EditCardModal` + `CardPreviewModal` + CSV/JSON export.
  - `/cards/new` -> `CardCreatorClient` (`google_review`, `all_in_one`, `vcard`, `instagram`, `whatsapp`).
  - `/[slug]` and `/q/[slug]` -> SSR dynamic resolver (`resolve_card_destination` -> legacy fallback -> `resolve_slug_alias` `308` -> `PublicAllInOneHub` / `PublicContactCard` / safe HTTP redirect + async `after()` scan recording).
  - `/media/logos/[...path]` -> safe storage proxy to `business-logos` with `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` and `X-Content-Type-Options: nosniff`.
  - `/supabase` & `/supabase/[...path]` -> reverse proxy forwarding `/auth/v1/*`, `/rest/v1/*`, `/storage/v1/*` with `8s` timeout and `530` retry.
  - `/api/resolve-review-link` (`POST`), `/api/cache/purge` (`POST`).
  - **Paused/Disabled Routes:** `/menus` (`307` -> `/dashboard`), `/menu/[slug]` (`404`), `/api/parse-menu` (`410`).

### 2. Security & Vulnerability Audit (OWASP Alignment)
- **Protected Controls Confirmed:**
  - **SQL Injection:** Parameterized Supabase client queries + RPCs (`resolve_card_destination`, `resolve_slug_alias`) using bound parameters (`plpgsql` `set search_path = ''`).
  - **XSS:** Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or JSX SVG data-URI injection; CSP in `next.config.ts` (`object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`).
  - **Open Redirect & Unsafe Protocols:** `isSafeHttpUrl`, `normalizeDestinationUrl`, `normalizeSocialPlatformProfile`, `sanitizeSafeLogoUrl`, and `buildSafeMailtoHref` block `javascript:`, `data:`, `vbscript:`, CRLF injection, and protocol-relative `//` URLs.
  - **SSRF:** `/api/resolve-review-link` (`lib/review-link.ts`) uses bounded `redirect: "manual"` loops (max 5 hops) validating `https:` and Google domain allowlist on every hop including `previewUrl`.
  - **Storage Abuse:** `2026121501` removed `image/svg+xml` from `business-logos` bucket MIME allowlist; `LogoUploader.tsx` restricts uploads to PNG/JPG/WebP `< 5 MB`.
  - **Public Scan Abuse:** `increment_card_scan` is revoked from `anon`/`authenticated` (`2026121502`), called only via server `after()` using `SUPABASE_SERVICE_ROLE_KEY`, guarded by `HttpOnly; SameSite=Lax` 1h dedup cookie and bot/prefetch header checks in `lib/supabase/proxy.ts`.
  - **Auth Proxy Hardening:** `/supabase/*` blocks `/auth/v1/signup`, `/auth/v1/admin`, and `..` traversal (`403`); `lib/supabase/proxy.ts` fails closed on session verification errors.
- **Confirmed Gaps:** Missing admin MFA (`aal2`) (`MED-01`), missing `Origin` verification on mutating `/api/*` (`MED-03`), hardcoded production fallback URL (`MED-02`), and unverified live Supabase RLS state (`HIGH-01`).

### 3. Supabase Database Audit
- **Verified Schema & RLS (In Local Migrations):**
  - `public.admin_users`, `public.is_platform_admin()`, `public.cards`, `public.menus`, `public.clients`, `public.slug_aliases`, `public.admin_audit_logs`.
  - Foreign keys on `cards.user_id` and `menus.user_id` upgraded to `ON DELETE RESTRICT` (`2026121503`) preventing cascading account-wipe data loss.
  - Append-only audit triggers (`cards_audit_mutation`, `menus_audit_mutation`) ignore `scan_count`-only updates so scan traffic never bloats `admin_audit_logs`.
- **Confirmed Gaps:** `cards.slug` / `menus.slug` lack case-insensitive `UNIQUE (lower(slug))` index (`HIGH-03`), frontend queries retain `.eq("user_id", ...)` blocking multi-admin expansion (`HIGH-02`), legacy `supabase-billing-setup.sql` tables (`billing_profiles`, `invoices`, `invoice_items`) still exist if previously created in production, and live DB policies/indexes could not be queried during audit-only mode (`HIGH-01`).

### 4. Permanent QR Code & Data Integrity Audit
- **Preserved Guarantees:** Every printed QR encodes `https://qrnova.online/<slug>` (or `/q/<slug>`), governed by canonical `resolveCanonicalOrigin` (`NEXT_PUBLIC_SITE_URL`) so Vercel/Cloudflare preview URLs never leak into exported PNGs (`lib/cards.ts:90`). Renaming a slug records `old_slug -> target_id` in `slug_aliases` and serves HTTP `308 Permanent Redirect`. Deleting uses soft-delete (`deleted_at`), reserving the `slug` and permitting instant restore. Logos use canonical `/media/logos/<user_id>/<file>` paths resolved dynamically against whichever Supabase project is active.
- **Risks Identified:** `HIGH-03` (`lower(slug)` collision risk & lack of DB guard against reclaiming an active `slug_aliases.old_slug`) and `HIGH-01` (unverified live application of `2026121503` in production Postgres).

### 5. Performance & Scalability Audit (100 to 10,000 Business Clients)

**Verified Official Free-Tier Infrastructure Limits (`search_web`):**
- **Cloudflare Workers Free:** **100,000 requests/day** (account-wide, resets 00:00 UTC), **10 ms CPU/invocation**, **50 subrequests/request**, **128 MB RAM**, **64 MiB bundle limit**.
- **Supabase Free:** **500 MB database**, **5 GB egress** per billing cycle, **1 GB storage**, **50,000 Auth MAUs**, **2 active projects**, **auto-pauses after 7 days inactivity**.

**Explicit Traffic & Capacity Modeling:**
*Assumptions per business client (QR standee + Digital Menu when restored):*
- Average normal traffic: **15 QR scans/day/business** (`1.5` Worker requests/scan average including `/media/logos` misses or cached static assets = `~22` Worker invocations/business/day; `~3–4 KB` DB/HTML egress + `~30 KB` uncached logo egress on cold cache).
- Ad/promo campaign spike (`5x` burst across 20% of clients or viral restaurant launch).
- Postgres row size: `~1.5 KB`/card + `~4–8 KB`/menu (without SVG bloat) + `~100 KB` compressed business logo in Storage.

| Client Scale | Estimated DB + Storage Size | Normal Daily Worker Requests | Ad-Spike Daily Requests (`5x`) | Bottleneck & Upgrade Threshold |
| --- | --- | --- | --- | --- |
| **100 Clients** | `~0.5–1 MB` DB / `~10 MB` Storage | `~2,200 / day` | `~11,000 / day` | Fits comfortably on **Cloudflare Free + Supabase Free** (watch 7-day inactivity pause in staging only; daily traffic keeps prod awake). |
| **500 Clients** | `~3–5 MB` DB / `~50 MB` Storage | `~11,000 / day` | `~55,000 / day` | Fits **Free tiers** normally; ad spikes approach ~55% of Cloudflare's `100k/day` limit. Turn on `ENABLE_EDGE_QR_CACHE=true`. |
| **1,000 Clients** | `~8–10 MB` DB / `~100 MB` Storage | `~22,000 / day` | `~110,000 / day` (**Over Free Cap**) | **First Upgrade Threshold:** Viral campaign or menu browsing spikes breach **Cloudflare Workers Free `100k req/day`** (`$5/mo` Workers Paid gives 10M included reqs/month + 30s/5m CPU headroom). |
| **3,000 Clients** | `~25–30 MB` DB / `~300 MB` Storage | `~66,000 / day` | `~330,000 / day` (**Over Free Cap**) | **Requires Cloudflare Workers Paid (`$5/mo`)** + **Supabase Pro (`$25/mo`, 250 GB egress)** once uncached logos/menu images/API scans exceed `5 GB/mo` (`~167 MB/day`) egress or require reliable pooled concurrency. |
| **10,000 Clients** | `~80–120 MB` DB / `~1 GB+` Storage | `~220,000 / day` (**Over Free Cap**) | `~1,100,000 / day` | **Requires Cloudflare Workers Paid + KV/Cache Tier** and **Supabase Pro** (storage approaches Free `1 GB` limit with logos + dish photos; DB egress exceeds `5 GB/mo`; `after()` + Supavisor connection pooling required for burst concurrency). |

*(All figures above are architectural estimates derived from verified platform limits and observed payload/asset counts; actual throughput must be measured via safe staging k6/Artillery load tests, never against production.)*

### 6. Feature Cleanup Audit
- **Already Removed cleanly:** Invoice/receipt maker (`/bills`, `/tracker`, `/settings`, `/cards`, `/design-preview`), `jspdf`, `html-to-image`, and unused starter SVGs.
- **Remaining Cleanup Targets (No Action Taken During Audit):**
  - `supabase-billing-setup.sql` (root legacy SQL for removed `billing_profiles`, `invoices`, `invoice_items` tables) plus `supabase-setup.sql` / `supabase-subscription-migration.sql` / `supabase-menus-migration.sql` (superseded by `supabase/migrations/`).
  - Unused `upi` and `wifi` form state/UI inside `components/CardCreatorClient.tsx` (~lines `1444–1610`), while preserving read-only rendering in `PublicAllInOneHub.tsx` and `lib/qr-modes.ts` so legacy printed QR standees never break (`POT-02`).
  - Optional removal of `gsap`, `@gsap/react`, and `lenis` from admin studio views (`AppShell.tsx`, `LoginForm.tsx`, `SmoothScrollProvider.tsx`, `useEditorialReveal.ts`) in favor of CSS transitions.
  - Decide cleanly whether `/menus`, `/menu/[slug]`, and `/api/parse-menu` stubs are rebuilt immediately for Service 2 (`MISS-01`) rather than left as dead `404`/`410` endpoints.

### 7. UI/UX & Functionality Audit
- **Working Service 1 Flows (Code-Verified):**
  - Multi-mode standee creation (`google_review`, `all_in_one`, `vcard`, `instagram`, `whatsapp`), Google Review shortlink/Place ID extraction, custom QR styling + print-ready `1000×1200px` PNG (`downloadPrintReadyQrPng`), Safari iOS Home Screen WebClip save sheet (`lib/file-download.ts`), extended social links (`facebook`, `youtube`, `x_twitter`, `social_link`), vCard 3.0 `.vcf` export, `tel:` & `wa.me` links, Trash/Restore, and CSV/JSON export.
- **Broken / Missing Functionality:**
  - **Missing Service 2:** Digital QR menu studio, live customer menu, category filters, search, dish photos, cart, and WhatsApp ordering (`MISS-01`).
  - **Stats Accuracy >50 Standees:** `/dashboard` summary cards reflect only loaded rows (`MED-05`).
  - **Non-Indian Phone Formatting:** Bare 10-digit WhatsApp inputs auto-prepend `91` (`MED-06`).
  - **Client-Side Logo Optimization:** `LogoUploader.tsx` uploads up to 5 MB raw PNG/JPG without client-side resize (`LOW-03`).
- **Limitation:** Browser/mobile visual QA (`375×812` & `1440×900` Playwright pass) was not executed during this audit-only review.

### 8. Backup & Disaster Recovery Audit
- **Present in Repo:**
  - Private Git source control (`github.com` remote configured), CI workflow (`.github/workflows/ci.yml`).
  - Daily automated backup workflow (`.github/workflows/daily-backup.yml` at `02:00 UTC` + `workflow_dispatch`), exporting `postgres.dump`, JSON snapshots (`cards`, `slug_aliases`, `clients`, `admin_audit_logs`), and `business-logos` storage (`scripts/backup-storage-logos.mjs`), compressed and encrypted with AES-256 GPG + `.sha256`, verifying decryption in CI, pruning `>30d` backups in Cloudflare R2 and/or Private Google Drive, and notifying on `failure()`.
  - Step-by-step `DISASTER_RECOVERY.md` covering separate recovery for Postgres, Auth admin account/UID, `business-logos` storage, and `.env` / Cloudflare Secrets.
- **Remaining Gaps:** Secrets & destinations are unverified in GitHub Actions until configured; no staging `pg_restore` drill has been run yet; and `.github/workflows/daily-backup.yml` will need `menus` added back to its explicit JSON snapshot list once Service 2 is restored (`LOW-04`).

### 9. Production & Deployment Audit
- Cloudflare Workers (`wrangler.jsonc`) with `nodejs_compat` and `.open-next/worker.js` is clean, `.gitignore` excludes all `.env*` and `.dev.vars` secrets, CI gates PRs to `staging` and `main`, and `lib/supabase/config.ts` prevents accidental staging-to-prod traffic when `APP_ENV=staging`.
- **Gaps:** No automated runtime error tracking (e.g., Sentry / Cloudflare Logpush / Workers Analytics Engine alert), no external uptime monitor (`UptimeRobot` / Cloudflare Healthchecks) hitting `/login` or a sentinel `/[slug]`, and no Dependabot PR schedule (`github/dependabot.yml`) configured yet.

### 10. Commercial SaaS Readiness
- **Ready Foundations:** Canonical permanent QR URLs, `slug_aliases` `308` redirects, soft-delete Trash/Restore, subscription `start_date`/`end_date` enforcement + +1 Year quick renew, CSV/JSON client export, and audit trigger infrastructure in Postgres (`2026121503`).
- **Missing Before Onboarding Paying Clients at Scale:**
  1. Restore & finish **Service 2 (Digital QR Menu + Cart & WhatsApp Ordering)**.
  2. Fix multi-admin `.eq("user_id")` filters (`HIGH-02`) and add MFA (`MED-01`).
  3. Build `/clients` grouping & audit-log viewer over existing `public.clients` & `public.admin_audit_logs` tables (`MED-07`).
  4. Fix >50 row dashboard summary totals (`MED-05`) and international WhatsApp country prefix (`MED-06`).
  5. Apply & verify `2026121401`–`2026121503` + `case-insensitive lower(slug)` index (`HIGH-01`, `HIGH-03`) and execute one full backup + staging restore drill.

---

## Areas That Could Not Be Verified (Audit-Only Boundaries)
1. **Live Production Supabase Project:** Exact applied migrations, `pg_policies`, `pg_proc` function permissions, orphaned rows, duplicate slugs (`lower(slug)`), and storage bucket settings in production.
2. **Live Cloudflare (`stackvault`) Runtime:** Bound secrets (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_UPSTREAM_URL`, `NEXT_PUBLIC_SITE_URL`, `ADMIN_USER_IDS`, `ENABLE_EDGE_QR_CACHE`), custom domain DNS/SSL settings, and live Worker CPU/response timings.
3. **Live GitHub Actions Backups:** Configured repository secrets (`SUPABASE_DB_URL`, `BACKUP_ENCRYPTION_PASSPHRASE`, R2/Google Drive credentials, webhook alert) and an executed backup + `pg_restore` drill.
4. **Live Browser & Mobile Hardware Rendering:** Visual `375×812` & `1440×900` responsiveness across extended social hubs, iOS Safari Home Screen WebClip file export behavior, and live Google Review shortlink resolution.
