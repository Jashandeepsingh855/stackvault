export const SCAN_COOKIE_NAME = "qrnova_scans";
export const SCAN_SKIP_HEADER = "x-qrnova-skip-scan";
export const SCAN_ALLOW_HEADER = "x-qrnova-allow-scan";
export const SCAN_COOLDOWN_SECONDS = 60 * 60 * 24; // 24 hours per browser per QR/menu
export const MAX_SCAN_COOKIE_ENTRIES = 25;

export interface ScanTarget {
  kind: "card" | "menu";
  slug: string;
  key: string;
}

const BOT_OR_PREVIEW_UA_PATTERN =
  /bot\b|crawl|spider|slurp|mediapartners|adsbot|bingpreview|whatsapp|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|telegrambot|linkedinbot|pinterest|embedly|quora link preview|vkshare|applebot|googlebot|bingbot|yandex|baiduspider|duckduckbot|petalbot|semrush|ahrefs|mj12bot|bytespider|gptbot|claudebot|anthropic|perplexity|curl\/|wget\/|python-requests|aiohttp|httpx|axios\/|node-fetch|undici|go-http-client|java\/|okhttp|libwww-perl|uptime|pingdom|statuscake|lighthouse|pagespeed/i;

const BLOCKED_SEC_FETCH_DESTS = new Set([
  "audio",
  "audioworklet",
  "embed",
  "empty",
  "font",
  "image",
  "manifest",
  "object",
  "paintworklet",
  "report",
  "script",
  "serviceworker",
  "sharedworker",
  "style",
  "track",
  "video",
  "worker",
  "xslt",
]);

/**
 * Identify whether a pathname maps to a public standee QR (`/slug`, `/q/slug`)
 * or public digital menu (`/menu/slug`). Returns null for dashboard/app/asset routes.
 */
export function parseTrackableScanTarget(
  pathname: string,
  reservedSlugs: ReadonlySet<string>
): ScanTarget | null {
  const trimmed =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  if (!trimmed || trimmed === "/") return null;

  const rawSegments = trimmed.split("/").filter(Boolean);
  if (rawSegments.length === 1) {
    const slug = decodeSegmentSafe(rawSegments[0]);
    if (!slug || slug.startsWith("_") || slug.includes(".") || reservedSlugs.has(slug)) {
      return null;
    }
    return { kind: "card", slug, key: `c.${slug}` };
  }

  if (rawSegments.length === 2) {
    const prefix = decodeSegmentSafe(rawSegments[0]);
    const slug = decodeSegmentSafe(rawSegments[1]);
    if (!slug || slug.startsWith("_") || slug.includes(".")) {
      return null;
    }
    if (prefix === "q") {
      return { kind: "card", slug, key: `c.${slug}` };
    }
    if (prefix === "menu") {
      return { kind: "menu", slug, key: `m.${slug}` };
    }
  }

  return null;
}

function decodeSegmentSafe(segment: string): string {
  try {
    return decodeURIComponent(segment).trim().toLowerCase();
  } catch {
    return segment.trim().toLowerCase();
  }
}

export function parseScanCookieMap(
  rawCookie: string | undefined | null,
  nowSeconds = Math.floor(Date.now() / 1000)
): Map<string, number> {
  const map = new Map<string, number>();
  if (!rawCookie) return map;

  for (const part of rawCookie.split(",")) {
    const sep = part.lastIndexOf("~");
    if (sep <= 0) continue;
    const rawKey = part.slice(0, sep);
    const exp = Number(part.slice(sep + 1));
    if (!Number.isFinite(exp) || exp <= nowSeconds) continue;
    try {
      const key = decodeURIComponent(rawKey).replace(/^(c|m):/, "$1.");
      if (key) map.set(key, exp);
    } catch {
      // Ignore malformed entry
    }
  }
  return map;
}

export function serializeScanCookieMap(
  map: Map<string, number>,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const active = Array.from(map.entries())
    .filter(([, exp]) => Number.isFinite(exp) && exp > nowSeconds)
    .sort((a, b) => a[1] - b[1]);

  const capped =
    active.length > MAX_SCAN_COOKIE_ENTRIES
      ? active.slice(active.length - MAX_SCAN_COOKIE_ENTRIES)
      : active;

  return capped
    .map(([k, exp]) => `${k.replace(/[^a-z0-9._-]/gi, "")}~${Math.floor(exp)}`)
    .join(",");
}

export interface HeaderReader {
  get(name: string): string | null;
}

export interface ScanEligibilityInput {
  method?: string;
  headers: HeaderReader;
  hasRscQueryParam?: boolean;
  cookieValue?: string | null;
  targetKey: string;
  nowSeconds?: number;
}

export interface ScanEligibilityResult {
  shouldCount: boolean;
  reason:
    | "ok"
    | "non_get"
    | "prefetch"
    | "rsc"
    | "non_document"
    | "bot"
    | "duplicate_recent"
    | "skip_header";
  nextCookieValue?: string;
}

export function evaluateScanEligibility({
  method = "GET",
  headers,
  hasRscQueryParam = false,
  cookieValue,
  targetKey,
  nowSeconds = Math.floor(Date.now() / 1000),
}: ScanEligibilityInput): ScanEligibilityResult {
  if (headers.get(SCAN_SKIP_HEADER) === "1") {
    return { shouldCount: false, reason: "skip_header" };
  }

  if (headers.get(SCAN_ALLOW_HEADER) === "1") {
    return { shouldCount: true, reason: "ok" };
  }

  if (method.toUpperCase() !== "GET") {
    return { shouldCount: false, reason: "non_get" };
  }

  const purpose = (headers.get("purpose") ?? "").toLowerCase();
  const secPurpose = (headers.get("sec-purpose") ?? "").toLowerCase();
  const xPurpose = (headers.get("x-purpose") ?? "").toLowerCase();
  if (
    purpose.includes("prefetch") ||
    secPurpose.includes("prefetch") ||
    secPurpose.includes("prerender") ||
    xPurpose.includes("preview") ||
    headers.get("next-router-prefetch") === "1" ||
    headers.get("x-middleware-prefetch") === "1"
  ) {
    return { shouldCount: false, reason: "prefetch" };
  }

  if (headers.get("rsc") === "1" || hasRscQueryParam) {
    return { shouldCount: false, reason: "rsc" };
  }

  const secFetchDest = (headers.get("sec-fetch-dest") ?? "").toLowerCase();
  if (secFetchDest && BLOCKED_SEC_FETCH_DESTS.has(secFetchDest)) {
    return { shouldCount: false, reason: "non_document" };
  }

  const ua = (headers.get("user-agent") ?? "").trim();
  if (!ua || BOT_OR_PREVIEW_UA_PATTERN.test(ua)) {
    return { shouldCount: false, reason: "bot" };
  }

  const seenMap = parseScanCookieMap(cookieValue, nowSeconds);
  const existingExp = seenMap.get(targetKey);
  if (existingExp && existingExp > nowSeconds) {
    return { shouldCount: false, reason: "duplicate_recent" };
  }

  seenMap.set(targetKey, nowSeconds + SCAN_COOLDOWN_SECONDS);
  return {
    shouldCount: true,
    reason: "ok",
    nextCookieValue: serializeScanCookieMap(seenMap, nowSeconds),
  };
}
