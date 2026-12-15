const ALLOWED_PROXY_PREFIXES = [
  "/auth/v1/",
  "/rest/v1/",
  "/storage/v1/",
] as const;

const BLOCKED_PROXY_PREFIXES = [
  "/auth/v1/signup",
  "/auth/v1/admin",
] as const;

export interface ProxyPathValidation {
  allowed: boolean;
  normalizedSubPath: string;
  reason?: string;
}

/**
 * Enforce an explicit path allowlist on `/supabase/*` reverse-proxy requests:
 * - Blocks `/auth/v1/signup`, `/auth/v1/admin`, and path traversal (`..`).
 * - Allows only `/auth/v1/*`, `/rest/v1/*`, and `/storage/v1/*`.
 */
export function validateSupabaseProxyPath(pathname: string): ProxyPathValidation {
  let decodedPath = pathname;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return {
      allowed: false,
      normalizedSubPath: "/",
      reason: "Malformed proxy path.",
    };
  }

  const stripped = decodedPath.replace(/^(?:\/supabase)+(?=\/|$)/, "") || "/";
  const collapsed = stripped.replace(/\/{2,}/g, "/");
  const normalized = collapsed.startsWith("/") ? collapsed : `/${collapsed}`;
  const lower = normalized.toLowerCase();

  if (lower.includes("..")) {
    return {
      allowed: false,
      normalizedSubPath: normalized,
      reason: "Path traversal is not permitted.",
    };
  }

  if (
    BLOCKED_PROXY_PREFIXES.some(
      (blocked) =>
        lower === blocked ||
        lower.startsWith(`${blocked}/`) ||
        lower.startsWith(`${blocked}?`)
    )
  ) {
    return {
      allowed: false,
      normalizedSubPath: normalized,
      reason: "Access to this Supabase auth endpoint is disabled.",
    };
  }

  const isAllowedPrefix = ALLOWED_PROXY_PREFIXES.some((prefix) =>
    lower.startsWith(prefix)
  );
  if (!isAllowedPrefix) {
    return {
      allowed: false,
      normalizedSubPath: normalized,
      reason: "Endpoint is outside the allowed Supabase proxy prefixes.",
    };
  }

  return {
    allowed: true,
    normalizedSubPath: normalized,
  };
}
