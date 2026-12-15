export interface AdminIdentityClaims {
  sub?: unknown;
  email?: unknown;
  app_metadata?: unknown;
}

export interface AdminAllowlistConfig {
  adminUserIds?: string;
  adminEmails?: string;
}

export interface AdminRpcClient {
  rpc: (
    fn: string
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

function parseCsvList(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(/[\s,;]+/)
      .map((entry) => entry.trim().replace(/^["']|["']$/g, "").toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Evaluate synchronously whether JWT claims / metadata match the configured
 * platform admin allowlist (`ADMIN_USER_IDS`, `ADMIN_EMAILS`) or JWT
 * `app_metadata.role === 'admin'`.
 */
export function isAdminIdentityFromClaims(
  claims: AdminIdentityClaims | null | undefined,
  allowlist?: AdminAllowlistConfig
): boolean {
  if (!claims || typeof claims !== "object") {
    return false;
  }

  const appMeta =
    claims.app_metadata && typeof claims.app_metadata === "object"
      ? (claims.app_metadata as Record<string, unknown>)
      : null;

  if (
    typeof appMeta?.role === "string" &&
    appMeta.role.trim().toLowerCase() === "admin"
  ) {
    return true;
  }

  const userId =
    typeof claims.sub === "string" ? claims.sub.trim().toLowerCase() : "";
  const allowedIds = parseCsvList(allowlist?.adminUserIds);
  if (userId && allowedIds.has(userId)) {
    return true;
  }

  const email =
    typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  const allowedEmails = parseCsvList(allowlist?.adminEmails);
  if (email && allowedEmails.has(email)) {
    return true;
  }

  return false;
}

/**
 * Verify platform admin access via JWT/env allowlist first, then fall back to
 * `public.is_platform_admin()` Postgres RPC (`admin_users` membership).
 * Fails CLOSED on any error.
 */
export async function verifyPlatformAdminSession(
  supabase: AdminRpcClient,
  claims: AdminIdentityClaims | null | undefined,
  allowlist?: AdminAllowlistConfig
): Promise<boolean> {
  if (isAdminIdentityFromClaims(claims, allowlist)) {
    return true;
  }

  try {
    const { data, error } = await supabase.rpc("is_platform_admin");
    return !error && data === true;
  } catch {
    return false;
  }
}
