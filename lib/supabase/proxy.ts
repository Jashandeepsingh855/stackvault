import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { RESERVED_SLUGS } from "@/lib/cards";
import {
  SCAN_ALLOW_HEADER,
  SCAN_COOKIE_NAME,
  SCAN_COOLDOWN_SECONDS,
  SCAN_SKIP_HEADER,
  evaluateScanEligibility,
  parseTrackableScanTarget,
} from "@/lib/scan-guard";
import { verifyPlatformAdminSession, type AdminAllowlistConfig } from "./admin";
import { getSupabaseEnvConfig } from "./config";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/cards",
  "/menus",
];

function readMiddlewareEnv(name: string): string {
  const fromProcess = process.env?.[name];
  if (typeof fromProcess === "string" && fromProcess.trim()) {
    return fromProcess.trim();
  }
  try {
    const symbol = Symbol.for("__cloudflare-context__");
    const globalObj = globalThis as unknown as Record<
      symbol,
      { env?: Record<string, unknown> } | undefined
    >;
    const raw = globalObj[symbol]?.env?.[name];
    return typeof raw === "string" ? raw.trim() : "";
  } catch {
    return "";
  }
}

function readMiddlewareAllowlist(): AdminAllowlistConfig {
  return {
    adminUserIds: readMiddlewareEnv("ADMIN_USER_IDS"),
    adminEmails: readMiddlewareEnv("ADMIN_EMAILS"),
  };
}

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function updateSession(request: NextRequest) {
  const { pathname, searchParams, protocol } = request.nextUrl;

  const isAuthAwarePath =
    isProtectedPath(pathname) || pathname === "/" || pathname === "/login";

  // Public QR standee & digital menu routes: enforce refresh/bot/prefetch deduplication
  if (!isAuthAwarePath) {
    const scanTarget = parseTrackableScanTarget(pathname, RESERVED_SLUGS);
    if (!scanTarget) {
      return NextResponse.next({ request });
    }

    const requestHeaders = new Headers(request.headers);
    // Strip spoofable incoming scan-decision headers before evaluating
    requestHeaders.delete(SCAN_SKIP_HEADER);
    requestHeaders.delete(SCAN_ALLOW_HEADER);

    const eligibility = evaluateScanEligibility({
      method: request.method,
      headers: requestHeaders,
      hasRscQueryParam: searchParams.has("_rsc"),
      cookieValue: request.cookies.get(SCAN_COOKIE_NAME)?.value,
      targetKey: scanTarget.key,
    });

    if (!eligibility.shouldCount) {
      requestHeaders.set(SCAN_SKIP_HEADER, "1");
      return NextResponse.next({ request: { headers: requestHeaders } });
    }

    requestHeaders.set(SCAN_ALLOW_HEADER, "1");
    const scanResponse = NextResponse.next({
      request: { headers: requestHeaders },
    });
    if (eligibility.nextCookieValue) {
      scanResponse.cookies.set(SCAN_COOKIE_NAME, eligibility.nextCookieValue, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: SCAN_COOLDOWN_SECONDS,
        secure: protocol === "https:",
      });
    }
    return scanResponse;
  }

  let supabaseResponse = NextResponse.next({ request });

  const config = getSupabaseEnvConfig();
  if (!config) {
    if (isProtectedPath(pathname) || pathname === "/") {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  try {
    const supabase = createServerClient(config.url, config.anonKey, {
      cookieOptions: {
        name: config.storageKey,
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    });

    // Verify JWT claims locally via cached JWKS (<1ms) instead of a blocking network call.
    const { data, error } = await supabase.auth.getClaims();
    const isAuthenticated = !error && Boolean(data?.claims?.sub);
    const isAdmin = isAuthenticated
      ? await verifyPlatformAdminSession(
          supabase,
          data?.claims,
          readMiddlewareAllowlist()
        )
      : false;

    if ((!isAuthenticated || !isAdmin) && (isProtectedPath(pathname) || pathname === "/")) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      if (isAuthenticated && !isAdmin) {
        loginUrl.searchParams.set("error", "unauthorized");
      }
      return NextResponse.redirect(loginUrl);
    }

    if (isAuthenticated && isAdmin && (pathname === "/login" || pathname === "/")) {
      const dashboardUrl = request.nextUrl.clone();
      dashboardUrl.pathname = "/dashboard";
      return NextResponse.redirect(dashboardUrl);
    }

    return supabaseResponse;
  } catch (err) {
    console.error("[supabase/proxy] Session check failed; failing closed:", err);
    if (isProtectedPath(pathname) || pathname === "/") {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }
}
