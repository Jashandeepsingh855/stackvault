import type { Card, StandeeEffectiveStatus } from "./types";

export const RESERVED_SLUGS = new Set([
  "q",
  "login",
  "dashboard",
  "cards",
  "menu",
  "menus",
  "bills",
  "tracker",
  "settings",
  "design-preview",
  "supabase",
  "api",
  "auth",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

/** Normalize an incoming dynamic route slug cleanly for case-insensitive DB lookup. */
export function normalizePublicSlug(input: string): string {
  try {
    return decodeURIComponent(input).trim().toLowerCase();
  } catch {
    return input.trim().toLowerCase();
  }
}

/** Normalize user input into a URL-safe lowercase slug. */
export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
}

/** Generate a clean slug from the business name or fallback to card-XXX. */
export function generateCardSlug(businessName?: string): string {
  const num = Math.floor(100 + Math.random() * 900);
  const base = businessName ? sanitizeSlug(businessName) : "";
  if (!base || RESERVED_SLUGS.has(base)) {
    return `card-${num}`;
  }
  const shortBase = base.slice(0, 24).replace(/-+$/g, "");
  return `${shortBase}-${num}`;
}

/** Reject dangerous schemes; allow only http/https destinations. */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Prepend https:// if user omitted a scheme, then validate as http/https. */
export function normalizeDestinationUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
}

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex.trim());
}

/** Detect Vercel preview deployment URLs so QR codes never encode ephemeral preview links. */
export function isPreviewDeploymentHost(originOrHost: string): boolean {
  const host = originOrHost
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .toLowerCase();
  if (!host.endsWith(".vercel.app")) return false;
  return /-git-/.test(host) || /-[a-z0-9]{9}-[a-z0-9-]+s-projects\.vercel\.app$/.test(host);
}

/**
 * Resolve the canonical public origin for QR codes:
 * 1) Explicit NEXT_PUBLIC_SITE_URL
 * 2) Vercel's clean production URL (NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL)
 * 3) Runtime browser origin (e.g. localhost:3000 or custom domain)
 */
export function resolveCanonicalOrigin(
  runtimeOrigin?: string,
  envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL,
  envVercelProdUrl = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL
): string {
  const explicit = envSiteUrl?.trim().replace(/\/+$/, "");
  if (explicit && isSafeHttpUrl(explicit)) {
    return explicit;
  }

  const vercelProd = envVercelProdUrl?.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (vercelProd) {
    return `https://${vercelProd}`;
  }

  if (runtimeOrigin && isSafeHttpUrl(runtimeOrigin)) {
    return runtimeOrigin.replace(/\/+$/, "");
  }

  return "https://qrnova.app";
}

/** Format a Date into YYYY-MM-DD in local calendar time for <input type="date">. */
export function formatLocalDateInput(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Normalize a nullable date or ISO timestamp string into YYYY-MM-DD (or ""). */
export function toDateInputString(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const isoPrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix) return isoPrefix[1];
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? "" : formatLocalDateInput(parsed);
}

/** Parse a subscription start/end string into an exact inclusive boundary Date. */
export function parseSubscriptionBoundary(
  value: string | null | undefined,
  boundary: "start" | "end"
): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const constructed = new Date(
      year,
      month - 1,
      day,
      boundary === "start" ? 0 : 23,
      boundary === "start" ? 0 : 59,
      boundary === "start" ? 0 : 59,
      boundary === "start" ? 0 : 999
    );
    if (
      constructed.getFullYear() !== year ||
      constructed.getMonth() !== month - 1 ||
      constructed.getDate() !== day
    ) {
      return null;
    }
    return constructed;
  }

  // If a timestamptz midnight value is returned (e.g. T00:00:00Z), align to whole calendar day
  const midnightMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.000)?(?:Z|[+-]\d{2}:?\d{2})?$/
  );
  if (midnightMatch) {
    return parseSubscriptionBoundary(
      `${midnightMatch[1]}-${midnightMatch[2]}-${midnightMatch[3]}`,
      boundary
    );
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Add 1 month or 1 year from a YYYY-MM-DD base date while clamping month-end days cleanly. */
export function addSubscriptionDuration(
  baseDateStr: string | null | undefined,
  preset: "1_month" | "1_year",
  fallbackNow = new Date()
): string {
  const startBoundary =
    parseSubscriptionBoundary(baseDateStr, "start") ??
    new Date(
      fallbackNow.getFullYear(),
      fallbackNow.getMonth(),
      fallbackNow.getDate(),
      0,
      0,
      0,
      0
    );

  const year = startBoundary.getFullYear();
  const month = startBoundary.getMonth();
  const day = startBoundary.getDate();

  const targetYear = preset === "1_year" ? year + 1 : year;
  const targetMonth = preset === "1_month" ? month + 1 : month;
  const maxDayInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const targetDate = new Date(
    targetYear,
    targetMonth,
    Math.min(day, maxDayInTargetMonth)
  );
  return formatLocalDateInput(targetDate);
}

/** Resolve effective routing state from is_active, start_date, and end_date. */
export function getStandeeEffectiveStatus(
  standee: {
    is_active: boolean;
    start_date?: string | null;
    end_date?: string | null;
  },
  now = new Date()
): StandeeEffectiveStatus {
  const endBoundary = parseSubscriptionBoundary(standee.end_date, "end");
  if (endBoundary && now.getTime() > endBoundary.getTime()) {
    return "expired";
  }

  const startBoundary = parseSubscriptionBoundary(standee.start_date, "start");
  if (startBoundary && now.getTime() < startBoundary.getTime()) {
    return "scheduled";
  }

  return standee.is_active ? "active" : "paused";
}

/** Check if an active standee has an end_date expiring within N days. */
export function isStandeeExpiringSoon(
  standee: {
    is_active: boolean;
    start_date?: string | null;
    end_date?: string | null;
  },
  now = new Date(),
  withinDays = 30
): boolean {
  if (getStandeeEffectiveStatus(standee, now) !== "active") return false;
  const endBoundary = parseSubscriptionBoundary(standee.end_date, "end");
  if (!endBoundary) return false;
  const diffMs = endBoundary.getTime() - now.getTime();
  return diffMs >= 0 && diffMs <= withinDays * 24 * 60 * 60 * 1000;
}

/** Push end_date forward by 1 year from max(today, current end_date) when renewing. */
export function getNextAnnualRenewalDate(
  currentEndDate: string | null | undefined,
  now = new Date()
): string {
  const existingEnd = parseSubscriptionBoundary(currentEndDate, "end");
  const baseDate =
    existingEnd && existingEnd.getTime() >= now.getTime()
      ? toDateInputString(currentEndDate)
      : formatLocalDateInput(now);
  return addSubscriptionDuration(baseDate, "1_year", now);
}

/** Format a YYYY-MM-DD / ISO date cleanly for badges & labels (e.g. "05 Dec 2026"). */
export function formatShortSubscriptionDate(value?: string | null): string {
  const parsed = parseSubscriptionBoundary(value, "start");
  if (!parsed) return "";
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Format a human-readable subscription range for dashboard tables & cards. */
export function formatSubscriptionRange(
  startDate?: string | null,
  endDate?: string | null
): string {
  const startText = formatShortSubscriptionDate(startDate);
  const endText = formatShortSubscriptionDate(endDate);
  if (startText && endText) return `${startText} → ${endText}`;
  if (startText) return `${startText} → Lifetime`;
  if (endText) return `Until ${endText}`;
  return "Lifetime";
}

export function computeDashboardStats(cards: Card[], now = new Date()) {
  const nonArchived = cards.filter((c) => !c.deleted_at);
  const archivedCards = cards.length - nonArchived.length;
  const totalCards = nonArchived.length;
  const totalScans = nonArchived.reduce((sum, c) => sum + (c.scan_count || 0), 0);
  let activeCards = 0;
  let pausedCards = 0;
  let expiredCards = 0;
  let scheduledCards = 0;

  for (const card of nonArchived) {
    const status = getStandeeEffectiveStatus(card, now);
    if (status === "active") activeCards += 1;
    else if (status === "expired") expiredCards += 1;
    else if (status === "scheduled") scheduledCards += 1;
    else pausedCards += 1;
  }

  const topCard = nonArchived.reduce<Card | null>(
    (best, c) => (!best || c.scan_count > best.scan_count ? c : best),
    null
  );

  return {
    totalCards,
    totalScans,
    activeCards,
    pausedCards,
    expiredCards,
    scheduledCards,
    archivedCards,
    topCard,
  };
}
