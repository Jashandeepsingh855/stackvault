-- ============================================================================
-- QRNova / TapReview Manager — Phase 5 Performance & JSONB Bloat Cleanup
-- Safely strips generated `data:image/svg+xml` fallback strings from stored
-- `public.menus.sections` JSONB items while preserving all real custom `imageUrl`
-- values (`https://`, `http://`, `/media/logos/...`). Idempotent & non-destructive.
-- ============================================================================

do $$
begin
  if to_regclass('public.menus') is not null then
    update public.menus m
    set sections = coalesce(
      (
        select jsonb_agg(
          case
            when jsonb_typeof(sec -> 'items') = 'array' then
              jsonb_set(
                sec,
                '{items}',
                coalesce(
                  (
                    select jsonb_agg(
                      case
                        when (item ->> 'imageUrl') like 'data:image/svg+xml%'
                          then item - 'imageUrl'
                        else item
                      end
                    )
                    from jsonb_array_elements(sec -> 'items') as item
                  ),
                  '[]'::jsonb
                )
              )
            else sec
          end
        )
        from jsonb_array_elements(m.sections) as sec
      ),
      '[]'::jsonb
    )
    where jsonb_typeof(m.sections) = 'array'
      and m.sections::text like '%data:image/svg+xml%';
  end if;
end $$;
