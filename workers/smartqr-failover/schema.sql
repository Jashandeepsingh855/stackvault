-- Cloudflare D1 Schema for QRNova Active-Passive Failover (smartqr-db)
-- Mirrors Supabase `public.clients`/`profiles`, `public.cards`/`qr_codes`, and `public.slug_aliases`.

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  business_name TEXT NOT NULL DEFAULT '',
  owner_name TEXT,
  phone TEXT,
  email TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  payload_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS qr_codes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id TEXT,
  client_id TEXT,
  business_name TEXT NOT NULL DEFAULT '',
  client_phone TEXT,
  destination_url TEXT NOT NULL DEFAULT '',
  logo_url TEXT,
  qr_color TEXT DEFAULT '#151617',
  qr_label TEXT,
  scan_count INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  start_date TEXT,
  end_date TEXT,
  deleted_at TEXT,
  payload_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_qr_codes_code ON qr_codes(code);
CREATE INDEX IF NOT EXISTS idx_qr_codes_client_id ON qr_codes(client_id);

CREATE TABLE IF NOT EXISTS slug_aliases (
  old_slug TEXT PRIMARY KEY,
  target_type TEXT NOT NULL DEFAULT 'card',
  target_id TEXT NOT NULL,
  target_slug TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_slug_aliases_target_id ON slug_aliases(target_id);
