import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import {
  SCAN_COOKIE_NAME,
  checkScanRateLimit,
  evaluateScanEligibility,
} from "@/lib/scan-guard";
import { recordVerifiedScan } from "@/lib/supabase/scan";
import {
  CalendarClock,
  ClockAlert,
  Mail,
  Nfc,
  PauseCircle,
  ShieldAlert,
} from "lucide-react";
import {
  RESERVED_SLUGS,
  formatShortSubscriptionDate,
  formatSubscriptionRange,
  getStandeeEffectiveStatus,
  isSafeHttpUrl,
  normalizePublicSlug,
} from "@/lib/cards";
import {
  parseAllInOneHubPayload,
  parseDynamicContactPayload,
} from "@/lib/qr-modes";
import { PublicAllInOneHub } from "@/components/PublicAllInOneHub";
import { PublicContactCard } from "@/components/PublicContactCard";
import { QRNovaLogo } from "@/components/QRNovaLogo";
import {
  getCachedQrPayload,
  isEdgeQrCacheEnabledValue,
  setCachedQrPayload,
} from "@/lib/edge-cache";
import { readQrThroughFailoverWorker } from "@/lib/qr-failover";
import { getSupabaseEnvConfig } from "@/lib/supabase/config";
import { readServerEnvVar } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface ResolvedSlugCard {
  destination_url: string;
  is_active: boolean;
  business_name?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}

function getPublicSupabase() {
  const config = getSupabaseEnvConfig();
  if (!config) return null;
  return createSupabaseClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function shouldTrackCardScan(slug: string): Promise<boolean> {
  try {
    const cleanSlug = normalizePublicSlug(slug);
    const targetKey = `c.${cleanSlug}`;
    const [reqHeaders, reqCookies] = await Promise.all([headers(), cookies()]);
    const res = evaluateScanEligibility({
      method: "GET",
      headers: reqHeaders,
      cookieValue: reqCookies.get(SCAN_COOKIE_NAME)?.value,
      targetKey,
    });
    if (!res.shouldCount) return false;
    return checkScanRateLimit(reqHeaders, targetKey);
  } catch {
    return false;
  }
}

function trackCardScan(slug: string, eligible: boolean) {
  if (!eligible) return;
  try {
    after(async () => {
      await recordVerifiedScan({ kind: "card", slug });
    });
  } catch {
    // Ignore if Next after() context is unavailable in current runtime
  }
}

export default async function DynamicSlugRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: rawSlug } = await params;
  const slug = normalizePublicSlug(rawSlug);
  if (!slug || RESERVED_SLUGS.has(slug)) {
    notFound();
  }

  const edgeCacheEnabled = isEdgeQrCacheEnabledValue(
    await readServerEnvVar("ENABLE_EDGE_QR_CACHE")
  );
  type CachedSlugResolution =
    | { kind: "card"; card: ResolvedSlugCard }
    | { kind: "alias"; targetSlug: string };

  const cachedResolution = await getCachedQrPayload<CachedSlugResolution>(
    "card",
    slug,
    edgeCacheEnabled
  );
  let card: ResolvedSlugCard | null =
    cachedResolution?.kind === "card" ? cachedResolution.card : null;
  let aliasRedirectSlug: string | null =
    cachedResolution?.kind === "alias" ? cachedResolution.targetSlug : null;
  const resolvedFromCache = Boolean(cachedResolution);

  if (!cachedResolution) {
    let supabase: ReturnType<typeof getPublicSupabase> = null;
    let supabasePrimaryFailed = false;

    try {
      supabase = getPublicSupabase();
      if (!supabase) {
        supabasePrimaryFailed = true;
      }
    } catch (err) {
      console.error("[slug] Failed to initialize public Supabase client:", err);
      supabase = null;
      supabasePrimaryFailed = true;
    }

    if (supabase) {
      try {
        const { data: resolved, error: rpcError } = await supabase.rpc(
          "resolve_card_destination",
          { card_slug: slug }
        );

        if (!rpcError && Array.isArray(resolved) && resolved.length > 0) {
          card = resolved[0] as ResolvedSlugCard;
        } else if (rpcError) {
          console.warn(
            "[slug] resolve_card_destination RPC fallback:",
            rpcError.code,
            rpcError.message
          );
          const { data: legacyCard, error: legacyError } = await supabase
            .from("cards")
            .select("destination_url, is_active, business_name, start_date, end_date")
            .eq("slug", slug)
            .is("deleted_at", null)
            .maybeSingle();

          if (!legacyError && legacyCard) {
            card = legacyCard as ResolvedSlugCard;
          } else {
            const { data: minimalCard, error: minimalError } = await supabase
              .from("cards")
              .select("destination_url, is_active, business_name")
              .eq("slug", slug)
              .maybeSingle();
            if (legacyError && minimalError) {
              supabasePrimaryFailed = true;
            }
            card = (minimalCard as ResolvedSlugCard | null) ?? null;
          }
        }

        if (!card && !supabasePrimaryFailed) {
          const { data: aliasRows, error: aliasError } = await supabase.rpc(
            "resolve_slug_alias",
            {
              lookup_slug: slug,
              expected_type: "card",
            }
          );
          if (aliasError && aliasError.code !== "PGRST202") {
            console.warn("[slug] resolve_slug_alias failed:", aliasError.message);
          }
          const candidateSlug =
            Array.isArray(aliasRows) &&
            aliasRows[0] &&
            typeof aliasRows[0].target_slug === "string"
              ? normalizePublicSlug(aliasRows[0].target_slug)
              : null;
          if (candidateSlug && candidateSlug !== slug) {
            aliasRedirectSlug = candidateSlug;
          }
        }
      } catch (err) {
        console.error("[slug] Failed resolving standee destination:", err);
        card = null;
        supabasePrimaryFailed = true;
      }
    }

    // Active-Passive Failover: if Supabase primary is unreachable, read from Worker + D1
    if (supabasePrimaryFailed && !card && !aliasRedirectSlug) {
      const workerUrl =
        (await readServerEnvVar("FAILOVER_WORKER_URL")) ||
        (await readServerEnvVar("NEXT_PUBLIC_FAILOVER_WORKER_URL"));
      if (workerUrl) {
        const failover = await readQrThroughFailoverWorker(slug, { workerUrl });
        if (failover.ok) {
          if (failover.aliasTargetSlug && failover.aliasTargetSlug !== slug) {
            aliasRedirectSlug = normalizePublicSlug(failover.aliasTargetSlug);
          } else if (!failover.card.deleted_at) {
            card = {
              destination_url: failover.card.destination_url,
              is_active: failover.card.is_active,
              business_name: failover.card.business_name,
              start_date: failover.card.start_date,
              end_date: failover.card.end_date,
            };
          }
        }
      }
    }
  }

  if (aliasRedirectSlug) {
    if (!resolvedFromCache && edgeCacheEnabled) {
      await setCachedQrPayload<CachedSlugResolution>(
        "card",
        slug,
        { kind: "alias", targetSlug: aliasRedirectSlug },
        true
      );
    }
    permanentRedirect(`/${aliasRedirectSlug}`);
  }

  const effectiveStatus = card ? getStandeeEffectiveStatus(card) : null;

  if (card && effectiveStatus === "active") {
    if (!resolvedFromCache && edgeCacheEnabled) {
      await setCachedQrPayload<CachedSlugResolution>(
        "card",
        slug,
        { kind: "card", card },
        true
      );
    }

    const destination = typeof card.destination_url === "string" ? card.destination_url : "";
    const hub = parseAllInOneHubPayload(destination);
    if (hub) {
      trackCardScan(slug, await shouldTrackCardScan(slug));
      return <PublicAllInOneHub hub={hub} slug={slug} />;
    }

    const contact = parseDynamicContactPayload(destination);
    if (contact) {
      trackCardScan(slug, await shouldTrackCardScan(slug));
      return <PublicContactCard contact={contact} slug={slug} />;
    }

    if (isSafeHttpUrl(destination)) {
      trackCardScan(slug, await shouldTrackCardScan(slug));
      redirect(destination);
    }
  }

  const isExpired = effectiveStatus === "expired";
  const isScheduled = effectiveStatus === "scheduled";
  const isPaused = Boolean(card) && !isExpired && !isScheduled;

  const badgeLabel = isExpired
    ? "Plan Expired"
    : isScheduled
    ? "Plan Scheduled"
    : isPaused
    ? "Link Paused"
    : "Link Inactive";

  const businessLabel = card?.business_name?.trim() || "QRNova Standee";
  const formattedEnd = formatShortSubscriptionDate(card?.end_date);
  const formattedStart = formatShortSubscriptionDate(card?.start_date);
  const hasScheduleDates = Boolean(card?.start_date || card?.end_date);

  const descriptionText = isExpired
    ? `The subscription plan for ${businessLabel}${
        formattedEnd ? ` ended on ${formattedEnd}` : " has expired"
      }. Contact support to renew and restore instant QR & NFC routing.`
    : isScheduled
    ? `This standee for ${businessLabel} is scheduled to go live${
        formattedStart ? ` on ${formattedStart}` : ""
      }. Contact support if you need early activation.`
    : isPaused
    ? `The QR & NFC link for ${businessLabel} is currently paused. Contact support to reactivate routing without reprinting.`
    : `This QRNova QR or NFC link is inactive or has not been assigned to an active destination yet.`;

  const StatusIcon = isExpired
    ? ClockAlert
    : isScheduled
    ? CalendarClock
    : isPaused
    ? PauseCircle
    : ShieldAlert;

  const emailSubject = isExpired
    ? `Renew QRNova Plan: ${businessLabel} (/${slug})`
    : `Activate QRNova Standee: ${businessLabel} (/${slug})`;

  return (
    <main className="min-h-screen bg-[#111214] text-[#F4F5F4] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-[#1B1C1F] rounded-[32px] border border-white/10 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.75)] p-3">
        <div className="bg-[#16171A] rounded-[26px] border border-white/8 p-7 text-center space-y-5">
          <div className="flex justify-center">
            <QRNovaLogo size="sm" tone="dark" />
          </div>

          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#25262A] border border-white/10 flex items-center justify-center text-[#F5E0C0]">
            <Nfc className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="space-y-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                isExpired
                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  : isScheduled
                  ? "bg-[#D6E2FA]/15 text-[#D6E2FA] border-[#D6E2FA]/30"
                  : "bg-[#F5E0C0]/15 text-[#F5E0C0] border-[#F5E0C0]/30"
              }`}
            >
              <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{badgeLabel}</span>
            </span>

            <h1 className="font-heading text-2xl font-bold text-white tracking-tight">
              {businessLabel}
            </h1>

            <p className="text-sm text-[#A1A4A2] leading-relaxed">
              {descriptionText}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <code className="font-mono text-xs bg-white/5 px-3 py-1 rounded-full border border-white/10 text-[#F4F5F4]">
              /{slug}
            </code>
            {hasScheduleDates && (
              <span className="font-mono text-[11px] bg-white/5 px-3 py-1 rounded-full border border-white/10 text-[#A1A4A2]">
                {formatSubscriptionRange(card?.start_date, card?.end_date)}
              </span>
            )}
          </div>

          <a
            href={`mailto:support@qrnova.app?subject=${encodeURIComponent(
              emailSubject
            )}`}
            className="tr-btn-press inline-flex w-full min-h-[44px] items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-sm font-semibold"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>{isExpired ? "Contact Support to Renew" : "Contact Reseller Support"}</span>
          </a>

          <p className="text-[11px] text-[#6A6D6B]">
            Powered by QRNova · Dynamic QR &amp; NFC Routing
          </p>
        </div>
      </div>
    </main>
  );
}
