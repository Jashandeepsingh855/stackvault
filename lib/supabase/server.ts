import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifyPlatformAdminSession, type AdminAllowlistConfig } from "./admin";
import { getSupabaseEnvConfig } from "./config";

function cleanServerEnvValue(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^["']|["']$/g, "").trim();
}

/**
 * Safely read server secrets across Node `process.env`, OpenNext's global
 * `__cloudflare-context__` symbol, and `getCloudflareContext({ async: true })`.
 */
export async function readServerEnvVar(name: string): Promise<string> {
  const fromProcess = cleanServerEnvValue(process.env?.[name]);
  if (fromProcess) return fromProcess;

  try {
    const symbol = Symbol.for("__cloudflare-context__");
    const globalObj = globalThis as unknown as Record<
      symbol,
      { env?: Record<string, unknown> } | undefined
    >;
    const fromSymbol = cleanServerEnvValue(globalObj[symbol]?.env?.[name]);
    if (fromSymbol) return fromSymbol;
  } catch {
    // Ignore global symbol lookup issues
  }

  try {
    const ctx = await getCloudflareContext({ async: true });
    const cfEnv = ctx?.env as unknown as Record<string, unknown> | undefined;
    const fromCf = cleanServerEnvValue(cfEnv?.[name]);
    if (fromCf) return fromCf;
  } catch {
    // Expected in local Next dev or tests without initOpenNextCloudflareForDev
  }

  return "";
}

async function readAdminAllowlist(): Promise<AdminAllowlistConfig> {
  const [adminUserIds, adminEmails] = await Promise.all([
    readServerEnvVar("ADMIN_USER_IDS"),
    readServerEnvVar("ADMIN_EMAILS"),
  ]);
  return { adminUserIds, adminEmails };
}

export function isSupabaseServerConfigured(): boolean {
  return Boolean(getSupabaseEnvConfig());
}

export async function createClient() {
  const config = getSupabaseEnvConfig();

  if (!config) {
    throw new Error(
      "Missing or invalid NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables."
    );
  }

  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookieOptions: {
      name: config.storageKey,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server Components cannot mutate cookies directly; proxy.ts handles refresh.
        }
      },
    },
  });
}

export interface AuthenticatedServerContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  userEmail: string;
}

/**
 * Safely resolve and verify an authenticated platform admin session for Server Components.
 * Never throws; returns null for missing config, expired sessions, or non-admin users.
 */
export async function getAuthenticatedServerContext(): Promise<AuthenticatedServerContext | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }

  try {
    const [supabase, allowlist] = await Promise.all([
      createClient(),
      readAdminAllowlist(),
    ]);
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) {
      return null;
    }

    const isAdmin = await verifyPlatformAdminSession(
      supabase,
      data.claims,
      allowlist
    );
    if (!isAdmin) {
      console.warn(
        `[supabase/server] Denied non-admin access for user ${data.claims.sub}`
      );
      return null;
    }

    return {
      supabase,
      userId: data.claims.sub,
      userEmail:
        typeof data.claims.email === "string"
          ? data.claims.email
          : "admin@qrnova.online",
    };
  } catch (err) {
    console.error("[supabase/server] Failed to resolve auth claims:", err);
    return null;
  }
}

export type AdminApiAuthResult =
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      userId: string;
      userEmail: string;
    }
  | {
      ok: false;
      status: 401 | 403 | 503;
      error: string;
    };

/**
 * Strict fail-closed authentication + platform admin authorization guard for API routes.
 * Never fails open when Supabase env vars are missing.
 */
export async function requireAdminApiContext(): Promise<AdminApiAuthResult> {
  if (!isSupabaseServerConfigured()) {
    return {
      ok: false,
      status: 503,
      error: "Authentication service is not configured.",
    };
  }

  try {
    const [supabase, allowlist] = await Promise.all([
      createClient(),
      readAdminAllowlist(),
    ]);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user?.id) {
      return {
        ok: false,
        status: 401,
        error: "Your session expired. Refresh or sign in to continue.",
      };
    }

    const isAdmin = await verifyPlatformAdminSession(
      supabase,
      {
        sub: user.id,
        email: user.email,
        app_metadata: user.app_metadata,
      },
      allowlist
    );

    if (!isAdmin) {
      return {
        ok: false,
        status: 403,
        error: "Forbidden: platform admin access is required.",
      };
    }

    return {
      ok: true,
      supabase,
      userId: user.id,
      userEmail: user.email ?? "admin@qrnova.online",
    };
  } catch (err) {
    console.error("[supabase/server] Admin API auth failed:", err);
    return {
      ok: false,
      status: 401,
      error: "Authentication verification failed. Please sign in again.",
    };
  }
}
