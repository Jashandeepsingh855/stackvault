-- ============================================================================
-- QRNova / TapReview Manager — Phase 4 Database Architecture & QR Reliability
-- Forward-only, idempotent migration covering:
--   1. Cascade protection (auth.users FK -> ON DELETE RESTRICT)
--   2. Soft delete / Trash archive (`deleted_at` on cards & menus)
--   3. `public.slug_aliases` table + public redirect RPC
--   4. `public.clients` entity + nullable `client_id` FKs on cards & menus
--   5. Menu subscription `start_date` / `end_date` + UTC window RPC parity
--   6. `public.admin_audit_logs` append-only table + mutation triggers
-- ============================================================================

-- 1. Replace ON DELETE CASCADE user_id FKs with ON DELETE RESTRICT
do $$
declare
  fk_record record;
begin
  for fk_record in
    select conname
    from pg_constraint
    where conrelid = 'public.cards'::regclass
      and confrelid = 'auth.users'::regclass
      and contype = 'f'
  loop
    execute format('alter table public.cards drop constraint %I', fk_record.conname);
  end loop;

  alter table public.cards
    add constraint cards_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete restrict;

  if to_regclass('public.menus') is not null then
    for fk_record in
      select conname
      from pg_constraint
      where conrelid = 'public.menus'::regclass
        and confrelid = 'auth.users'::regclass
        and contype = 'f'
    loop
      execute format('alter table public.menus drop constraint %I', fk_record.conname);
    end loop;

    alter table public.menus
      add constraint menus_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete restrict;
  end if;
end $$;

-- 2. Create public.clients entity (nullable optional grouping for standees & menus)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete restrict,
  business_name text not null,
  owner_name text,
  phone text,
  email text,
  notes text,
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_clients_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists clients_set_updated_at on public.clients;
create trigger clients_set_updated_at
  before update on public.clients
  for each row
  execute function public.set_clients_updated_at();

alter table public.clients enable row level security;

drop policy if exists "Platform admins can read clients" on public.clients;
create policy "Platform admins can read clients"
  on public.clients for select to authenticated
  using ((select public.is_platform_admin()));

drop policy if exists "Platform admins can insert clients" on public.clients;
create policy "Platform admins can insert clients"
  on public.clients for insert to authenticated
  with check ((select public.is_platform_admin()));

drop policy if exists "Platform admins can update clients" on public.clients;
create policy "Platform admins can update clients"
  on public.clients for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

drop policy if exists "Platform admins can delete clients" on public.clients;
create policy "Platform admins can delete clients"
  on public.clients for delete to authenticated
  using ((select public.is_platform_admin()));

-- 3. Add soft delete (`deleted_at`), `client_id`, and menu subscription columns
alter table public.cards
  add column if not exists deleted_at timestamptz,
  add column if not exists client_id uuid references public.clients(id) on delete set null;

create index if not exists cards_active_user_idx
  on public.cards (user_id, deleted_at, created_at desc);

alter table public.menus
  add column if not exists deleted_at timestamptz,
  add column if not exists client_id uuid references public.clients(id) on delete set null,
  add column if not exists start_date date,
  add column if not exists end_date date;

create index if not exists menus_active_user_idx
  on public.menus (user_id, deleted_at, updated_at desc);

-- 4. Update public resolution & privileged scan counter RPCs (soft-delete + menu dates)
drop function if exists public.resolve_card_destination(text);
create or replace function public.resolve_card_destination(card_slug text)
returns table(
  destination_url text,
  is_active boolean,
  business_name text,
  start_date date,
  end_date date
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_slug text := lower(trim(coalesce(card_slug, '')));
begin
  return query
  select
    case
      when c.is_active
        and (c.start_date is null or c.start_date <= (now() + interval '14 hours')::date)
        and (c.end_date is null or c.end_date >= (now() - interval '14 hours')::date)
      then c.destination_url
      else ''
    end as destination_url,
    c.is_active,
    c.business_name,
    c.start_date,
    c.end_date
  from public.cards c
  where lower(c.slug) = normalized_slug
    and c.deleted_at is null
  limit 1;
end;
$$;

revoke all on function public.resolve_card_destination(text) from public;
grant execute on function public.resolve_card_destination(text) to anon, authenticated;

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
  is_active boolean,
  start_date date,
  end_date date
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_slug text := lower(trim(coalesce(menu_slug, '')));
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
    case
      when m.is_active
        and (m.start_date is null or m.start_date <= (now() + interval '14 hours')::date)
        and (m.end_date is null or m.end_date >= (now() - interval '14 hours')::date)
      then m.sections
      else '[]'::jsonb
    end as sections,
    m.is_active,
    m.start_date,
    m.end_date
  from public.menus m
  where lower(m.slug) = normalized_slug
    and m.deleted_at is null
  limit 1;
end;
$$;

revoke all on function public.resolve_public_menu(text) from public;
grant execute on function public.resolve_public_menu(text) to anon, authenticated;

create or replace function public.increment_card_scan(card_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_slug text := lower(trim(coalesce(card_slug, '')));
begin
  update public.cards
  set scan_count = scan_count + 1
  where lower(slug) = normalized_slug
    and deleted_at is null
    and is_active = true
    and (start_date is null or start_date <= (now() + interval '14 hours')::date)
    and (end_date is null or end_date >= (now() - interval '14 hours')::date);
end;
$$;

revoke all on function public.increment_card_scan(text) from public, anon, authenticated;
grant execute on function public.increment_card_scan(text) to service_role;

create or replace function public.increment_menu_scan(menu_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_slug text := lower(trim(coalesce(menu_slug, '')));
begin
  update public.menus
  set scan_count = scan_count + 1
  where lower(slug) = normalized_slug
    and deleted_at is null
    and is_active = true
    and (start_date is null or start_date <= (now() + interval '14 hours')::date)
    and (end_date is null or end_date >= (now() - interval '14 hours')::date);
end;
$$;

revoke all on function public.increment_menu_scan(text) from public, anon, authenticated;
grant execute on function public.increment_menu_scan(text) to service_role;

-- 5. Create public.slug_aliases table & public resolution RPC (308 permanent redirects)
create table if not exists public.slug_aliases (
  old_slug text primary key check (old_slug = lower(old_slug)),
  target_type text not null check (target_type in ('card', 'menu')),
  target_id uuid not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists slug_aliases_target_idx
  on public.slug_aliases (target_type, target_id);

alter table public.slug_aliases enable row level security;

drop policy if exists "Platform admins can read slug aliases" on public.slug_aliases;
create policy "Platform admins can read slug aliases"
  on public.slug_aliases for select to authenticated
  using ((select public.is_platform_admin()));

drop policy if exists "Platform admins can insert slug aliases" on public.slug_aliases;
create policy "Platform admins can insert slug aliases"
  on public.slug_aliases for insert to authenticated
  with check ((select public.is_platform_admin()));

drop policy if exists "Platform admins can delete slug aliases" on public.slug_aliases;
create policy "Platform admins can delete slug aliases"
  on public.slug_aliases for delete to authenticated
  using ((select public.is_platform_admin()));

drop function if exists public.resolve_slug_alias(text, text);
create or replace function public.resolve_slug_alias(
  lookup_slug text,
  expected_type text default null
)
returns table(
  target_slug text,
  target_type text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_slug text := lower(trim(coalesce(lookup_slug, '')));
begin
  return query
  select
    case
      when a.target_type = 'card' then c.slug
      when a.target_type = 'menu' then m.slug
      else null
    end as target_slug,
    a.target_type
  from public.slug_aliases a
  left join public.cards c
    on a.target_type = 'card' and c.id = a.target_id and c.deleted_at is null
  left join public.menus m
    on a.target_type = 'menu' and m.id = a.target_id and m.deleted_at is null
  where a.old_slug = normalized_slug
    and (expected_type is null or a.target_type = expected_type)
    and (
      (a.target_type = 'card' and c.slug is not null)
      or (a.target_type = 'menu' and m.slug is not null)
    )
  limit 1;
end;
$$;

revoke all on function public.resolve_slug_alias(text, text) from public;
grant execute on function public.resolve_slug_alias(text, text) to anon, authenticated;

-- 6. Create public.admin_audit_logs table + mutation audit triggers
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('create', 'update', 'archive', 'restore', 'slug_rename')),
  entity_type text not null check (entity_type in ('card', 'menu', 'client', 'slug_alias')),
  entity_id uuid,
  entity_slug text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_at_idx
  on public.admin_audit_logs (created_at desc);

create index if not exists admin_audit_logs_entity_idx
  on public.admin_audit_logs (entity_type, entity_id);

alter table public.admin_audit_logs enable row level security;

drop policy if exists "Platform admins can read audit logs" on public.admin_audit_logs;
create policy "Platform admins can read audit logs"
  on public.admin_audit_logs for select to authenticated
  using ((select public.is_platform_admin()));

drop policy if exists "Platform admins can insert audit logs" on public.admin_audit_logs;
create policy "Platform admins can insert audit logs"
  on public.admin_audit_logs for insert to authenticated
  with check ((select public.is_platform_admin()));

create or replace function public.log_admin_entity_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_type text := case when tg_table_name = 'cards' then 'card' else 'menu' end;
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_action := 'create';
    insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, entity_slug, details)
    values (
      coalesce((select auth.uid()), new.user_id),
      v_action,
      v_entity_type,
      new.id,
      new.slug,
      jsonb_build_object('is_active', new.is_active)
    );
    return new;
  end if;

  -- Ignore scan_count-only updates so public traffic does not clutter admin audit logs
  if tg_table_name = 'cards' then
    if new.scan_count is distinct from old.scan_count
       and new.slug = old.slug
       and new.business_name = old.business_name
       and new.destination_url = old.destination_url
       and new.is_active = old.is_active
       and new.deleted_at is not distinct from old.deleted_at
       and new.start_date is not distinct from old.start_date
       and new.end_date is not distinct from old.end_date
       and new.logo_url is not distinct from old.logo_url then
      return new;
    end if;
  else
    if new.scan_count is distinct from old.scan_count
       and new.slug = old.slug
       and new.restaurant_name = old.restaurant_name
       and new.sections is not distinct from old.sections
       and new.is_active = old.is_active
       and new.deleted_at is not distinct from old.deleted_at
       and new.start_date is not distinct from old.start_date
       and new.end_date is not distinct from old.end_date
       and new.logo_url is not distinct from old.logo_url then
      return new;
    end if;
  end if;

  if old.deleted_at is null and new.deleted_at is not null then
    v_action := 'archive';
  elsif old.deleted_at is not null and new.deleted_at is null then
    v_action := 'restore';
  elsif new.slug is distinct from old.slug then
    v_action := 'slug_rename';
  else
    v_action := 'update';
  end if;

  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, entity_slug, details)
  values (
    coalesce((select auth.uid()), new.user_id),
    v_action,
    v_entity_type,
    new.id,
    new.slug,
    case
      when new.slug is distinct from old.slug then
        jsonb_build_object('old_slug', old.slug, 'new_slug', new.slug)
      else
        jsonb_build_object('is_active', new.is_active, 'archived', new.deleted_at is not null)
    end
  );
  return new;
end;
$$;

drop trigger if exists cards_audit_mutation on public.cards;
create trigger cards_audit_mutation
  after insert or update on public.cards
  for each row
  execute function public.log_admin_entity_mutation();

drop trigger if exists menus_audit_mutation on public.menus;
create trigger menus_audit_mutation
  after insert or update on public.menus
  for each row
  execute function public.log_admin_entity_mutation();
