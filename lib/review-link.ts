export type ReviewLinkResolution =
  | { ok: true; type: "writereview"; placeId: string; reviewUrl: string }
  | { ok: true; type: "cid"; cid: string; reviewUrl: string }
  | {
      ok: false;
      type: "passthrough";
      reviewUrl: string;
      message: string;
    };

export const PASSTHROUGH_FALLBACK_MESSAGE =
  "Could not extract Place ID automatically; kept original Maps link.";

const SHORT_GOOGLE_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "share.google",
]);

/** Extract the first URL from pasted mobile share text or raw input. */
export function extractCandidateUrlFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch?.[0]) {
    return urlMatch[0].replace(/[),.;!?]+$/, "");
  }
  const bareDomainMatch = trimmed.match(
    /\b((?:maps\.app\.goo\.gl|goo\.gl|g\.page|share\.google|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps)[^\s"'<>]*)/i
  );
  if (bareDomainMatch?.[1]) {
    return `https://${bareDomainMatch[1].replace(/[),.;!?]+$/, "")}`;
  }
  return trimmed;
}

/** Restrict server-side fetches strictly to known Google Maps / short-link / consent hosts (SSRF guard). */
export function isAllowedGoogleFetchHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    SHORT_GOOGLE_HOSTS.has(host) ||
    host === "g.page" ||
    host === "search.google.com" ||
    host === "consent.google.com"
  ) {
    return true;
  }
  if (/^maps\.google\.[a-z.]{2,}$/i.test(host)) {
    return true;
  }
  if (/^(www\.)?google\.[a-z.]{2,}$/i.test(host)) {
    return true;
  }
  return false;
}

/** Check if a URL is a Google Maps short link (`maps.app.goo.gl`, `goo.gl`, `share.google`). */
export function isShortGoogleMapsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      SHORT_GOOGLE_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

/** Unwrap Google Consent (`consent.google.com/m?continue=...`) or Google redirector (`/url?q=...`) URLs. */
export function unwrapGoogleConsentOrContinueUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isConsent = host === "consent.google.com";
    const isGoogleRedirect =
      /^((www|maps)\.)?google\.[a-z.]{2,}$/i.test(host) &&
      parsed.pathname === "/url";

    if (!isConsent && !isGoogleRedirect) {
      return rawUrl;
    }

    for (const param of ["continue", "q", "url"]) {
      const candidate = parsed.searchParams.get(param);
      if (candidate) {
        try {
          const target = new URL(candidate);
          if (
            (target.protocol === "http:" || target.protocol === "https:") &&
            isAllowedGoogleFetchHost(target.hostname)
          ) {
            return target.toString();
          }
        } catch {
          // Ignore malformed continue param
        }
      }
    }
  } catch {
    // Ignore parse failures
  }
  return rawUrl;
}

/** Check whether a URL typed/pasted by the user looks like a Google Maps link that should auto-resolve. */
export function shouldAutoResolveReviewLink(rawUrl: string): boolean {
  const trimmed = extractCandidateUrlFromInput(rawUrl);
  if (!trimmed) return false;
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      SHORT_GOOGLE_HOSTS.has(host) ||
      host === "g.page" ||
      host === "search.google.com" ||
      host === "consent.google.com"
    ) {
      return true;
    }
    if (/^maps\.google\.[a-z.]{2,}$/i.test(host)) return true;
    if (/^(www\.)?google\.[a-z.]{2,}$/i.test(host)) {
      return (
        parsed.pathname.toLowerCase().includes("/maps") ||
        /[?&](placeid|place_id|query_place_id|cid|ftid|ludocid|q)=/i.test(
          parsed.search
        ) ||
        /!1s(ChIJ|0x)/i.test(candidate)
      );
    }
    return false;
  } catch {
    return false;
  }
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Extract `ChIJ...` Place ID from query params or `!1sChIJ...` path segments. */
export function extractPlaceIdFromUrl(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    for (const [key, val] of parsed.searchParams.entries()) {
      const k = key.toLowerCase();
      if (k === "placeid" || k === "place_id" || k === "query_place_id") {
        const clean = val.trim();
        if (/^ChIJ[A-Za-z0-9_-]{10,}$/.test(clean)) {
          return clean;
        }
      }
      if (k === "q" || k === "query") {
        const prefixMatch = val.trim().match(/^place_id:(ChIJ[A-Za-z0-9_-]{10,})$/i);
        if (prefixMatch?.[1]) {
          return prefixMatch[1];
        }
      }
    }
  } catch {
    // Fall through to pattern scan
  }

  const decodedOnce = safeDecode(urlStr);
  const decodedTwice = safeDecode(decodedOnce);
  for (const text of [urlStr, decodedOnce, decodedTwice]) {
    const match = text.match(/!1s(ChIJ[A-Za-z0-9_-]{10,})/);
    if (match?.[1]) {
      return match[1];
    }
    const queryMatch = text.match(
      /[?&](?:placeid|place_id|query_place_id)=(ChIJ[A-Za-z0-9_-]{10,})/i
    );
    if (queryMatch?.[1]) {
      return queryMatch[1];
    }
  }

  return null;
}

/** Extract `ChIJ...` Place ID from fetched Google Maps HTML content. */
export function extractPlaceIdFromHtml(html: string): string | null {
  if (!html) return null;
  const direct = html.match(/ChIJ[A-Za-z0-9_-]{20,}/);
  if (direct?.[0]) return direct[0];

  const unescaped = html.replace(/\\u002d/gi, "-").replace(/\\u005f/gi, "_");
  const escapedMatch = unescaped.match(/ChIJ[A-Za-z0-9_-]{20,}/);
  return escapedMatch?.[0] ?? null;
}

/** Extract a target Maps redirect URL from Firebase Dynamic Links / meta-refresh / canonical HTML. */
export function extractRedirectUrlFromHtml(
  html: string,
  baseUrl = "https://www.google.com"
): string | null {
  if (!html) return null;

  const metaRefresh =
    html.match(
      /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"';\s>]+)/i
    ) ||
    html.match(
      /<meta[^>]+content=["'][^"']*url=([^"';\s>]+)[^>]+http-equiv=["']?refresh["']?/i
    );

  const ogUrl =
    html.match(
      /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i
    ) ||
    html.match(
      /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i
    );

  const mapsLink = html.match(
    /https:\/\/(?:www\.google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|search\.google\.com\/local\/writereview)[^\s"'<>\\]+/i
  );

  const candidates = [metaRefresh?.[1], ogUrl?.[1], mapsLink?.[0]].filter(
    Boolean
  ) as string[];

  for (const raw of candidates) {
    const clean = raw
      .replace(/&amp;/g, "&")
      .replace(/\\u0026/gi, "&")
      .replace(/\\u003d/gi, "=")
      .replace(/\\\//g, "/");
    try {
      const parsed = new URL(clean, baseUrl);
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        isAllowedGoogleFetchHost(parsed.hostname) &&
        !isShortGoogleMapsUrl(parsed.toString())
      ) {
        return unwrapGoogleConsentOrContinueUrl(parsed.toString());
      }
    } catch {
      // Try next candidate
    }
  }

  return null;
}

/** Extract the internal Google Maps `/maps/preview/place?...` JSON endpoint embedded in SSR HTML. */
export function extractMapsPreviewPlaceUrl(
  html: string,
  baseOrigin = "https://www.google.com"
): string | null {
  if (!html) return null;
  const normalizedHtml = html
    .replace(/\\\//g, "/")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003d/gi, "=")
    .replace(/&amp;/g, "&");
  const match = normalizedHtml.match(/\/maps\/preview\/place\?[^"\\<\s]+/);
  if (!match?.[0]) return null;
  try {
    const parsed = new URL(match[0], baseOrigin);
    if (
      !isAllowedGoogleFetchHost(parsed.hostname) ||
      parsed.pathname !== "/maps/preview/place"
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Extract `!1s0x...:0x...` hex pair or `?cid=...` decimal CID cleanly. */
export function extractCidFromUrl(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const cidParam =
      parsed.searchParams.get("cid") || parsed.searchParams.get("ludocid");
    if (cidParam && /^\d{5,}$/.test(cidParam.trim())) {
      return cidParam.trim();
    }
  } catch {
    // Fall through to hex pair extraction
  }

  const decodedOnce = safeDecode(urlStr);
  const decodedTwice = safeDecode(decodedOnce);
  for (const text of [urlStr, decodedOnce, decodedTwice]) {
    const match = text.match(/!1s0x[0-9a-fA-F]+:(0x[0-9a-fA-F]+)/);
    if (match?.[1]) {
      try {
        return BigInt(match[1]).toString(10);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Resolve direct Google Write-a-Review URL or CID fallback from expanded URL + optional HTML. */
export function resolveReviewLinkFromData(
  fullUrl: string,
  html?: string
): ReviewLinkResolution {
  const placeIdFromUrl = extractPlaceIdFromUrl(fullUrl);
  if (placeIdFromUrl) {
    return {
      ok: true,
      type: "writereview",
      placeId: placeIdFromUrl,
      reviewUrl: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(
        placeIdFromUrl
      )}`,
    };
  }

  if (html) {
    const placeIdFromHtml = extractPlaceIdFromHtml(html);
    if (placeIdFromHtml) {
      return {
        ok: true,
        type: "writereview",
        placeId: placeIdFromHtml,
        reviewUrl: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(
          placeIdFromHtml
        )}`,
      };
    }
  }

  const cid = extractCidFromUrl(fullUrl);
  if (cid) {
    return {
      ok: true,
      type: "cid",
      cid,
      reviewUrl: `https://maps.google.com/?cid=${cid}`,
    };
  }

  return {
    ok: false,
    type: "passthrough",
    reviewUrl: fullUrl,
    message: PASSTHROUGH_FALLBACK_MESSAGE,
  };
}

export interface ValidatedGoogleFetchOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxHops?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Perform a bounded manual-redirect HTTP GET that validates `https:` protocol and
 * `isAllowedGoogleFetchHost()` before the initial fetch and before every 3xx hop (SSRF guard).
 */
export async function fetchGoogleUrlWithValidatedRedirects(
  startUrl: string,
  options: ValidatedGoogleFetchOptions = {}
): Promise<{ response: Response; finalUrl: string }> {
  const maxHops = options.maxHops ?? 5;
  const timeoutMs = options.timeoutMs ?? 9000;
  const fetchFn = options.fetchImpl ?? fetch;

  let currentUrl = unwrapGoogleConsentOrContinueUrl(startUrl);
  let parsed = new URL(currentUrl);
  if (parsed.protocol === "http:" && isAllowedGoogleFetchHost(parsed.hostname)) {
    parsed.protocol = "https:";
    currentUrl = parsed.toString();
  }

  for (let hop = 0; hop <= maxHops; hop++) {
    parsed = new URL(currentUrl);
    if (parsed.protocol !== "https:") {
      throw new Error(
        `Blocked non-HTTPS Google fetch protocol: ${parsed.protocol}`
      );
    }
    if (!isAllowedGoogleFetchHost(parsed.hostname)) {
      throw new Error(
        `Blocked disallowed Google fetch host: ${parsed.hostname}`
      );
    }

    const res = await fetchFn(currentUrl, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: options.headers,
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        return { response: res, finalUrl: currentUrl };
      }
      if (hop === maxHops) {
        throw new Error(`Exceeded maximum Google redirect hops (${maxHops}).`);
      }

      const nextParsed = new URL(location, currentUrl);
      if (nextParsed.protocol !== "https:") {
        throw new Error(
          `Blocked non-HTTPS redirect hop: ${nextParsed.protocol}`
        );
      }
      if (!isAllowedGoogleFetchHost(nextParsed.hostname)) {
        throw new Error(
          `Blocked redirect hop to disallowed host: ${nextParsed.hostname}`
        );
      }

      const unwrappedNext = unwrapGoogleConsentOrContinueUrl(
        nextParsed.toString()
      );
      if (unwrappedNext === currentUrl) {
        return { response: res, finalUrl: currentUrl };
      }
      currentUrl = unwrappedNext;
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error(`Exceeded maximum Google redirect hops (${maxHops}).`);
}
