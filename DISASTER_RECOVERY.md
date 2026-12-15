# QRNova Disaster Recovery Runbook (QR Standees & Smart Hubs)

This runbook documents how to verify backups and perform a full recovery of the QRNova QR platform (`public.cards`, `public.slug_aliases`, `public.clients`, `public.admin_audit_logs`, `public.admin_users`, and the `business-logos` storage bucket) onto a clean or replacement Supabase project and Cloudflare Pages/Workers deployment without breaking any previously printed QR codes.

---

## 1. What Daily Backups Protect

[`.github/workflows/daily-backup.yml`](.github/workflows/daily-backup.yml) runs daily at `02:00 UTC` (plus manual `workflow_dispatch`) and writes `<timestamp>_qrnova_qr_backup.tar.gz.gpg` plus `<timestamp>_qrnova_qr_backup.tar.gz.gpg.sha256` with **30-day retention** to Cloudflare R2 (`qrnova-backups/daily/`) and/or a private Google Drive folder.

Inside every encrypted archive:
- `postgres.dump`: PostgreSQL custom-format dump (`pg_dump --format=custom --no-owner --no-privileges`) of the `public` tables (`cards`, `slug_aliases`, `clients`, `admin_audit_logs`, `admin_users`, plus `menus` if present in Postgres).
- `json/cards.json`: Full JSON snapshot of all QR standees (`slug`, `destination_url`, `logo_url`, `is_active`, `start_date`, `end_date`, `deleted_at`, `scan_count`, `client_id`).
- `json/slug_aliases.json`: All historical `old_slug -> target_id` mappings powering `308` permanent redirects on renamed standees.
- `json/clients.json` & `json/admin_audit_logs.json`: Business client profiles and audit history.
- `storage/business-logos/<user_id>/<filename>`: Every uploaded client business logo binary in Supabase Storage, preserving exact object keys so canonical `/media/logos/<user_id>/<filename>` references never break across project migrations.
- `manifest.json` & `storage/storage-manifest.json`: Row counts, byte sizes, git SHA, and UTC backup timestamp.

> **Important:** Printed QR codes encode `https://qrnova.online/<slug>` (or `/q/<slug>`), and logos resolve through `/media/logos/<user_id>/<filename>`. Restoring `cards`, `slug_aliases`, and `business-logos` onto a new Supabase project preserves **100% of existing printed QR codes** once `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_UPSTREAM_URL` points to the recovered project.

---

## 2. Required GitHub Actions Secrets

Configure these under **GitHub Repository -> Settings -> Secrets and variables -> Actions**:

| Secret | Purpose | Notes |
| --- | --- | --- |
| `SUPABASE_DB_URL` | Session Pooler Postgres URI (`*:5432`) | Use Supabase **Session Pooler** (`aws-0-<region>.pooler.supabase.com:5432`) so IPv4 GitHub runners connect reliably |
| `BACKUP_ENCRYPTION_PASSPHRASE` | AES-256 GPG passphrase | Store an offline copy in a hardware password manager |
| `SUPABASE_URL` | Project HTTPS URL (`https://<ref>.supabase.co`) | Used to export `business-logos` storage objects |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role / `sb_secret_...` key | Required for read export of `business-logos` |
| `R2_ACCOUNT_ID` | Cloudflare R2 Account ID | Optional if using Google Drive |
| `R2_ACCESS_KEY_ID` | R2 S3 API Token Access Key ID | Least-privilege Read/Write scoped to `qrnova-backups` |
| `R2_SECRET_ACCESS_KEY` | R2 S3 API Secret Key | Pair with `R2_ACCESS_KEY_ID` |
| `R2_BUCKET_NAME` | Target R2 bucket (`qrnova-backups` default) | Recommended: enable a 30-day Object Lifecycle Expiration rule in R2 too |
| `GOOGLE_DRIVE_FOLDER_ID` | Private Google Drive folder ID | Optional/secondary destination shared with service account |
| `GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON` | GCP Service Account JSON (`drive.file`) | Restrict permissions cleanly |
| `ALERT_WEBHOOK_URL` | Discord / Slack / JSON webhook URL | Called automatically on `failure()` |
| `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` | Telegram Bot alert credentials | Optional alternative/extra failure alert |

---

## 3. Decrypting & Verifying a Backup Archive

1. Download both the `.tar.gz.gpg` archive and matching `.sha256` file from Cloudflare R2 (`qrnova-backups/daily/`) or Google Drive into a clean recovery directory:

```bash
mkdir -p ~/qrnova-restore && cd ~/qrnova-restore
```

2. Verify the SHA-256 checksum before decrypting:

```bash
sha256sum -c 2026-12-15_020000_qrnova_qr_backup.tar.gz.gpg.sha256
# On macOS if sha256sum is not installed:
# shasum -a 256 -c 2026-12-15_020000_qrnova_qr_backup.tar.gz.gpg.sha256
```

3. Decrypt and extract into `extracted/`:

```bash
mkdir -p extracted
gpg --decrypt 2026-12-15_020000_qrnova_qr_backup.tar.gz.gpg | tar -xzf - -C extracted
cat extracted/manifest.json
```

---

## 4. Database Restore Procedure (Staging Drill or Full Failover)

> **Rule:** Always test on a **staging** Supabase project before touching production. Never change `slug`, `old_slug`, or `id` values on existing standee records.

### Step A — Bootstrap Schema & Security Policies on Target Supabase Project
Run the repository SQL migrations in exact filename order in the target project's **Supabase SQL Editor** (or via `psql "$TARGET_DB_URL"`):
1. `supabase/migrations/2026121401_baseline_core_schema.sql`
2. `supabase/migrations/2026121501_admin_rls_and_security.sql`
3. `supabase/migrations/2026121502_revoke_anon_scan_rpc.sql`
4. `supabase/migrations/2026121503_phase4_db_qr_reliability.sql`
5. `supabase/migrations/2026121504_phase5_strip_svg_and_perf.sql`

### Step B — Restore Auth Admin Account(s) & Database Rows
1. Ensure the platform admin account exists in **Supabase Authentication -> Users** (matching the `user_id` referenced by restored `cards.user_id` and seeded into `public.admin_users`), OR restore `auth.users` via Supabase project backup / create the admin user first and remap `user_id` only if moving across unrelated Auth projects.
2. Seed `public.admin_users` for your admin UID:

```sql
insert into public.admin_users (user_id)
values ('<ADMIN_USER_UUID>')
on conflict do nothing;
```

3. Restore table data using `pg_restore` (Session Pooler URI `$TARGET_DB_URL`):

```bash
# Recommended on a fresh bootstrapped DB: data-only restore of core QR tables
pg_restore \
  --data-only \
  --disable-triggers \
  --no-owner \
  --no-privileges \
  --table=clients \
  --table=cards \
  --table=slug_aliases \
  --table=admin_audit_logs \
  --dbname="$TARGET_DB_URL" \
  extracted/postgres.dump
```

*(Note: If you have no user-created rows yet on the fresh database, run the `pg_restore` command above after Step A. If restoring over existing staging rows to recover deleted slugs or overwrite corrupt state, inspect `extracted/json/cards.json` and `extracted/json/slug_aliases.json` first and upsert cleanly via SQL.)*

---

## 5. Restoring `business-logos` Storage Files

Every standee and hub logo stored canonically as `/media/logos/<user_id>/<filename>` maps directly to `business-logos/<user_id>/<filename>` via [`app/media/logos/[...path]/route.ts`](app/media/logos/%5B...path%5D/route.ts).

1. Confirm bucket `business-logos` exists (created by `2026121401_baseline_core_schema.sql` and tightened by `2026121501_admin_rls_and_security.sql` to allow `image/png`, `image/jpeg`, `image/webp`).
2. Re-upload every file from `extracted/storage/business-logos/` preserving `<user_id>/<filename>` keys:

```bash
export TARGET_SUPABASE_URL="https://<new-ref>.supabase.co"
export TARGET_SERVICE_ROLE_KEY="<new-service-role-key>"

node -e '
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve("extracted/storage/business-logos");
const baseUrl = process.env.TARGET_SUPABASE_URL.replace(/\/+$/, "");
const key = process.env.TARGET_SERVICE_ROLE_KEY;

function walk(dir) {
  let out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out = out.concat(walk(full));
    else out.push(full);
  }
  return out;
}

(async () => {
  for (const file of walk(root)) {
    const rel = path.relative(root, file).split(path.sep).join("/");
    const ext = path.extname(file).toLowerCase();
    const mime =
      ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    const encoded = rel.split("/").map(encodeURIComponent).join("/");
    const res = await fetch(`${baseUrl}/storage/v1/object/business-logos/${encoded}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": mime,
        "x-upsert": "true",
      },
      body: fs.readFileSync(file),
    });
    if (!res.ok) {
      throw new Error(`Upload failed for ${rel}: HTTP ${res.status} ${await res.text()}`);
    }
    console.log("Restored:", rel);
  }
})();
'
```

---

## 6. Environment Variables & Cloudflare Failover Checklist

Neither `.env.local` (local Next dev) nor `.dev.vars` (local Wrangler preview) nor Cloudflare Runtime Secrets are stored in Git. Keep an offline copy of:

- `APP_ENV` / `NEXT_PUBLIC_APP_ENV` (`production` | `staging` | `development`)
- `NEXT_PUBLIC_SITE_URL` (`https://qrnova.online` — prevents preview hosts from baking into downloaded QR PNGs)
- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_UPSTREAM_URL` (required when client uses `/supabase` proxy)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, required for `/[slug]` scan counter RPC increments)
- `ADMIN_USER_IDS` / `ADMIN_EMAILS`
- `ENABLE_EDGE_QR_CACHE` (`true` or `false`, optional)

After pointing `qrnova.online` (Cloudflare Workers/Pages) to the restored deployment or new Supabase backend:
1. Run read-only audit queries from `scripts/audit-live-state.sql` and compare `cards`, `slug_aliases`, and `clients` counts against `extracted/manifest.json`.
2. Visit `/login`, sign in as platform admin, open `/dashboard`, verify logos load via `/media/logos/...`, and check active + Trash standees.
3. Scan/open a known `/<slug>` QR, a `/q/<slug>` link, and a historical renamed slug expecting a `308` redirect to confirm 100% QR continuity.

---

## 7. Recommended Periodic Drill Schedule

- **Monthly / Quarterly:** Trigger `.github/workflows/daily-backup.yml` manually or pull the latest archive from R2 / Google Drive, decrypt it on a clean staging Supabase project using Sections 3–5 above, and confirm all staging QR URLs resolve cleanly.
- **After cleanup:** Shred/delete local `~/qrnova-restore` decrypted files (`rm -rf ~/qrnova-restore`) so unencrypted database dumps never linger on workstations.
