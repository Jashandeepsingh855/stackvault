import { NextResponse } from "next/server";
import { normalizeDestinationUrl } from "@/lib/cards";
import {
  createClient,
  getAuthenticatedServerContext,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  PASSTHROUGH_FALLBACK_MESSAGE,
  extractCandidateUrlFromInput,
  extractCidFromUrl,
  extractMapsPreviewPlaceUrl,
  extractPlaceIdFromHtml,
  extractPlaceIdFromUrl,
  extractRedirectUrlFromHtml,
  isAllowedGoogleFetchHost,
  isShortGoogleMapsUrl,
  resolveReviewLinkFromData,
  shouldAutoResolveReviewLink,
  unwrapGoogleConsentOrContinueUrl,
} from "@/lib/review-link";

export const dynamic = "force-dynamic";

const MAX_HTML_SCAN_BYTES = 1_500_000;
const RESOLVER_UA = "QRNovaLinkResolver/1.0";
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function toWriteReviewResponse(placeId: string) {
  return NextResponse.json({
    ok: true,
    type: "writereview" as const,
    placeId,
    reviewUrl: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(
      placeId
    )}`,
  });
}

async function isRequestAuthenticated(): Promise<boolean> {
  if (!isSupabaseServerConfigured()) {
    return true;
  }

  try {
    const ctx = await getAuthenticatedServerContext();
    if (ctx?.userId) return true;
  } catch {
    // Fall through to getUser fallback
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user?.id);
  } catch {
    return false;
  }
}

/**
 * Expand Google short URLs (`maps.app.goo.gl`, `goo.gl`, `g.page`, `share.google`),
 * unwrap `consent.google.com/m?continue=...` walls, and parse Firebase Dynamic Link
 * / meta-refresh HTML redirects when Google returns 200 instead of 302.
 */
async function expandGoogleRedirectChain(startUrl: string): Promise<{
  expandedUrl: string;
  prefetchedHtml: string;
}> {
  let currentUrl = unwrapGoogleConsentOrContinueUrl(startUrl);
  let prefetchedHtml = "";

  for (let hop = 0; hop < 8; hop++) {
    const useResolverUa = isShortGoogleMapsUrl(currentUrl);
    const res = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(7000),
      headers: {
        "User-Agent": useResolverUa ? RESOLVER_UA : BROWSER_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) break;

      let nextParsed: URL;
      try {
        nextParsed = new URL(location, currentUrl);
      } catch {
        break;
      }

      if (
        (nextParsed.protocol !== "http:" && nextParsed.protocol !== "https:") ||
        !isAllowedGoogleFetchHost(nextParsed.hostname)
      ) {
        break;
      }

      const unwrapped = unwrapGoogleConsentOrContinueUrl(nextParsed.toString());
      if (unwrapped === currentUrl) break;
      currentUrl = unwrapped;
      continue;
    }

    const contentType = res.headers.get("content-type") ?? "";
    if (
      contentType.includes("text/html") ||
      contentType.includes("text/plain") ||
      !contentType
    ) {
      const bodyText = (await res.text()).slice(0, MAX_HTML_SCAN_BYTES);
      const htmlRedirect = extractRedirectUrlFromHtml(bodyText, currentUrl);
      if (htmlRedirect && htmlRedirect !== currentUrl) {
        currentUrl = htmlRedirect;
        continue;
      }
      prefetchedHtml = bodyText;
    }

    break;
  }

  return {
    expandedUrl: unwrapGoogleConsentOrContinueUrl(currentUrl),
    prefetchedHtml,
  };
}

async function resolvePlaceIdFromGoogleUrl(
  targetUrl: string,
  initialHtml = ""
): Promise<{ placeId: string | null; finalUrl: string }> {
  let finalUrl = targetUrl;
  let html = initialHtml;

  if (!html) {
    const pageRes = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(9000),
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (pageRes.url) {
      try {
        const parsedFinal = new URL(pageRes.url);
        if (
          (parsedFinal.protocol === "http:" ||
            parsedFinal.protocol === "https:") &&
          isAllowedGoogleFetchHost(parsedFinal.hostname)
        ) {
          finalUrl = unwrapGoogleConsentOrContinueUrl(pageRes.url);
        }
      } catch {
        // Ignore unparseable response URL
      }
    }

    const directFromFinal = extractPlaceIdFromUrl(finalUrl);
    if (directFromFinal) {
      return { placeId: directFromFinal, finalUrl };
    }

    const contentType = pageRes.headers.get("content-type") ?? "";
    if (
      contentType.includes("text/html") ||
      contentType.includes("text/plain") ||
      !contentType
    ) {
      html = (await pageRes.text()).slice(0, MAX_HTML_SCAN_BYTES);
    }
  }

  const htmlPlaceId = extractPlaceIdFromHtml(html);
  if (htmlPlaceId) {
    return { placeId: htmlPlaceId, finalUrl };
  }

  let baseOrigin = "https://www.google.com";
  try {
    const parsedOrigin = new URL(finalUrl).origin;
    if (isAllowedGoogleFetchHost(new URL(parsedOrigin).hostname)) {
      baseOrigin = parsedOrigin;
    }
  } catch {
    baseOrigin = "https://www.google.com";
  }

  const previewUrl = extractMapsPreviewPlaceUrl(html, baseOrigin);
  if (previewUrl) {
    const previewRes = await fetch(previewUrl, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(7000),
      headers: {
        "User-Agent": BROWSER_UA,
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    const previewText = (await previewRes.text()).slice(0, MAX_HTML_SCAN_BYTES);
    const previewPlaceId = extractPlaceIdFromHtml(previewText);
    if (previewPlaceId) {
      return { placeId: previewPlaceId, finalUrl };
    }
  }

  return { placeId: null, finalUrl };
}

export async function POST(request: Request) {
  try {
    const authed = await isRequestAuthenticated();
    if (!authed) {
      return NextResponse.json(
        { error: "Session expired. Refresh or sign in to convert review links." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      url?: unknown;
    } | null;

    if (!body || typeof body.url !== "string" || !body.url.trim()) {
      return NextResponse.json(
        { error: "Request body must include a valid { url } string." },
        { status: 400 }
      );
    }

    const extractedInput = extractCandidateUrlFromInput(body.url);
    const normalizedRaw = normalizeDestinationUrl(extractedInput);
    if (!normalizedRaw) {
      return NextResponse.json(
        { error: "Please enter a valid http:// or https:// Google Maps URL." },
        { status: 400 }
      );
    }

    const normalizedUrl = unwrapGoogleConsentOrContinueUrl(normalizedRaw);

    // Fast-path if the Place ID is already directly in the pasted URL
    const directPlaceId = extractPlaceIdFromUrl(normalizedUrl);
    if (directPlaceId) {
      return toWriteReviewResponse(directPlaceId);
    }

    if (!shouldAutoResolveReviewLink(normalizedUrl)) {
      return NextResponse.json(resolveReviewLinkFromData(normalizedUrl));
    }

    let expandedUrl = normalizedUrl;

    try {
      const expanded = await expandGoogleRedirectChain(normalizedUrl);
      expandedUrl = expanded.expandedUrl;

      // 1) Check expanded URL params or !1sChIJ... before fetching full page HTML
      const expandedPlaceId = extractPlaceIdFromUrl(expandedUrl);
      if (expandedPlaceId) {
        return toWriteReviewResponse(expandedPlaceId);
      }

      // 2) Fetch Maps HTML + /maps/preview/place endpoint to locate canonical ChIJ...
      const resolved = await resolvePlaceIdFromGoogleUrl(
        expandedUrl,
        expanded.prefetchedHtml
      );
      expandedUrl = resolved.finalUrl;

      if (resolved.placeId) {
        return toWriteReviewResponse(resolved.placeId);
      }

      // 3) If we only have a hex/query CID so far, query Google Maps ?cid=... once to upgrade to ChIJ
      const cid =
        extractCidFromUrl(expandedUrl) ?? extractCidFromUrl(normalizedUrl);
      if (cid) {
        const cidUrl = `https://www.google.com/maps?cid=${cid}`;
        if (expandedUrl !== cidUrl) {
          const fromCidLookup = await resolvePlaceIdFromGoogleUrl(cidUrl);
          if (fromCidLookup.placeId) {
            return toWriteReviewResponse(fromCidLookup.placeId);
          }
        }
        return NextResponse.json({
          ok: true,
          type: "cid",
          cid,
          reviewUrl: `https://maps.google.com/?cid=${cid}`,
        });
      }
    } catch {
      // Fallback cleanly to CID/passthrough extraction on expandedUrl or normalizedUrl
      const cid =
        extractCidFromUrl(expandedUrl) ?? extractCidFromUrl(normalizedUrl);
      if (cid) {
        return NextResponse.json({
          ok: true,
          type: "cid",
          cid,
          reviewUrl: `https://maps.google.com/?cid=${cid}`,
        });
      }
      return NextResponse.json(resolveReviewLinkFromData(expandedUrl));
    }

    return NextResponse.json({
      ok: false,
      type: "passthrough",
      reviewUrl: expandedUrl,
      message: PASSTHROUGH_FALLBACK_MESSAGE,
    });
  } catch (err) {
    console.error("[resolve-review-link] Unexpected failure:", err);
    return NextResponse.json(
      { error: "Failed to resolve review link. Please verify the Maps URL." },
      { status: 502 }
    );
  }
}
