import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import {
  SCAN_COOKIE_NAME,
  evaluateScanEligibility,
} from "@/lib/scan-guard";
import { PauseCircle, ShieldAlert, UtensilsCrossed } from "lucide-react";
import { getSupabaseEnvConfig } from "@/lib/supabase/config";
import {
  detectMenuVibeAndTheme,
  normalizeMenuSections,
  parseMenuThemeValue,
  type MenuRecord,
  type MenuVibeId,
} from "@/lib/menus";
import { PublicMenuView } from "@/components/PublicMenuView";
import { QRNovaLogo } from "@/components/QRNovaLogo";

export const dynamic = "force-dynamic";

function getPublicSupabase() {
  const config = getSupabaseEnvConfig();
  if (!config) return null;
  return createSupabaseClient(config.url, config.anonKey, {
    auth: { persistSession: false },
  });
}

async function shouldTrackMenuScan(slug: string): Promise<boolean> {
  try {
    const [reqHeaders, reqCookies] = await Promise.all([headers(), cookies()]);
    const res = evaluateScanEligibility({
      method: "GET",
      headers: reqHeaders,
      cookieValue: reqCookies.get(SCAN_COOKIE_NAME)?.value,
      targetKey: `m.${slug.trim().toLowerCase()}`,
    });
    return res.shouldCount;
  } catch {
    return false;
  }
}

function trackMenuScan(slug: string, eligible: boolean) {
  if (!eligible) return;
  try {
    after(async () => {
      try {
        const bgSupabase = getPublicSupabase();
        if (bgSupabase) {
          const { error } = await bgSupabase.rpc("increment_menu_scan", {
            menu_slug: slug,
          });
          if (error) {
            console.warn("[menu/slug] increment_menu_scan RPC failed:", error.message);
          }
        }
      } catch (err) {
        console.warn("[menu/slug] increment_menu_scan error:", err);
      }
    });
  } catch {
    // Ignore if after() is unavailable in runtime
  }
}

function hydratePublicMenu(row: Record<string, unknown>): MenuRecord {
  const sections = normalizeMenuSections(row.sections);
  const name = String(row.restaurant_name ?? "").trim() || "Digital Menu";
  const detected = detectMenuVibeAndTheme(name, sections);
  const parsedTheme = parseMenuThemeValue(row.theme_id, detected.themeId);

  return {
    id: String(row.id ?? ""),
    slug: String(row.slug ?? ""),
    restaurant_name: name,
    tagline: String(row.tagline ?? ""),
    logo_url: typeof row.logo_url === "string" ? row.logo_url : null,
    whatsapp_number: String(row.whatsapp_number ?? ""),
    theme_id: parsedTheme.baseId,
    ...(parsedTheme.custom ? { custom_theme: parsedTheme.custom } : {}),
    detected_vibe: (row.detected_vibe as MenuVibeId) || detected.vibe,
    sections,
    is_active: typeof row.is_active === "boolean" ? row.is_active : true,
    scan_count: Number(row.scan_count ?? 0),
  };
}

export default async function PublicMenuSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let supabase: ReturnType<typeof getPublicSupabase> = null;
  try {
    supabase = getPublicSupabase();
  } catch {
    supabase = null;
  }

  let menu: MenuRecord | null = null;

  if (supabase) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const { data: resolved, error: rpcError } = await supabase.rpc(
          "resolve_public_menu",
          { menu_slug: slug }
        );

        if (!rpcError && Array.isArray(resolved) && resolved.length > 0) {
          menu = hydratePublicMenu(resolved[0] as Record<string, unknown>);
          break;
        }

        if (!rpcError && Array.isArray(resolved) && resolved.length === 0) {
          break;
        }

        if (rpcError) {
          console.warn(
            `[menu/slug] resolve_public_menu attempt ${attempt} failed:`,
            rpcError.message
          );
          const { data: fallbackRow } = await supabase
            .from("menus")
            .select("*")
            .eq("slug", slug)
            .maybeSingle();
          if (fallbackRow) {
            menu = hydratePublicMenu(fallbackRow as Record<string, unknown>);
            break;
          }
        }
      } catch (err) {
        console.warn(`[menu/slug] Attempt ${attempt} threw:`, err);
      }

      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    if (menu && menu.is_active) {
      trackMenuScan(slug, await shouldTrackMenuScan(slug));
      return <PublicMenuView menu={menu} slug={slug} />;
    }
  }

  const isPaused = Boolean(menu && !menu.is_active);
  const StatusIcon = isPaused ? PauseCircle : ShieldAlert;

  return (
    <main className="min-h-screen bg-[#111214] text-[#F4F5F4] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-[#1B1C1F] rounded-[32px] border border-white/10 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.75)] p-3">
        <div className="bg-[#16171A] rounded-[26px] border border-white/8 p-7 text-center space-y-5">
          <div className="flex justify-center">
            <QRNovaLogo size="sm" tone="dark" />
          </div>

          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#25262A] border border-white/10 flex items-center justify-center text-[#F5E0C0]">
            <UtensilsCrossed className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5E0C0]/15 text-[#F5E0C0] border border-[#F5E0C0]/30 text-[11px] font-bold">
              <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isPaused ? "Menu Paused" : "Menu Unavailable"}</span>
            </span>

            <h1 className="font-heading text-2xl font-bold text-white tracking-tight">
              {menu?.restaurant_name || "Digital Menu Not Found"}
            </h1>

            <p className="text-sm text-[#A1A4A2] leading-relaxed">
              {isPaused
                ? `The live menu for ${menu?.restaurant_name} is temporarily paused by the restaurant.`
                : `No active digital menu is published at /menu/${slug} yet.`}
            </p>
          </div>

          <code className="inline-block font-mono text-xs bg-white/5 px-3 py-1 rounded-full border border-white/10 text-[#F4F5F4]">
            /menu/{slug}
          </code>

          <p className="text-[11px] text-[#6A6D6B]">
            Powered by QRNova · Dynamic Menu QR
          </p>
        </div>
      </div>
    </main>
  );
}
