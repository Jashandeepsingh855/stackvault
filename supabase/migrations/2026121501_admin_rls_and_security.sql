-- ============================================================================
-- QRNova / TapReview Manager — Phase 2A Admin Access Control & Security Hardening
-- Forward-only migration: replaces per-user multi-tenant RLS with strict platform
-- admin authorization while preserving existing public QR & menu read RPCs.
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. Platform Admin allowlist table (managed exclusively via service_role / SQL Editor)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from anon, authenticated, public;

-- Seed initial platform admin account idempotently
insert into public.admin_users (user_id)
select id
from auth.users
where id = '9104bee3-fd72-4ddc-8026-35869fc49d19'
on conflict (user_id) do nothing;

-- 2. Platform Admin helper function (used by RLS policies and server session checks)
create or replace function public.is_platform_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    exists (
      select 1
      from public.admin_users au
      where au.user_id = (select auth.uid())
    )
    or coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- 3. Enforce platform-admin-only RLS on public.cards
-- Public QR resolution continues through SECURITY DEFINER resolve_card_destination(text)
alter table public.cards enable row level security;

drop policy if exists "Public can read cards by slug" on public.cards;
drop policy if exists "Authenticated users can read own cards" on public.cards;
drop policy if exists "Platform admins can read cards" on public.cards;
create policy "Platform admins can read cards"
  on public.cards
  for select
  to authenticated
  using ((select public.is_platform_admin()));

drop policy if exists "Authenticated users can insert own cards" on public.cards;
drop policy if exists "Platform admins can insert cards" on public.cards;
create policy "Platform admins can insert cards"
  on public.cards
  for insert
  to authenticated
  with check ((select public.is_platform_admin()));

drop policy if exists "Authenticated users can update own cards" on public.cards;
drop policy if exists "Platform admins can update cards" on public.cards;
create policy "Platform admins can update cards"
  on public.cards
  for update
  to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

drop policy if exists "Authenticated users can delete own cards" on public.cards;
drop policy if exists "Platform admins can delete cards" on public.cards;
create policy "Platform admins can delete cards"
  on public.cards
  for delete
  to authenticated
  using ((select public.is_platform_admin()));

-- 4. Enforce platform-admin-only RLS on public.menus
-- Public menu viewing continues through SECURITY DEFINER resolve_public_menu(text)
do $$
begin
  if to_regclass('public.menus') is not null then
    alter table public.menus enable row level security;

    drop policy if exists "Authenticated users can read own menus" on public.menus;
    drop policy if exists "Platform admins can read menus" on public.menus;
    create policy "Platform admins can read menus"
      on public.menus
      for select
      to authenticated
      using ((select public.is_platform_admin()));

    drop policy if exists "Authenticated users can insert own menus" on public.menus;
    drop policy if exists "Platform admins can insert menus" on public.menus;
    create policy "Platform admins can insert menus"
      on public.menus
      for insert
      to authenticated
      with check ((select public.is_platform_admin()));

    drop policy if exists "Authenticated users can update own menus" on public.menus;
    drop policy if exists "Platform admins can update menus" on public.menus;
    create policy "Platform admins can update menus"
      on public.menus
      for update
      to authenticated
      using ((select public.is_platform_admin()))
      with check ((select public.is_platform_admin()));

    drop policy if exists "Authenticated users can delete own menus" on public.menus;
    drop policy if exists "Platform admins can delete menus" on public.menus;
    create policy "Platform admins can delete menus"
      on public.menus
      for delete
      to authenticated
      using ((select public.is_platform_admin()));
  end if;
end $$;

-- 5. Enforce platform-admin-only RLS on legacy billing tables if present
do $$
begin
  if to_regclass('public.billing_profiles') is not null then
    alter table public.billing_profiles enable row level security;
    drop policy if exists "Users can manage own billing profile" on public.billing_profiles;
    drop policy if exists "Platform admins can read billing profiles" on public.billing_profiles;
    drop policy if exists "Platform admins can insert billing profiles" on public.billing_profiles;
    drop policy if exists "Platform admins can update billing profiles" on public.billing_profiles;
    drop policy if exists "Platform admins can delete billing profiles" on public.billing_profiles;

    create policy "Platform admins can read billing profiles"
      on public.billing_profiles for select to authenticated
      using ((select public.is_platform_admin()));
    create policy "Platform admins can insert billing profiles"
      on public.billing_profiles for insert to authenticated
      with check ((select public.is_platform_admin()));
    create policy "Platform admins can update billing profiles"
      on public.billing_profiles for update to authenticated
      using ((select public.is_platform_admin()))
      with check ((select public.is_platform_admin()));
    create policy "Platform admins can delete billing profiles"
      on public.billing_profiles for delete to authenticated
      using ((select public.is_platform_admin()));
  end if;

  if to_regclass('public.invoices') is not null then
    alter table public.invoices enable row level security;
    drop policy if exists "Users can manage own invoices" on public.invoices;
    drop policy if exists "Platform admins can read invoices" on public.invoices;
    drop policy if exists "Platform admins can insert invoices" on public.invoices;
    drop policy if exists "Platform admins can update invoices" on public.invoices;
    drop policy if exists "Platform admins can delete invoices" on public.invoices;

    create policy "Platform admins can read invoices"
      on public.invoices for select to authenticated
      using ((select public.is_platform_admin()));
    create policy "Platform admins can insert invoices"
      on public.invoices for insert to authenticated
      with check ((select public.is_platform_admin()));
    create policy "Platform admins can update invoices"
      on public.invoices for update to authenticated
      using ((select public.is_platform_admin()))
      with check ((select public.is_platform_admin()));
    create policy "Platform admins can delete invoices"
      on public.invoices for delete to authenticated
      using ((select public.is_platform_admin()));
  end if;

  if to_regclass('public.invoice_items') is not null then
    alter table public.invoice_items enable row level security;
    drop policy if exists "Users can manage own invoice items" on public.invoice_items;
    drop policy if exists "Platform admins can read invoice items" on public.invoice_items;
    drop policy if exists "Platform admins can insert invoice items" on public.invoice_items;
    drop policy if exists "Platform admins can update invoice items" on public.invoice_items;
    drop policy if exists "Platform admins can delete invoice items" on public.invoice_items;

    create policy "Platform admins can read invoice items"
      on public.invoice_items for select to authenticated
      using ((select public.is_platform_admin()));
    create policy "Platform admins can insert invoice items"
      on public.invoice_items for insert to authenticated
      with check ((select public.is_platform_admin()));
    create policy "Platform admins can update invoice items"
      on public.invoice_items for update to authenticated
      using ((select public.is_platform_admin()))
      with check ((select public.is_platform_admin()));
    create policy "Platform admins can delete invoice items"
      on public.invoice_items for delete to authenticated
      using ((select public.is_platform_admin()));
  end if;
end $$;

-- 6. Tighten business-logos storage bucket & write policies (keep public SELECT read intact)
update storage.buckets
set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'business-logos';

drop policy if exists "Authenticated users can upload business logos" on storage.objects;
drop policy if exists "Platform admins can upload business logos" on storage.objects;
create policy "Platform admins can upload business logos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'business-logos'
    and (select public.is_platform_admin())
  );

drop policy if exists "Authenticated users can update own business logos" on storage.objects;
drop policy if exists "Platform admins can update business logos" on storage.objects;
create policy "Platform admins can update business logos"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'business-logos'
    and (select public.is_platform_admin())
  )
  with check (
    bucket_id = 'business-logos'
    and (select public.is_platform_admin())
  );

drop policy if exists "Authenticated users can delete own business logos" on storage.objects;
drop policy if exists "Platform admins can delete business logos" on storage.objects;
create policy "Platform admins can delete business logos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'business-logos'
    and (select public.is_platform_admin())
  );
