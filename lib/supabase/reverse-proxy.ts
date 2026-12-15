import {
  buildSupabaseProxyTargetUrl,
  getSupabaseUpstreamUrl,
} from "./config";
import { validateSupabaseProxyPath } from "./proxy-path";

export { validateSupabaseProxyPath, type ProxyPathValidation } from "./proxy-path";

const PROXY_TIMEOUT_MS = 8_000;
const RETRY_DELAY_MS = 150;

const STRIP_REQUEST_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "content-length",
  "accept-encoding",
  "cdn-loop",
  "true-client-ip",
  "x-real-ip",
  "forwarded",
  "via",
]);

function shouldStripRequestHeader(lowerName: string): boolean {
  return (
    STRIP_REQUEST_HEADERS.has(lowerName) ||
    lowerName.startsWith("cf-") ||
    lowerName.startsWith("x-forwarded-")
  );
}

const STRIP_RESPONSE_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
]);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Reverse-proxy any `/supabase/*` request to the Supabase upstream origin,
 * preserving HTTP method, query string, headers (minus host/hop-by-hop/Cloudflare edge headers),
 * and body, with a single automatic retry on transient 530 / DNS / network errors.
 */
export async function proxySupabaseRequest(
  request: Request
): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const pathCheck = validateSupabaseProxyPath(incomingUrl.pathname);
  if (!pathCheck.allowed) {
    return Response.json(
      { error: pathCheck.reason ?? "Forbidden Supabase proxy path." },
      { status: 403 }
    );
  }

  const upstreamOrigin = getSupabaseUpstreamUrl();
  if (!upstreamOrigin) {
    console.error(
      "[supabase-proxy] Refusing to proxy request without configured SUPABASE_UPSTREAM_URL or direct NEXT_PUBLIC_SUPABASE_URL."
    );
    return Response.json(
      { error: "Supabase upstream is not configured for this environment." },
      { status: 503 }
    );
  }
  const targetUrl = buildSupabaseProxyTargetUrl(request.url, upstreamOrigin);

  // Guard against accidental self-proxying if upstream equals current host
  if (
    targetUrl.origin === incomingUrl.origin &&
    (targetUrl.pathname === "/supabase" ||
      targetUrl.pathname.startsWith("/supabase/"))
  ) {
    console.error(
      `[supabase-proxy] Loop prevented for ${incomingUrl.pathname} -> ${targetUrl.toString()}`
    );
    return Response.json(
      { error: "Supabase proxy upstream loop detected." },
      { status: 508 }
    );
  }

  const forwardHeaders = new Headers();
  request.headers.forEach((value, key) => {
    if (!shouldStripRequestHeader(key.toLowerCase())) {
      forwardHeaders.set(key, value);
    }
  });

  const method = request.method.toUpperCase();
  let bodyBuffer: ArrayBuffer | undefined;
  if (method !== "GET" && method !== "HEAD") {
    try {
      const buf = await request.arrayBuffer();
      if (buf.byteLength > 0) {
        bodyBuffer = buf;
      }
    } catch {
      bodyBuffer = undefined;
    }
  }

  let upstreamResponse: Response | null = null;
  let lastError: unknown = null;
  let timedOut = false;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
    try {
      upstreamResponse = await fetch(targetUrl.toString(), {
        method,
        headers: forwardHeaders,
        body: bodyBuffer ? bodyBuffer.slice(0) : undefined,
        redirect: "manual",
        signal: controller.signal,
      });

      if (upstreamResponse.status === 530 && attempt === 1) {
        console.warn(
          `[supabase-proxy] Upstream returned 530 for ${method} ${targetUrl.hostname}${targetUrl.pathname}; retrying once.`
        );
        await delay(RETRY_DELAY_MS);
        continue;
      }

      break;
    } catch (err) {
      lastError = err;
      timedOut = err instanceof Error && err.name === "AbortError";
      console.warn(
        `[supabase-proxy] Attempt ${attempt} failed for ${method} ${targetUrl.hostname}${targetUrl.pathname}:`,
        err instanceof Error ? err.message : err
      );
      if (attempt === 1 && !timedOut) {
        await delay(RETRY_DELAY_MS);
      } else if (timedOut) {
        break;
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  if (!upstreamResponse) {
    console.error(
      `[supabase-proxy] Exhausted retries for ${method} ${targetUrl.hostname}${targetUrl.pathname}:`,
      lastError instanceof Error ? lastError.message : lastError
    );
    return Response.json(
      {
        error: timedOut
          ? "Supabase upstream request timed out."
          : "Supabase upstream request failed.",
        upstreamHost: targetUrl.hostname,
      },
      { status: timedOut ? 504 : 502 }
    );
  }

  if (upstreamResponse.status === 530) {
    console.error(
      `[supabase-proxy] Upstream returned 530 (Origin DNS error) for ${method} ${targetUrl.hostname}${targetUrl.pathname}`
    );
  }

  const responseHeaders = new Headers();
  upstreamResponse.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (STRIP_RESPONSE_HEADERS.has(lower) || lower === "set-cookie") {
      return;
    }
    if (lower === "location" && value.startsWith(upstreamOrigin)) {
      const suffix = value.slice(upstreamOrigin.length);
      responseHeaders.set(
        key,
        `${incomingUrl.origin}/supabase${
          suffix.startsWith("/") ? suffix : `/${suffix}`
        }`
      );
      return;
    }
    responseHeaders.set(key, value);
  });

  const getSetCookie = (
    upstreamResponse.headers as Headers & { getSetCookie?: () => string[] }
  ).getSetCookie;
  if (typeof getSetCookie === "function") {
    for (const cookie of getSetCookie.call(upstreamResponse.headers)) {
      responseHeaders.append("set-cookie", cookie);
    }
  } else {
    const singleSetCookie = upstreamResponse.headers.get("set-cookie");
    if (singleSetCookie) {
      responseHeaders.append("set-cookie", singleSetCookie);
    }
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}
