-- ============================================================================
-- QRNova / TapReview Manager — Baseline Core Schema (Normalized Migration History)
-- Consolidated idempotent baseline matching supabase-setup.sql,
-- supabase-subscription-migration.sql, and supabase-menus-migration.sql.
-- Safe to run on both fresh staging databases and existing production databases.
-- ============================================================================

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique,
  business_name text not null,
  client_phone text,
  destination_url text not null,
  logo_url text,
  qr_color text not null default '#0F172A',
  qr_label text,
  scan_count integer not null default 0 check (scan_count >= 0),
  is_active boolean not null default true,
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cards
  add column if not exists start_date date,
  add column if not exists end_date date;

create index if not exists cards_user_id_created_at_idx
  on public.cards (user_id, created_at desc);

create or replace function public.set_cards_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists cards_set_updated_at on public.cards;
create trigger cards_set_updated_at
  before update on public.cards
  for each row
  execute function public.set_cards_updated_at();

create table if not exists public.menus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique,
  restaurant_name text not null,
  tagline text,
  logo_url text,
  whatsapp_number text,
  theme_id text not null default 'espresso_roast',
  detected_vibe text not null default 'cafe_bakery',
  sections jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  scan_count integer not null default 0 check (scan_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists menus_user_id_updated_at_idx
  on public.menus (user_id, updated_at desc);

create or replace function public.set_menus_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists menus_set_updated_at on public.menus;
create trigger menus_set_updated_at
  before update on public.menus
  for each row
  execute function public.set_menus_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-logos',
  'business-logos',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view business logos" on storage.objects;
create policy "Public can view business logos"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'business-logos');
