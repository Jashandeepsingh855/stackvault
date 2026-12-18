# Prioritized Implementation Roadmap — QRNova Commercial Launch

**Baseline Commit:** `33d7158` (`main` branch)  
**Target Product:** Commercial dual-service QR platform (**Service 1:** All-in-One Dynamic QR Standees/Hubs + **Service 2:** Digital QR Menu with Cart & WhatsApp Ordering), hardened for thousands of business clients.

> Every phase below begins from the **verified current state at commit `33d7158`**—preserving prior Phases 1–4 security/DB work, billing removal, backup workflows, and existing printed QR URLs (`/<slug>`, `/q/<slug>`).

---

## Roadmap Overview

- **Phase 1:** Verify Production Database State & Establish Staging Parity (Safe Baseline)
- **Phase 2:** Resolve Critical Auth, Multi-Admin & DB Uniqueness Issues (`HIGH-01`, `HIGH-02`, `HIGH-03`, `MED-01`–`03`)
- **Phase 3:** Remove Remaining Legacy SQL / UI Dead Weight (`LOW-01`, `LOW-02`, `MED-08`)
- **Phase 4:** Complete Commercial CRM Wiring & Dashboard Aggregate Accuracy (`MED-05`, `MED-06`, `MED-07`)
- **Phase 5:** Upgrade Multi-POP Caching, Image Resizing & Scalability Guardrails (`MED-04`, `LOW-03`)
- **Phase 6:** Execute First Live Encrypted Backup & Staging Disaster Recovery Drill (`LOW-04`)
- **Phase 7:** Restore & Complete Service 2 — Digital QR Menu with Cart & WhatsApp Ordering (`MISS-01`)
- **Phase 8:** Full Pre-Launch Security, Browser QA, Restoration & Staging Load Testing

---

## Phase 1: Verify Production Database State & Establish Staging Parity

**Goal:** Eliminate blind spots between local migrations (`2026121401`–`2026121504`) and the live Supabase database + Cloudflare `stackvault` environment before changing any code.

### Prerequisites
- Read-only SQL Editor access to production Supabase and Cloudflare Dashboard (`stackvault`).
- Isolated staging Supabase project + `staging` Git branch configured.

### Implementation Steps
1. Run `scripts/audit-live-state.sql` (read-only) in production Supabase SQL Editor to inspect `pg_policies`, `cards` / `menus` / `clients` / `slug_aliases` / `admin_users` schema state, case-insensitive slug duplicates (`select lower(slug), count(*) from public.cards group by 1 having count(*) > 1`), and `increment_card_scan` RPC grants.
2. Apply any unapplied migrations (`2026121401` through `2026121503`, plus `2026121504` if `menus` exists) on both `staging` and `production` Supabase projects.
3. Verify Cloudflare `stackvault` runtime secrets (`SUPABASE_UPSTREAM_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL=https://qrnova.online`, `ADMIN_USER_IDS`, `ADMIN_EMAILS`).

### Risks & Mitigations
- *Risk:* Duplicate mixed-case slugs already exist in `public.cards`. *Mitigation:* Audit with read-only `GROUP BY lower(slug)` before adding unique indexes in Phase 2.

### Rollback Strategy
- Pure read-only verification + idempotent additive migrations (`add column if not exists`, `create table if not exists`); zero destructive drops.

### Acceptance Criteria
- [ ] `scripts/audit-live-state.sql` confirms zero unintended public RLS policies, `increment_card_scan` restricted to `service_role`, and `admin_users` seeded.
- [ ] Separate `staging` branch builds cleanly via `.github/workflows/ci.yml` against the staging Supabase project.

---

## Phase 2: Resolve Auth, Multi-Admin & DB Uniqueness Issues

**Goal:** Close `HIGH-02`, `HIGH-03`, `MED-01`, `MED-02`, and `MED-03` without affecting active QR resolution.

### Prerequisites
- Phase 1 live audit complete; `SUPABASE_UPSTREAM_URL` verified set in Cloudflare environments.

### Implementation Steps
1. **Case-Insensitive Slug Uniqueness & Alias Collision Guard (`HIGH-03`):**
   - Create forward-only migration `supabase/migrations/YYYYMMDD01_lower_slug_uniqueness.sql` adding:
     - `create unique index if not exists cards_lower_slug_uidx on public.cards (lower(slug))` (and `menus_lower_slug_uidx` on `public.menus`)
     - `BEFORE INSERT OR UPDATE` trigger normalizing `new.slug = lower(trim(new.slug))` and preventing inserting a `cards.slug` that collides with an active `slug_aliases.old_slug` unless explicitly migrated.
2. **Multi-Admin Query Parity (`HIGH-02`):**
   - Remove leftover `.eq("user_id", ...)` filters from `app/dashboard/page.tsx`, `components/DashboardClient.tsx`, and `components/EditCardModal.tsx` so any admin authorized by `public.is_platform_admin()` manages all client records uniformly.
3. **Admin MFA (`aal2`), Env Fallback Removal & API `Origin` Check (`MED-01`, `MED-02`, `MED-03`):**
   - Add TOTP MFA challenge flow in `components/LoginForm.tsx` / `/login` and require `aal === 'aal2'` in `lib/supabase/proxy.ts` and `public.is_platform_admin()` once admin TOTP is enrolled.
   - Remove `DEFAULT_SUPABASE_UPSTREAM_URL` from `lib/supabase/config.ts` so misconfigured deployments fail closed cleanly.
   - Add shared `assertSameOriginRequest(request)` check to `/api/cache/purge` and `/api/resolve-review-link`.

### Risks & Mitigations
- *Risk:* Enforcing `aal2` in Postgres RLS before enrolling TOTP locks out the admin user. *Mitigation:* Enroll TOTP in Supabase Auth dashboard and test on `staging` first; gate `aal2` RLS check behind an explicit final SQL step after enrollment verification.

### Rollback Strategy
- Revert migration's `is_platform_admin()` `aal2` line via SQL Editor if TOTP device is lost (requires recovery codes stored offline); code changes revert cleanly via PR rollback.

### Acceptance Criteria
- [ ] Two distinct admin users in `public.admin_users` can view/edit the same standees.
- [ ] Mixed-case duplicate slugs (`Cafe` vs `cafe`) and alias collisions are blocked by Postgres.
- [ ] `aal1` session cannot mutate `/dashboard` or API routes; cross-origin `POST` receives `403`.

---

## Phase 3: Remove Remaining Legacy SQL & UI Dead Weight

**Goal:** Eliminate confusing legacy artifacts (`LOW-01`, `LOW-02`, `MED-08`) while preserving all existing printed QR standees (`upi`/`wifi`).

### Prerequisites
- Phase 2 merged to `staging`.

### Implementation Steps
1. Archive or delete superseded root SQL scripts (`supabase-billing-setup.sql`, `supabase-setup.sql`, `supabase-subscription-migration.sql`, `supabase-menus-migration.sql`) so operators follow `supabase/migrations/` exclusively. *(Do NOT drop live production tables unless explicitly backed up and verified unused.)*
2. Remove dead `upi` and `wifi` creator state/form code inside `components/CardCreatorClient.tsx` and split `CardCreatorClient.tsx` (`2,286` lines) into mode-focused form modules—keeping read-only `upi`/`wifi` parsers and renderers in `lib/qr-modes.ts` & `PublicAllInOneHub.tsx` intact so old printed QR codes keep working.
3. Optionally replace `SmoothScrollProvider` (`lenis`) and `useEditorialReveal` (`gsap`, `@gsap/react`) on admin views with clean CSS transitions and `npm uninstall gsap @gsap/react lenis` to simplify dependencies and shrink admin chunks.
4. Track `@opennextjs/cloudflare` releases to resolve the build-time `terser` transitive advisory (`GHSA-6jpm-p5cq-9q44`).

### Risks & Mitigations
- *Risk:* Breaking a legacy `upi`/`wifi` printed standee. *Mitigation:* Cover `parseAllInOneHubPayload` and `describeCardDestination` for legacy `upi`/`wifi` payloads in `lib/qr-modes.test.ts`.

### Rollback Strategy
- Pure frontend refactoring; revert PR on GitHub.

### Acceptance Criteria
- [ ] Zero legacy billing SQL files remain at repo root.
- [ ] `CardCreatorClient.tsx` modularized under ~600 lines per component; `lib/*.test.ts`, `tsc`, `lint`, and `cf:build` pass.

---

## Phase 4: Complete Commercial CRM Wiring & Dashboard Accuracy

**Goal:** Close commercial operations gaps (`MED-05`, `MED-06`, `MED-07`) so managing 100s–1,000s of paying local businesses is accurate and fast.

### Prerequisites
- Phase 2 complete (`clients` & `admin_audit_logs` tables applied in DB).

### Implementation Steps
1. **Accurate >50-Row Dashboard Stats (`MED-05`):**
   - Add Postgres RPC `get_dashboard_summary()` returning exact counts (`total_active`, `total_paused`, `total_expired`, `total_scheduled`, `total_archived`, `total_scans`, `top_card_id`) and load it in `app/dashboard/page.tsx` so summary cards and filter tab badges are 100% accurate past 50 standees.
2. **Client Grouping (`public.clients`) & Audit Log Viewer (`MED-07`):**
   - Add lightweight Client Management UI (`/clients` or drawer on `/dashboard`) and optional `client_id` selector on `CardCreatorClient` / `EditCardModal`.
   - Expose read-only `public.admin_audit_logs` timeline in an admin Activity drawer on `/dashboard` so archive/restore/slug-rename history is visible without opening Supabase.
3. **Configurable Default Country Code (`MED-06`):**
   - Replace hardcoded `91` bare 10-digit fallback in `lib/qr-modes.ts` with configurable `NEXT_PUBLIC_DEFAULT_COUNTRY_CODE` (defaulting to `91`) and show explicit normalized `wa.me/<digits>` preview + country code hint in builder inputs.

### Risks & Mitigations
- *Risk:* Adding client assignment complicates quick standee creation. *Mitigation:* Keep `client_id` nullable/optional with fast "Inline Create Client" so 1-click single-standee creation stays frictionless.

### Rollback Strategy
- Nullable `client_id` and read-only audit drawer are additive and reversible without altering QR routes (`/[slug]`).

### Acceptance Criteria
- [ ] Dashboard KPI tiles match database totals accurately when `> 50` standees exist.
- [ ] Admins can group multiple QR standees under one client record and inspect recent audit events.
- [ ] Non-Indian WhatsApp numbers with explicit country codes normalize accurately without `+91` corruption.

---

## Phase 5: Upgrade Multi-POP Caching, Image Resizing & Scalability Guardrails

**Goal:** Prepare the edge layer and media pipeline (`MED-04`, `LOW-03`) to sustain `1,000–10,000` business clients and ad-driven traffic spikes.

### Prerequisites
- Phase 1–4 deployed to `staging`.

### Implementation Steps
1. **Client-Side Logo Downscaling (`LOW-03`):**
   - Resize uploaded logos client-side in `components/LogoUploader.tsx` (max `512×512px`, WebP/PNG) before uploading to `business-logos` to slash Supabase Storage footprint and `5 GB` Free egress consumption.
2. **Global Edge Cache Layer (`MED-04`):**
   - Replace single-POP `caches.default` fallback in `lib/edge-cache.ts` with an optional **Cloudflare KV** binding (`QR_EDGE_CACHE`) when deployed to scale, so `POST /api/cache/purge` clears/updates stale QR slugs globally within ~1–60 seconds rather than per-POP.
3. **Monitoring & Cloudflare Plan Rules:**
   - Configure Cloudflare WAF rate limits on `/login`, `/api/*`, and `/supabase/auth/v1/*`.
   - Set uptime health checks and Sentry/Logpush error alerting.
   - Budget transition to **Cloudflare Workers Paid (`$5/mo`)** before exceeding `100,000 req/day` (~1,000 clients under campaign bursts) and **Supabase Pro (`$25/mo`)** before approaching `5 GB` egress / `500 MB` DB / `1 GB` storage (~2,500–3,000 clients).

### Risks & Mitigations
- *Risk:* KV eventual consistency (~60s) shows brief stale pause state. *Mitigation:* Keep short KV TTL + immediate client purge, and upgrade critical status updates seamlessly.

### Rollback Strategy
- Toggle `ENABLE_EDGE_QR_CACHE=false` in Cloudflare env vars to revert immediately to direct Supabase RPC resolution.

### Acceptance Criteria
- [ ] Uploaded 4 MB logo automatically compresses under ~80 KB before Storage upload.
- [ ] Purging a slug invalidates cached QR reads globally across edge regions.

---

## Phase 6: Execute First Live Encrypted Backup & Staging Recovery Drill

**Goal:** Prove `.github/workflows/daily-backup.yml` and `DISASTER_RECOVERY.md` end-to-end before onboarding commercial clients.

### Prerequisites
- GitHub Actions secrets configured (`SUPABASE_DB_URL` Session Pooler URI, `BACKUP_ENCRYPTION_PASSPHRASE`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, Cloudflare R2 `qrnova-backups` / Google Drive, `ALERT_WEBHOOK_URL`).

### Implementation Steps
1. Trigger `.github/workflows/daily-backup.yml` manually (`skip_upload: false`) and confirm `.tar.gz.gpg` + `.sha256` appear in Cloudflare R2 (`qrnova-backups/daily/`) and/or Google Drive.
2. Simulate a failure run (e.g., invalid test dispatch or secret check) to confirm `ALERT_WEBHOOK_URL` fires immediately.
3. Run a full staging restore drill following `DISASTER_RECOVERY.md` onto a clean staging Supabase project (`2026121401`–`2026121504` + `pg_restore` + `business-logos` re-upload) and verify every test `/<slug>`, `308` alias, and `/media/logos/...` URL resolves identically.
4. Verify daily automated runs stay green for 3 consecutive days.

### Risks & Mitigations
- *Risk:* Supabase direct Postgres port fails on IPv4 GitHub runners. *Mitigation:* Ensure `SUPABASE_DB_URL` uses Supabase's IPv4 Session Pooler (`*.pooler.supabase.com:5432`).

### Rollback Strategy
- Read-only backup workflow has zero mutation effect on production.

### Acceptance Criteria
- [ ] Encrypted daily backup verified downloadable and decryptable with matching SHA-256.
- [ ] Full staging `pg_restore` + logo restore preserves 100% of printed QR slugs and assets.

---

## Phase 7: Restore & Complete Service 2 — Digital QR Menu with Cart & WhatsApp Ordering

**Goal:** Deliver the complete Service 2 product scope (`MISS-01`, `LOW-04`) matching QRNova's visual language while maintaining zero impact on printed Service 1 QR codes.

### Prerequisites
- Phases 1–6 verified cleanly on `staging`.
- Confirm `public.menus` + `2026121504_phase5_strip_svg_and_perf.sql` applied on staging and production.

### Implementation Steps
1. **Menu Studio & Data Layer (`/menus`, `lib/menus.ts`, `lib/menu-store.ts`):**
   - Restore `MenuStudioClient` navigation link in `components/AppShell.tsx` and `/menus` workspace with multi-admin RLS support (`is_platform_admin()`), locked saved slugs + confirmed `slug_aliases` `308` support, Trash/Restore, subscription `start_date`/`end_date`, `50`-row pagination, and client-side SVG fallback generation (zero SVG bloat persisted in `menus.sections` JSONB).
   - Restore optional AI Menu Importer (`/api/parse-menu`) with `compressMenuUploadIfNeeded` (`<= 5 MB` upload budget) and strict `requireAdminApiContext()` + `assertSameOriginRequest`.
2. **Customer Digital Menu (`/menu/[slug]`, `PublicMenuView.tsx`) + Cart & WhatsApp Ordering:**
   - Render mobile-first (`375×812`) category chips, real-time dish search, veg/non-veg/egg indicators, optional dish photos (`/media/logos/...` or `https://`), and Sold Out badges.
   - Add per-menu **"Enable Cart & WhatsApp Ordering"** + **WhatsApp Ordering Number** (`menus.whatsapp_number`):
     - `+ Add` / `- qty +` steppers on available items.
     - Sticky bottom Cart summary bar (with `pb-28` bottom clearance so last dishes are never obscured) opening a Cart Review sheet (quantities, subtotal, optional Table Number / Customer Name / Order Notes) and **"Order on WhatsApp"** (`https://wa.me/...` itemized summary).
     - `sessionStorage` cart persistence keyed by `slug`.
3. **All-in-One Hub Integration & Backup Parity:**
   - Add **"Digital Menu"** picker option inside `ALL_IN_ONE_SERVICES` (`lib/qr-modes.ts`, `AllInOneHubBuilder.tsx`, `PublicAllInOneHub.tsx`) allowing admins to link any saved `/menu/<slug>` cleanly while keeping all existing `tapreview:hub?...` payloads backward-compatible.
   - Update `.github/workflows/daily-backup.yml` (`LOW-04`) to export `json/menus.json` alongside `cards.json` and any menu photo storage paths.

### Risks & Mitigations
- *Risk:* Changing `tapreview:hub` breaks existing printed hubs. *Mitigation:* Add additive URL query param (`dm=<slug>` or `mu=<url>`) and keep all existing params untouched, verified by unit tests in `lib/qr-modes.test.ts`.

### Rollback Strategy
- Deployed to `staging` first; existing `/[slug]` standees and `cards` schema remain untouched.

### Acceptance Criteria
- [ ] Admin can create, AI-import, edit, publish, archive, restore, and download QR PNG/SVG for `/menu/[slug]`.
- [ ] Mobile customer (`375×812`) can filter categories, search dishes, add items to cart, adjust quantities, and launch an accurate itemized `https://wa.me/...` order message.
- [ ] All-in-One Hub links seamlessly to selected `/menu/[slug]` menus without breaking legacy hubs.
- [ ] `daily-backup.yml` includes `menus.json` in encrypted archives.

---

## Phase 8: Pre-Launch Security, Browser QA, Restoration & Scalability Testing

**Goal:** Prove security, cross-device responsiveness, QR permanence, and spike tolerance in staging before commercial client onboarding.

### Prerequisites
- Phases 1–7 complete on `staging`.

### Verification Checklist (Must All Pass Before Commercial Merge to `main`)
1. **Security & Isolation Testing (Staging Only):**
   - Verify unauthenticated `anon` REST calls (`supabase.from('cards').select('*')`, `supabase.rpc('increment_card_scan')`) return `401`/`403` and zero private rows.
   - Verify non-admin authenticated user cannot read/modify `cards`, `menus`, `clients`, `slug_aliases`, or `admin_audit_logs`, and cannot access `/dashboard`, `/menus`, `/cards/new`, or `/api/*`.
   - Verify MFA (`aal2`) gate blocks `aal1` admin tokens, and CSP/HSTS headers match `next.config.ts`.
2. **Functional & Mobile UI Testing (`375×812` + `1440×900` + Real iOS Safari WebClip):**
   - Test QR standees (`/[slug]`, `/q/[slug]`), All-in-One Hub (`tel:`, `wa.me`, `.vcf`, Google Review, extended socials, Digital Menu link), `308` renamed slug redirects, Trash/Restore, CSV/JSON export, and Digital Menu Cart -> WhatsApp ordering.
   - Verify `HttpOnly` 1-hour scan dedup stops browser-refresh inflation while counting distinct devices cleanly.
3. **Staging Load Test (Do NOT Load-Test Production):**
   - Run k6 or Artillery against `staging` simulating `100` -> `500` -> `1,000` -> `3,000` client scan bursts (`50–200 req/s` sustained for 5 minutes) with `ENABLE_EDGE_QR_CACHE=true`, measuring Cloudflare CPU ms, TTFB (`p95 < 300ms`), `0%` `5xx` errors, and non-blocking `after()` scan recording.
4. **Final Production Cutover:**
   - Re-confirm staging restore drill, merge `staging` -> `main`, verify CI green, deploy `stackvault`, and run non-destructive smoke tests on live custom domain.
