import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { normalizePublicSlug } from "@/lib/cards";
import { getSupabaseEnvConfig } from "./config";
import { readServerEnvVar } from "./server";

let hasWarnedMissingServiceRoleKey = false;

export interface VerifiedScanParams {
  kind: "card" | "menu";
  slug: string;
}

/**
 * Increment card or menu scan counts exclusively via a server-side `service_role`
 * Supabase client after HTTP deduplication and rate limiting pass.
 * Degrades cleanly if `SUPABASE_SERVICE_ROLE_KEY` is absent (e.g. local dev) so
 * public QR & digital menu rendering never breaks.
 */
export async function recordVerifiedScan({
  kind,
  slug,
}: VerifiedScanParams): Promise<{ recorded: boolean; skipped?: string }> {
  const cleanSlug = normalizePublicSlug(slug);
  if (!cleanSlug) {
    return { recorded: false, skipped: "empty_slug" };
  }

  const config = getSupabaseEnvConfig();
  if (!config) {
    return { recorded: false, skipped: "supabase_unconfigured" };
  }

  const serviceRoleKey = await readServerEnvVar("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) {
    if (!hasWarnedMissingServiceRoleKey) {
      hasWarnedMissingServiceRoleKey = true;
      console.warn(
        "[scan] SUPABASE_SERVICE_ROLE_KEY is not configured; skipping server-side scan counter increment."
      );
    }
    return { recorded: false, skipped: "missing_service_role_key" };
  }

  try {
    const adminSupabase = createSupabaseClient(config.url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const rpcName =
      kind === "menu" ? "increment_menu_scan" : "increment_card_scan";
    const rpcArgs =
      kind === "menu" ? { menu_slug: cleanSlug } : { card_slug: cleanSlug };

    const { error } = await adminSupabase.rpc(rpcName, rpcArgs);
    if (error) {
      console.warn(`[scan] ${rpcName} RPC failed:`, error.message);
      return { recorded: false, skipped: "rpc_error" };
    }

    return { recorded: true };
  } catch (err) {
    console.warn("[scan] recordVerifiedScan unexpected error:", err);
    return { recorded: false, skipped: "unexpected_error" };
  }
}
