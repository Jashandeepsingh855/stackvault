/**
 * Active-Passive Read Failover Helpers (`smartqr-failover` Cloudflare Worker + D1)
 *
 * Read/Write Contract:
 * - Normal operations and ALL writes (create/update/archive/restore/logo upload)
 *   connect directly to Supabase (`lib/supabase/client.ts`, `lib/supabase/server.ts`).
 * - When `FAILOVER_WORKER_URL` / `NEXT_PUBLIC_FAILOVER_WORKER_URL` is configured,
 *   public QR and profile reads can route through or fail over to the Cloudflare
 *   Worker (`/api/qr/:code`, `/api/profile/:id`), which queries Supabase primary
 *   (3.5s timeout + D1 mirror) and seamlessly serves Cloudflare D1 read-only fallback
 *   data (`X-Data-Source: d1-fallback`) during Supabase outages or 7-day pauses.
 */

export type FailoverDataSource = "supabase" | "d1-fallback" | "unavailable";

export interface FailoverQrRecord {
  id: string;
  code: string;
  slug: string;
  business_name: string;
  destination_url: string;
  logo_url: string | null;
  qr_color: string;
  qr_label: string | null;
  scan_count: number;
  is_active: boolean;
  start_date: string | null;
  end_date: string | null;
  deleted_at: string | null;
}

export interface FailoverProfileRecord {
  id: string;
  business_name: string;
  owner_name: string | null;
  status: string;
  updated_at?: string;
  user_id?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
}

export type FailoverQrReadResult =
  | {
      ok: true;
      status: 200;
      source: "supabase" | "d1-fallback";
      card: FailoverQrRecord;
      aliasTargetSlug?: string;
    }
  | {
      ok: false;
      status: number;
      source: FailoverDataSource;
      notFound: boolean;
      error: string;
    };

export type FailoverProfileReadResult =
  | {
      ok: true;
      status: 200;
      source: "supabase" | "d1-fallback";
      profile: FailoverProfileRecord;
    }
  | {
      ok: false;
      status: number;
      source: FailoverDataSource;
      notFound: boolean;
      error: string;
    };

const DEFAULT_WORKER_TIMEOUT_MS = 4500;

function cleanUrlString(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
}

/**
 * Resolve configured failover Worker base URL (`FAILOVER_WORKER_URL` on server
 * or `NEXT_PUBLIC_FAILOVER_WORKER_URL` in browser/client components).
 */
export function getFailoverWorkerBaseUrl(
  overrideUrl?: string | null
): string | null {
  const candidates = [
    overrideUrl,
    typeof process !== "undefined" ? process.env?.FAILOVER_WORKER_URL : undefined,
    typeof process !== "undefined"
      ? process.env?.NEXT_PUBLIC_FAILOVER_WORKER_URL
      : undefined,
  ];

  for (const candidate of candidates) {
    const cleaned = cleanUrlString(candidate);
    if (!cleaned) continue;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin + parsed.pathname.replace(/\/+$/, "");
      }
    } catch {
      // Ignore malformed env values
    }
  }

  return null;
}

function normalizeHeaderSource(
  headerVal: string | null,
  bodySource?: unknown
): FailoverDataSource {
  const raw = (headerVal ?? (typeof bodySource === "string" ? bodySource : ""))
    .trim()
    .toLowerCase();
  if (raw === "supabase") return "supabase";
  if (raw === "d1-fallback") return "d1-fallback";
  return "unavailable";
}

function normalizeQrCodeParam(code: string): string {
  try {
    return decodeURIComponent(code).trim().toLowerCase();
  } catch {
    return code.trim().toLowerCase();
  }
}

/**
 * Read a public QR standee record through the Cloudflare Worker + D1 failover endpoint.
 * Never throws; returns a typed result indicating whether Supabase or D1 served the read.
 */
export async function readQrThroughFailoverWorker(
  code: string,
  options?: {
    workerUrl?: string | null;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<FailoverQrReadResult> {
  const baseUrl = getFailoverWorkerBaseUrl(options?.workerUrl);
  if (!baseUrl) {
    return {
      ok: false,
      status: 0,
      source: "unavailable",
      notFound: false,
      error: "FAILOVER_WORKER_URL is not configured.",
    };
  }

  const cleanCode = normalizeQrCodeParam(code);
  if (!cleanCode) {
    return {
      ok: false,
      status: 400,
      source: "unavailable",
      notFound: false,
      error: "Empty QR code.",
    };
  }

  const fetcher = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher(
      `${baseUrl}/api/qr/${encodeURIComponent(cleanCode)}`,
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      }
    );

    const payload = (await res.json().catch(() => null)) as {
      ok?: boolean;
      source?: string;
      aliasTargetSlug?: string;
      data?: FailoverQrRecord;
      error?: string;
    } | null;

    const source = normalizeHeaderSource(
      res.headers.get("X-Data-Source"),
      payload?.source
    );

    if (res.ok && payload?.ok && payload.data) {
      return {
        ok: true,
        status: 200,
        source: source === "d1-fallback" ? "d1-fallback" : "supabase",
        card: payload.data,
        ...(typeof payload.aliasTargetSlug === "string" &&
        payload.aliasTargetSlug
          ? { aliasTargetSlug: payload.aliasTargetSlug }
          : {}),
      };
    }

    return {
      ok: false,
      status: res.status,
      source,
      notFound: res.status === 404,
      error:
        payload?.error ||
        `Failover Worker returned HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      source: "unavailable",
      notFound: false,
      error:
        err instanceof Error ? err.message : "Failover Worker request failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Read a client/profile record through the Cloudflare Worker + D1 failover endpoint.
 * Note: All profile mutations must continue going directly to Supabase.
 */
export async function readProfileThroughFailoverWorker(
  profileId: string,
  options?: {
    workerUrl?: string | null;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<FailoverProfileReadResult> {
  const baseUrl = getFailoverWorkerBaseUrl(options?.workerUrl);
  if (!baseUrl) {
    return {
      ok: false,
      status: 0,
      source: "unavailable",
      notFound: false,
      error: "FAILOVER_WORKER_URL is not configured.",
    };
  }

  const cleanId = profileId.trim();
  if (!cleanId) {
    return {
      ok: false,
      status: 400,
      source: "unavailable",
      notFound: false,
      error: "Empty profile ID.",
    };
  }

  const fetcher = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher(
      `${baseUrl}/api/profile/${encodeURIComponent(cleanId)}`,
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      }
    );

    const payload = (await res.json().catch(() => null)) as {
      ok?: boolean;
      source?: string;
      data?: FailoverProfileRecord;
      error?: string;
    } | null;

    const source = normalizeHeaderSource(
      res.headers.get("X-Data-Source"),
      payload?.source
    );

    if (res.ok && payload?.ok && payload.data) {
      return {
        ok: true,
        status: 200,
        source: source === "d1-fallback" ? "d1-fallback" : "supabase",
        profile: payload.data,
      };
    }

    return {
      ok: false,
      status: res.status,
      source,
      notFound: res.status === 404,
      error:
        payload?.error ||
        `Failover Worker returned HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      source: "unavailable",
      notFound: false,
      error:
        err instanceof Error ? err.message : "Failover Worker request failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check failover Worker `/health` readiness cleanly without throwing.
 */
export async function checkFailoverWorkerHealth(options?: {
  workerUrl?: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  ok: boolean;
  mode?: string;
  error?: string;
}> {
  const baseUrl = getFailoverWorkerBaseUrl(options?.workerUrl);
  if (!baseUrl) {
    return { ok: false, error: "FAILOVER_WORKER_URL is not configured." };
  }

  const fetcher = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher(`${baseUrl}/health`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    const body = (await res.json().catch(() => null)) as {
      ok?: boolean;
      mode?: string;
    } | null;

    if (res.ok && body?.ok) {
      return { ok: true, mode: body.mode };
    }
    return { ok: false, error: `Health check failed (HTTP ${res.status}).` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Health check error.",
    };
  } finally {
    clearTimeout(timer);
  }
}
