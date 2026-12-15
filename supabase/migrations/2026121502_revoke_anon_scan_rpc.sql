-- ============================================================================
-- QRNova / TapReview Manager — Phase 2B Revoke Public Scan Counter RPC Access
-- Forward-only migration: revokes EXECUTE on scan increment RPCs from anon
-- and authenticated roles, restricting execution strictly to service_role.
-- Safe to run multiple times (idempotent).
-- ============================================================================

do $$
begin
  if to_regprocedure('public.increment_card_scan(text)') is not null then
    revoke all on function public.increment_card_scan(text) from public, anon, authenticated;
    grant execute on function public.increment_card_scan(text) to service_role;
  end if;

  if to_regprocedure('public.increment_menu_scan(text)') is not null then
    revoke all on function public.increment_menu_scan(text) from public, anon, authenticated;
    grant execute on function public.increment_menu_scan(text) to service_role;
  end if;
end $$;
