-- ============================================================================
-- QRNova / TapReview Manager — Phase 1 Read-Only Live State Verification SQL
-- Run this script in the Supabase SQL Editor (read-only SELECTs only).
-- Safe to run on production: performs ZERO inserts, updates, deletes, or DDL.
-- ============================================================================

-- 1. Check Row-Level Security (RLS) status on core & legacy tables
select
  schemaname,
  tablename,
  rowsecurity as rls_enabled
from pg_tables
where schemaname = 'public'
  and tablename in ('cards', 'menus', 'billing_profiles', 'invoices', 'invoice_items')
order by tablename;

-- 2. Inspect all RLS policies (pg_policies) on core tables, billing tables & storage
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual as using_expr,
  with_check as with_check_expr
from pg_policies
where (schemaname = 'public' and tablename in ('cards', 'menus', 'billing_profiles', 'invoices', 'invoice_items'))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, cmd, policyname;

-- 3. Inspect public RPC functions & execute privileges (anon / authenticated)
select
  n.nspname as schema_name,
  p.proname as function_name,
  p.prosecdef as security_definer,
  pg_get_function_arguments(p.oid) as args,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'resolve_card_destination',
    'increment_card_scan',
    'resolve_public_menu',
    'increment_menu_scan'
  )
order by p.proname;

-- 4. Inspect columns on public.cards and public.menus
select
  table_name,
  ordinal_position,
  column_name,
  data_type,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('cards', 'menus')
order by table_name, ordinal_position;

-- 5. Check row counts & approximate relation size for core tables
select
  'cards' as table_name,
  count(*) as total_rows,
  count(*) filter (where is_active) as active_flag_rows,
  coalesce(sum(scan_count), 0) as total_scans,
  pg_size_pretty(pg_total_relation_size('public.cards')) as total_size
from public.cards
union all
select
  'menus' as table_name,
  count(*) as total_rows,
  count(*) filter (where is_active) as active_flag_rows,
  coalesce(sum(scan_count), 0) as total_scans,
  pg_size_pretty(pg_total_relation_size('public.menus')) as total_size
from public.menus;

-- 6. Check for any UPI or Wi-Fi payloads in public.cards (POT-02 cleanup readiness)
-- Checks standalone upi://pay, WIFI:, and All-in-One Hub payloads containing "upi" service
select
  id,
  slug,
  business_name,
  is_active,
  start_date,
  end_date,
  case
    when destination_url ilike 'upi://%' then 'upi_standalone'
    when destination_url ilike 'WIFI:%' then 'wifi_standalone'
    when destination_url ilike 'tapreview:hub?%'
      and destination_url ~* '(^|[?&])s=([^&]*,)?upi(,|&|$)' then 'all_in_one_with_upi'
    else 'other'
  end as detected_mode,
  created_at,
  updated_at
from public.cards
where destination_url ilike 'upi://%'
   or destination_url ilike 'WIFI:%'
   or (
     destination_url ilike 'tapreview:hub?%'
     and destination_url ~* '(^|[?&])s=([^&]*,)?upi(,|&|$)'
   )
order by created_at desc;

-- 7. Check auth.users accounts & MFA enrollment (POT-03 — non-secret metadata only)
select
  u.id,
  u.email,
  u.created_at,
  u.last_sign_in_at,
  u.email_confirmed_at,
  u.raw_app_meta_data,
  count(m.id) filter (where m.status = 'verified') as verified_mfa_factors
from auth.users u
left join auth.mfa_factors m on m.user_id = u.id
group by u.id, u.email, u.created_at, u.last_sign_in_at, u.email_confirmed_at, u.raw_app_meta_data
order by u.created_at asc;

-- 8. Check storage bucket configuration (business-logos)
select
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at
from storage.buckets
where id = 'business-logos';
