-- ============================================================================
-- QRNova — Digital Menu QR Table & Public RPCs Migration
-- Paste this script into the Supabase SQL Editor and click "Run".
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. Menus table (completely separate from public.cards standees)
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

-- 2. Row-Level Security (RLS) on public.menus
alter table public.menus enable row level security;

drop policy if exists "Authenticated users can read own menus" on public.menus;
create policy "Authenticated users can read own menus"
  on public.menus
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Authenticated users can insert own menus" on public.menus;
create policy "Authenticated users can insert own menus"
  on public.menus
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Authenticated users can update own menus" on public.menus;
create policy "Authenticated users can update own menus"
  on public.menus
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Authenticated users can delete own menus" on public.menus;
create policy "Authenticated users can delete own menus"
  on public.menus
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Public RPC for /menu/[slug] diner view (never exposes user_id)
drop function if exists public.resolve_public_menu(text);
create or replace function public.resolve_public_menu(menu_slug text)
returns table(
  id uuid,
  slug text,
  restaurant_name text,
  tagline text,
  logo_url text,
  whatsapp_number text,
  theme_id text,
  detected_vibe text,
  sections jsonb,
  is_active boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select
    m.id,
    m.slug,
    m.restaurant_name,
    m.tagline,
    m.logo_url,
    m.whatsapp_number,
    m.theme_id,
    m.detected_vibe,
    case when m.is_active then m.sections else '[]'::jsonb end as sections,
    m.is_active
  from public.menus m
  where m.slug = menu_slug
  limit 1;
end;
$$;

revoke all on function public.resolve_public_menu(text) from public;
grant execute on function public.resolve_public_menu(text) to anon, authenticated;

-- 4. Atomic scan counter RPC for public /menu/[slug] scans
create or replace function public.increment_menu_scan(menu_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.menus
  set scan_count = scan_count + 1
  where slug = menu_slug
    and is_active = true;
end;
$$;

revoke all on function public.increment_menu_scan(text) from public;
grant execute on function public.increment_menu_scan(text) to anon, authenticated;
