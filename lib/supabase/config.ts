export const DEFAULT_SUPABASE_UPSTREAM_URL =
  "https://azofzwtwsnrhutjitjdt.supabase.co";

let hasWarnedMissingUpstream = false;

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
  storageKey: string;
}

function cleanEnvValue(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/^["']|["']$/g, "");
}

function parseHttpUrl(raw: string): URL | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isRelativeProxyPath(raw: string): boolean {
  return raw === "/supabase" || raw.startsWith("/supabase/");
}

function isProxyPathname(parsed: URL): boolean {
  return (
    parsed.pathname === "/supabase" || parsed.pathname.startsWith("/supabase/")
  );
}

/**
 * Detect non-production or staging deployments even when Next.js / OpenNext builds
 * set `NODE_ENV === "production"`. Prevents staging or preview builds from silently
 * routing traffic to the hardcoded production Supabase upstream.
 */
export function isNonProductionOrStagingEnv(): boolean {
  const explicitAppEnv = cleanEnvValue(
    process.env.APP_ENV || process.env.NEXT_PUBLIC_APP_ENV
  ).toLowerCase();
  if (explicitAppEnv) {
    return explicitAppEnv !== "production";
  }

  if (cleanEnvValue(process.env.NODE_ENV) !== "production") {
    return true;
  }

  const cfBranch = cleanEnvValue(process.env.CF_PAGES_BRANCH).toLowerCase();
  if (cfBranch && cfBranch !== "main" && cfBranch !== "master") {
    return true;
  }

  const vercelEnv = cleanEnvValue(process.env.VERCEL_ENV).toLowerCase();
  if (vercelEnv && vercelEnv !== "production") {
    return true;
  }

  const siteUrl = parseHttpUrl(cleanEnvValue(process.env.NEXT_PUBLIC_SITE_URL));
  if (siteUrl) {
    const host = siteUrl.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.includes("staging") ||
      host.includes("preview") ||
      host.endsWith(".workers.dev")
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Derive a deterministic Supabase auth cookie name (`sb-<project-ref>-auth-token`)
 * from the upstream project URL so browser (`${origin}/supabase`) and server
 * (`*.supabase.co`) always read/write the exact same cookie key.
 */
export function getSupabaseStorageKey(upstreamUrl: string): string {
  const parsed = parseHttpUrl(upstreamUrl);
  const projectRef = parsed?.hostname.split(".")[0]?.trim();
  return projectRef ? `sb-${projectRef}-auth-token` : "sb-supabase-auth-token";
}

/**
 * Resolve the direct Supabase upstream origin for server requests & the /supabase/* proxy.
 * Ignores relative `/supabase` or self-referential proxy URLs so the proxy never loops.
 * In non-production / staging environments, returns null instead of falling back to production.
 */
export function getSupabaseUpstreamUrl(): string | null {
  const explicitUpstream = parseHttpUrl(
    cleanEnvValue(process.env.SUPABASE_UPSTREAM_URL)
  );
  if (explicitUpstream && !isProxyPathname(explicitUpstream)) {
    return explicitUpstream.origin;
  }

  const publicUrl = parseHttpUrl(
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL)
  );
  if (publicUrl && !isProxyPathname(publicUrl)) {
    return publicUrl.origin;
  }

  if (isNonProductionOrStagingEnv()) {
    if (!hasWarnedMissingUpstream) {
      hasWarnedMissingUpstream = true;
      console.error(
        "[supabase/config] Refusing implicit production Supabase fallback in non-production/staging environment. Set SUPABASE_UPSTREAM_URL or NEXT_PUBLIC_SUPABASE_URL explicitly."
      );
    }
    return null;
  }

  if (!hasWarnedMissingUpstream) {
    hasWarnedMissingUpstream = true;
    console.warn(
      "[supabase/config] SUPABASE_UPSTREAM_URL is not set; using legacy production fallback. Set SUPABASE_UPSTREAM_URL explicitly in environment variables."
    );
  }
  return DEFAULT_SUPABASE_UPSTREAM_URL;
}

/**
 * Safely parse server-side Supabase config (always resolves to direct upstream URL).
 * Supports `NEXT_PUBLIC_SUPABASE_URL=/supabase`, `https://<host>/supabase`, or `https://<ref>.supabase.co`.
 * Returns null if env vars are missing/invalid or upstream cannot be safely resolved.
 */
export function getSupabaseEnvConfig(): SupabaseEnvConfig | null {
  const rawUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  if (!rawUrl || !anonKey) {
    return null;
  }

  let upstreamUrl: string | null;
  if (isRelativeProxyPath(rawUrl)) {
    upstreamUrl = getSupabaseUpstreamUrl();
  } else {
    const parsedPublicUrl = parseHttpUrl(rawUrl);
    if (!parsedPublicUrl) {
      return null;
    }
    upstreamUrl = isProxyPathname(parsedPublicUrl)
      ? getSupabaseUpstreamUrl()
      : parsedPublicUrl.origin;
  }

  if (!upstreamUrl) {
    return null;
  }

  return {
    url: upstreamUrl,
    anonKey,
    storageKey: getSupabaseStorageKey(upstreamUrl),
  };
}

/**
 * Resolve browser-facing Supabase URL using `${origin}/supabase` when proxy mode is active
 * (default whenever Supabase is configured, unless NEXT_PUBLIC_SUPABASE_USE_PROXY="false").
 */
export function getSupabaseBrowserConfig(): SupabaseEnvConfig | null {
  const base = getSupabaseEnvConfig();
  if (!base) {
    return null;
  }

  const rawPublicUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const forcedProxyByUrl = isRelativeProxyPath(rawPublicUrl) || Boolean(
    parseHttpUrl(rawPublicUrl) && isProxyPathname(parseHttpUrl(rawPublicUrl)!)
  );

  const proxyDisabled =
    !forcedProxyByUrl &&
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_USE_PROXY).toLowerCase() ===
      "false";

  if (proxyDisabled) {
    return base;
  }

  const rawSiteUrl = parseHttpUrl(
    cleanEnvValue(process.env.NEXT_PUBLIC_SITE_URL)
  );

  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin.replace(/\/+$/, "")
      : rawSiteUrl
      ? rawSiteUrl.origin
      : null;

  return {
    url: origin ? `${origin}/supabase` : base.url,
    anonKey: base.anonKey,
    storageKey: base.storageKey,
  };
}

/** Build the upstream target URL for an incoming `/supabase/*` request without duplicate `/supabase` segments. */
export function buildSupabaseProxyTargetUrl(
  requestUrl: string,
  upstreamOrigin: string | null = getSupabaseUpstreamUrl()
): URL {
  const cleanUpstream = upstreamOrigin ? parseHttpUrl(upstreamOrigin)?.origin : null;
  if (!cleanUpstream) {
    throw new Error(
      "[supabase/config] Missing or invalid Supabase upstream origin. Set SUPABASE_UPSTREAM_URL or NEXT_PUBLIC_SUPABASE_URL."
    );
  }
  const incoming = new URL(requestUrl);
  const subPath =
    incoming.pathname.replace(/^(?:\/supabase)+(?=\/|$)/, "") || "/";
  const normalizedPath = subPath.startsWith("/") ? subPath : `/${subPath}`;
  return new URL(`${cleanUpstream}${normalizedPath}${incoming.search}`);
}
