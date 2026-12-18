export interface D1ResultMeta {
  changes?: number;
  duration?: number;
}

export interface D1QueryResult<T = Record<string, unknown>> {
  results?: T[];
  success: boolean;
  meta?: D1ResultMeta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1QueryResult<T>>;
  run(): Promise<D1QueryResult>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1QueryResult<T>[]>;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface WorkerScheduledEvent {
  cron: string;
  scheduledTime: number;
  noRetry(): void;
}

export interface FailoverEnv {
  DB: D1Database;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_QR_TABLE?: string;
  SUPABASE_PROFILE_TABLE?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  GOOGLE_DRIVE_FOLDER_ID?: string;
  BACKUP_TRIGGER_SECRET?: string;
}

export interface NormalizedQrRecord {
  id: string;
  code: string;
  slug: string;
  user_id: string | null;
  client_id: string | null;
  business_name: string;
  client_phone: string | null;
  destination_url: string;
  logo_url: string | null;
  qr_color: string;
  qr_label: string | null;
  scan_count: number;
  is_active: boolean;
  start_date: string | null;
  end_date: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NormalizedProfileRecord {
  id: string;
  user_id: string | null;
  business_name: string;
  owner_name: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

interface SlugAliasRow {
  old_slug: string;
  target_type: string;
  target_id: string;
  target_slug?: string;
  created_at?: string;
}

interface BackupSyncReport {
  ok: boolean;
  timestamp: string;
  backupSource: "supabase" | "d1-fallback";
  supabaseError?: string;
  syncedQrCount: number;
  syncedProfileCount: number;
  syncedAliasCount: number;
  driveFileId?: string;
  driveFileName?: string;
  error?: string;
}

const SUPABASE_TIMEOUT_MS = 3500;
const DRIVE_TIMEOUT_MS = 15_000;
const CRON_KEEP_ALIVE = "0 */6 * * *";
const CRON_DAILY_BACKUP = "0 21 * * *";

function cleanEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
}

function normalizeCode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function getSupabaseCredentials(env: FailoverEnv): {
  url: string;
  serviceRoleKey: string;
  qrTable: string;
  profileTable: string;
} | null {
  const url = cleanEnv(env.SUPABASE_URL);
  const serviceRoleKey = cleanEnv(env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceRoleKey) return null;
  const qrTable = cleanEnv(env.SUPABASE_QR_TABLE) || "cards";
  const profileTable = cleanEnv(env.SUPABASE_PROFILE_TABLE) || "clients";
  return { url, serviceRoleKey, qrTable, profileTable };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function mapSupabaseQrRow(row: Record<string, unknown>): NormalizedQrRecord | null {
  const rawCode =
    typeof row.code === "string"
      ? row.code
      : typeof row.slug === "string"
      ? row.slug
      : "";
  const code = rawCode.trim().toLowerCase();
  if (!code) return null;

  const nowIso = new Date().toISOString();
  const rawIsActive = row.is_active;
  const isActive =
    typeof rawIsActive === "boolean"
      ? rawIsActive
      : typeof rawIsActive === "number"
      ? rawIsActive !== 0
      : true;

  return {
    id: String(row.id ?? code),
    code,
    slug: code,
    user_id: typeof row.user_id === "string" ? row.user_id : null,
    client_id: typeof row.client_id === "string" ? row.client_id : null,
    business_name: String(row.business_name ?? ""),
    client_phone: typeof row.client_phone === "string" ? row.client_phone : null,
    destination_url: String(row.destination_url ?? ""),
    logo_url: typeof row.logo_url === "string" ? row.logo_url : null,
    qr_color: typeof row.qr_color === "string" ? row.qr_color : "#151617",
    qr_label: typeof row.qr_label === "string" ? row.qr_label : null,
    scan_count: Number(row.scan_count ?? 0) || 0,
    is_active: isActive,
    start_date: typeof row.start_date === "string" ? row.start_date : null,
    end_date: typeof row.end_date === "string" ? row.end_date : null,
    deleted_at: typeof row.deleted_at === "string" ? row.deleted_at : null,
    created_at: typeof row.created_at === "string" ? row.created_at : nowIso,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : nowIso,
  };
}

function mapD1QrRow(row: Record<string, unknown>): NormalizedQrRecord | null {
  if (typeof row.payload_json === "string" && row.payload_json) {
    try {
      const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
      const mapped = mapSupabaseQrRow(parsed);
      if (mapped) return mapped;
    } catch {
      // Fallback to flat columns below
    }
  }
  return mapSupabaseQrRow(row);
}

function mapD1ProfileRow(row: Record<string, unknown>): NormalizedProfileRecord | null {
  if (typeof row.payload_json === "string" && row.payload_json) {
    try {
      const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
      const mapped = mapSupabaseProfileRow(parsed);
      if (mapped) return mapped;
    } catch {
      // Fallback to flat columns below
    }
  }
  return mapSupabaseProfileRow(row);
}

function mapSupabaseProfileRow(
  row: Record<string, unknown>
): NormalizedProfileRecord | null {
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (!id) return null;
  const nowIso = new Date().toISOString();
  return {
    id,
    user_id: typeof row.user_id === "string" ? row.user_id : null,
    business_name: String(row.business_name ?? row.full_name ?? ""),
    owner_name: typeof row.owner_name === "string" ? row.owner_name : null,
    phone: typeof row.phone === "string" ? row.phone : null,
    email: typeof row.email === "string" ? row.email : null,
    notes: typeof row.notes === "string" ? row.notes : null,
    status: typeof row.status === "string" ? row.status : "active",
    created_at: typeof row.created_at === "string" ? row.created_at : nowIso,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : nowIso,
  };
}

function buildSupabaseRestHeaders(serviceRoleKey: string): Record<string, string> {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    Accept: "application/json",
  };
}

async function querySupabaseTable(
  url: string,
  serviceRoleKey: string,
  pathAndQuery: string,
  timeoutMs = SUPABASE_TIMEOUT_MS
): Promise<{ status: number; rows: Record<string, unknown>[] }> {
  const res = await fetchWithTimeout(
    `${url}/rest/v1/${pathAndQuery}`,
    {
      method: "GET",
      headers: buildSupabaseRestHeaders(serviceRoleKey),
    },
    timeoutMs
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const err = new Error(
      `Supabase REST error ${res.status}: ${text.slice(0, 200)}`
    ) as Error & { status?: number; body?: string };
    err.status = res.status;
    err.body = text;
    throw err;
  }

  const parsed = (await res.json()) as unknown;
  return {
    status: res.status,
    rows: Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : [],
  };
}

function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const typed = err as { status?: number; body?: string; message?: string };
  return (
    typed.status === 404 ||
    Boolean(typed.body?.includes("PGRST205")) ||
    Boolean(typed.message?.includes("PGRST205"))
  );
}

function prepareUpsertQrStatement(
  db: D1Database,
  rec: NormalizedQrRecord
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO qr_codes (
        id, code, user_id, client_id, business_name, client_phone,
        destination_url, logo_url, qr_color, qr_label, scan_count,
        is_active, start_date, end_date, deleted_at, payload_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        id = excluded.id,
        user_id = excluded.user_id,
        client_id = excluded.client_id,
        business_name = excluded.business_name,
        client_phone = excluded.client_phone,
        destination_url = excluded.destination_url,
        logo_url = excluded.logo_url,
        qr_color = excluded.qr_color,
        qr_label = excluded.qr_label,
        scan_count = excluded.scan_count,
        is_active = excluded.is_active,
        start_date = excluded.start_date,
        end_date = excluded.end_date,
        deleted_at = excluded.deleted_at,
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at`
    )
    .bind(
      rec.id,
      rec.code,
      rec.user_id,
      rec.client_id,
      rec.business_name,
      rec.client_phone,
      rec.destination_url,
      rec.logo_url,
      rec.qr_color,
      rec.qr_label,
      rec.scan_count,
      rec.is_active ? 1 : 0,
      rec.start_date,
      rec.end_date,
      rec.deleted_at,
      JSON.stringify(rec),
      rec.created_at,
      rec.updated_at
    );
}

function prepareUpsertProfileStatement(
  db: D1Database,
  rec: NormalizedProfileRecord
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO profiles (
        id, user_id, business_name, owner_name, phone, email, notes,
        status, payload_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        business_name = excluded.business_name,
        owner_name = excluded.owner_name,
        phone = excluded.phone,
        email = excluded.email,
        notes = excluded.notes,
        status = excluded.status,
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at`
    )
    .bind(
      rec.id,
      rec.user_id,
      rec.business_name,
      rec.owner_name,
      rec.phone,
      rec.email,
      rec.notes,
      rec.status,
      JSON.stringify(rec),
      rec.created_at,
      rec.updated_at
    );
}

function prepareUpsertAliasStatement(
  db: D1Database,
  alias: SlugAliasRow
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO slug_aliases (old_slug, target_type, target_id, target_slug, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(old_slug) DO UPDATE SET
         target_type = excluded.target_type,
         target_id = excluded.target_id,
         target_slug = excluded.target_slug`
    )
    .bind(
      alias.old_slug.toLowerCase(),
      alias.target_type || "card",
      alias.target_id,
      alias.target_slug ?? "",
      alias.created_at ?? new Date().toISOString()
    );
}

async function fetchSupabaseSingleQrByCode(
  env: FailoverEnv,
  code: string
): Promise<{
  found: boolean;
  aliasTargetSlug?: string;
  record?: NormalizedQrRecord;
  aliasRow?: SlugAliasRow;
}> {
  const creds = getSupabaseCredentials(env);
  if (!creds) {
    throw new Error("Supabase credentials not configured.");
  }

  const encoded = encodeURIComponent(code);
  const primaryQuery =
    creds.qrTable === "qr_codes"
      ? `qr_codes?select=*&code=eq.${encoded}&limit=1`
      : `${creds.qrTable}?select=*&slug=eq.${encoded}&limit=1`;

  let rows: Record<string, unknown>[] = [];
  try {
    ({ rows } = await querySupabaseTable(
      creds.url,
      creds.serviceRoleKey,
      primaryQuery
    ));
  } catch (err) {
    if (creds.qrTable !== "qr_codes" && isMissingRelationError(err)) {
      ({ rows } = await querySupabaseTable(
        creds.url,
        creds.serviceRoleKey,
        `qr_codes?select=*&code=eq.${encoded}&limit=1`
      ));
    } else {
      throw err;
    }
  }

  if (rows.length > 0) {
    const mapped = mapSupabaseQrRow(rows[0]);
    if (!mapped) return { found: false };
    return { found: true, record: mapped };
  }

  // Resolve renamed QR slug aliases when cards row does not directly match
  try {
    const { rows: aliasRows } = await querySupabaseTable(
      creds.url,
      creds.serviceRoleKey,
      `slug_aliases?select=old_slug,target_type,target_id,created_at&old_slug=eq.${encoded}&target_type=eq.card&limit=1`
    );
    const alias = aliasRows[0];
    if (alias && typeof alias.target_id === "string") {
      const { rows: targetRows } = await querySupabaseTable(
        creds.url,
        creds.serviceRoleKey,
        `${creds.qrTable}?select=*&id=eq.${encodeURIComponent(alias.target_id)}&limit=1`
      );
      const targetRecord = targetRows[0]
        ? mapSupabaseQrRow(targetRows[0])
        : null;
      if (targetRecord && !targetRecord.deleted_at) {
        return {
          found: true,
          aliasTargetSlug: targetRecord.slug,
          record: targetRecord,
          aliasRow: {
            old_slug: code,
            target_type: "card",
            target_id: targetRecord.id,
            target_slug: targetRecord.slug,
            created_at:
              typeof alias.created_at === "string"
                ? alias.created_at
                : undefined,
          },
        };
      }
    }
  } catch (err) {
    if (!isMissingRelationError(err)) {
      throw err;
    }
  }

  return { found: false };
}

async function readD1FallbackQrByCode(
  db: D1Database | undefined,
  code: string
): Promise<{
  record: NormalizedQrRecord | null;
  aliasTargetSlug?: string;
}> {
  if (!db) return { record: null };

  const direct = await db
    .prepare(
      "SELECT * FROM qr_codes WHERE code = ? AND deleted_at IS NULL LIMIT 1"
    )
    .bind(code)
    .first<Record<string, unknown>>();

  if (direct) {
    return { record: mapD1QrRow(direct) };
  }

  const alias = await db
    .prepare(
      `SELECT a.target_slug AS target_slug, q.*
       FROM slug_aliases a
       JOIN qr_codes q ON q.id = a.target_id
       WHERE a.old_slug = ? AND q.deleted_at IS NULL
       LIMIT 1`
    )
    .bind(code)
    .first<Record<string, unknown>>();

  if (alias) {
    const targetSlug =
      typeof alias.target_slug === "string" ? alias.target_slug : undefined;
    return {
      record: mapD1QrRow(alias),
      aliasTargetSlug: targetSlug,
    };
  }

  return { record: null };
}

function toPublicQrResponseData(rec: NormalizedQrRecord) {
  return {
    id: rec.id,
    code: rec.code,
    slug: rec.slug,
    business_name: rec.business_name,
    destination_url: rec.destination_url,
    logo_url: rec.logo_url,
    qr_color: rec.qr_color,
    qr_label: rec.qr_label,
    scan_count: rec.scan_count,
    is_active: rec.is_active,
    start_date: rec.start_date,
    end_date: rec.end_date,
    deleted_at: rec.deleted_at,
  };
}

function toPublicProfileResponseData(rec: NormalizedProfileRecord) {
  return {
    id: rec.id,
    business_name: rec.business_name,
    owner_name: rec.owner_name,
    status: rec.status,
    updated_at: rec.updated_at,
  };
}

async function handleGetQrByCode(
  codeRaw: string,
  env: FailoverEnv
): Promise<Response> {
  const code = normalizeCode(codeRaw);
  if (!code || code.length > 128) {
    return jsonResponse({ ok: false, error: "Invalid QR code." }, 400);
  }

  try {
    const result = await fetchSupabaseSingleQrByCode(env, code);

    if (!result.found || !result.record) {
      return jsonResponse(
        { ok: false, source: "supabase", error: "QR code not found." },
        404,
        { "X-Data-Source": "supabase" }
      );
    }

    if (result.record.deleted_at) {
      // Propagate soft-delete to D1 mirror so archived codes never serve stale fallback
      if (env.DB) {
        try {
          await prepareUpsertQrStatement(env.DB, result.record).run();
        } catch {
          // Best-effort mirror write
        }
      }
      return jsonResponse(
        { ok: false, source: "supabase", error: "QR code not found." },
        404,
        { "X-Data-Source": "supabase" }
      );
    }

    // Mirror active record (and any resolved alias) into D1
    if (env.DB) {
      try {
        const statements: D1PreparedStatement[] = [
          prepareUpsertQrStatement(env.DB, result.record),
        ];
        if (result.aliasRow) {
          statements.push(prepareUpsertAliasStatement(env.DB, result.aliasRow));
        }
        await env.DB.batch(statements);
      } catch (d1Err) {
        console.warn("[smartqr-failover] D1 mirror upsert failed:", d1Err);
      }
    }

    return jsonResponse(
      {
        ok: true,
        source: "supabase",
        ...(result.aliasTargetSlug
          ? { aliasTargetSlug: result.aliasTargetSlug }
          : {}),
        data: toPublicQrResponseData(result.record),
      },
      200,
      { "X-Data-Source": "supabase" }
    );
  } catch (err) {
    console.warn(
      "[smartqr-failover] Supabase primary failed for QR lookup; failing over to D1:",
      err instanceof Error ? err.message : err
    );

    try {
      const fallback = await readD1FallbackQrByCode(env.DB, code);
      if (fallback.record) {
        return jsonResponse(
          {
            ok: true,
            source: "d1-fallback",
            ...(fallback.aliasTargetSlug
              ? { aliasTargetSlug: fallback.aliasTargetSlug }
              : {}),
            data: toPublicQrResponseData(fallback.record),
          },
          200,
          { "X-Data-Source": "d1-fallback" }
        );
      }
    } catch (d1Err) {
      console.error("[smartqr-failover] D1 fallback read error:", d1Err);
    }

    return jsonResponse(
      {
        ok: false,
        source: "d1-fallback",
        error: "Supabase unavailable and QR record not found in D1 fallback.",
      },
      503,
      { "X-Data-Source": "d1-fallback" }
    );
  }
}

async function handleGetProfileById(
  idRaw: string,
  env: FailoverEnv
): Promise<Response> {
  const id = decodeURIComponent(idRaw).trim();
  if (!id || id.length > 128) {
    return jsonResponse({ ok: false, error: "Invalid profile ID." }, 400);
  }

  try {
    const creds = getSupabaseCredentials(env);
    if (!creds) throw new Error("Supabase credentials not configured.");

    let rows: Record<string, unknown>[] = [];
    try {
      ({ rows } = await querySupabaseTable(
        creds.url,
        creds.serviceRoleKey,
        `${creds.profileTable}?select=*&id=eq.${encodeURIComponent(id)}&limit=1`
      ));
    } catch (err) {
      if (creds.profileTable !== "profiles" && isMissingRelationError(err)) {
        ({ rows } = await querySupabaseTable(
          creds.url,
          creds.serviceRoleKey,
          `profiles?select=*&id=eq.${encodeURIComponent(id)}&limit=1`
        ));
      } else {
        throw err;
      }
    }

    if (rows.length === 0) {
      return jsonResponse(
        { ok: false, source: "supabase", error: "Profile not found." },
        404,
        { "X-Data-Source": "supabase" }
      );
    }

    const mapped = mapSupabaseProfileRow(rows[0]);
    if (!mapped) {
      return jsonResponse(
        { ok: false, source: "supabase", error: "Profile record malformed." },
        404,
        { "X-Data-Source": "supabase" }
      );
    }

    if (env.DB) {
      try {
        await prepareUpsertProfileStatement(env.DB, mapped).run();
      } catch (d1Err) {
        console.warn("[smartqr-failover] D1 profile mirror failed:", d1Err);
      }
    }

    return jsonResponse(
      { ok: true, source: "supabase", data: toPublicProfileResponseData(mapped) },
      200,
      { "X-Data-Source": "supabase" }
    );
  } catch (err) {
    console.warn(
      "[smartqr-failover] Supabase profile query failed; trying D1 fallback:",
      err instanceof Error ? err.message : err
    );

    if (env.DB) {
      try {
        const d1Row = await env.DB.prepare(
          "SELECT * FROM profiles WHERE id = ? LIMIT 1"
        )
          .bind(id)
          .first<Record<string, unknown>>();
        if (d1Row) {
          const finalProfile = mapD1ProfileRow(d1Row);
          if (finalProfile) {
            return jsonResponse(
              {
                ok: true,
                source: "d1-fallback",
                data: toPublicProfileResponseData(finalProfile),
              },
              200,
              { "X-Data-Source": "d1-fallback" }
            );
          }
        }
      } catch (d1Err) {
        console.error("[smartqr-failover] D1 profile fallback failed:", d1Err);
      }
    }

    return jsonResponse(
      {
        ok: false,
        source: "d1-fallback",
        error: "Supabase unavailable and profile not found in D1 fallback.",
      },
      503,
      { "X-Data-Source": "d1-fallback" }
    );
  }
}

async function fetchAllSupabaseRows(
  url: string,
  serviceRoleKey: string,
  table: string,
  orderBy = "created_at.desc"
): Promise<Record<string, unknown>[]> {
  const allRows: Record<string, unknown>[] = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const query = `${table}?select=*&order=${orderBy}&limit=${pageSize}&offset=${offset}`;
    const { rows } = await querySupabaseTable(url, serviceRoleKey, query, 8000);
    allRows.push(...rows);
    if (rows.length < pageSize) break;
    offset += rows.length;
  }

  return allRows;
}

async function batchExecuteD1(
  db: D1Database,
  statements: D1PreparedStatement[]
): Promise<void> {
  const chunkSize = 50;
  for (let i = 0; i < statements.length; i += chunkSize) {
    const slice = statements.slice(i, i + chunkSize);
    if (slice.length > 0) {
      await db.batch(slice);
    }
  }
}

async function runSupabaseKeepAlive(env: FailoverEnv): Promise<void> {
  const creds = getSupabaseCredentials(env);
  if (!creds) {
    console.warn("[smartqr-failover] Keep-alive skipped: Supabase env missing.");
    return;
  }

  try {
    await querySupabaseTable(
      creds.url,
      creds.serviceRoleKey,
      `${creds.qrTable}?select=id&limit=1`,
      SUPABASE_TIMEOUT_MS
    );
    console.log("[smartqr-failover] Supabase keep-alive ping succeeded.");
  } catch (err) {
    if (creds.qrTable !== "qr_codes" && isMissingRelationError(err)) {
      await querySupabaseTable(
        creds.url,
        creds.serviceRoleKey,
        "qr_codes?select=id&limit=1",
        SUPABASE_TIMEOUT_MS
      );
      return;
    }
    console.warn(
      "[smartqr-failover] Supabase keep-alive ping failed:",
      err instanceof Error ? err.message : err
    );
  }
}

async function getGoogleDriveAccessToken(env: FailoverEnv): Promise<string> {
  const clientId = cleanEnv(env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnv(env.GOOGLE_CLIENT_SECRET);
  const refreshToken = cleanEnv(env.GOOGLE_REFRESH_TOKEN);

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Google Drive OAuth2 secrets (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN)."
    );
  }

  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetchWithTimeout(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    },
    DRIVE_TIMEOUT_MS
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Google OAuth token exchange failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("Google OAuth response missing access_token.");
  }

  return data.access_token;
}

async function uploadJsonBackupToGoogleDrive(
  env: FailoverEnv,
  fileName: string,
  jsonPayload: string
): Promise<{ id: string; name: string }> {
  const accessToken = await getGoogleDriveAccessToken(env);
  const folderId = cleanEnv(env.GOOGLE_DRIVE_FOLDER_ID);

  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType: "application/json",
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const boundary = `qrnova_${crypto.randomUUID().replace(/-/g, "")}`;
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonPayload}\r\n` +
    `--${boundary}--\r\n`;

  const uploadRes = await fetchWithTimeout(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
    DRIVE_TIMEOUT_MS
  );

  if (!uploadRes.ok) {
    const text = await uploadRes.text().catch(() => "");
    throw new Error(
      `Google Drive upload failed (${uploadRes.status}): ${text.slice(0, 250)}`
    );
  }

  const uploaded = (await uploadRes.json()) as { id?: string; name?: string };
  return {
    id: uploaded.id ?? "unknown",
    name: uploaded.name ?? fileName,
  };
}

async function runDailySyncAndBackup(env: FailoverEnv): Promise<BackupSyncReport> {
  const timestamp = new Date().toISOString();
  let backupSource: "supabase" | "d1-fallback" = "supabase";
  let supabaseError: string | undefined;

  let qrRecords: NormalizedQrRecord[] = [];
  let profileRecords: NormalizedProfileRecord[] = [];
  let aliasRecords: SlugAliasRow[] = [];

  const creds = getSupabaseCredentials(env);

  if (creds) {
    try {
      // 1. Fetch QR records (cards or qr_codes)
      let rawQrRows: Record<string, unknown>[] = [];
      try {
        rawQrRows = await fetchAllSupabaseRows(
          creds.url,
          creds.serviceRoleKey,
          creds.qrTable
        );
      } catch (err) {
        if (creds.qrTable !== "qr_codes" && isMissingRelationError(err)) {
          rawQrRows = await fetchAllSupabaseRows(
            creds.url,
            creds.serviceRoleKey,
            "qr_codes"
          );
        } else {
          throw err;
        }
      }
      qrRecords = rawQrRows
        .map(mapSupabaseQrRow)
        .filter((r): r is NormalizedQrRecord => Boolean(r));

      // 2. Fetch profiles / clients if present
      for (const tableCandidate of Array.from(
        new Set([creds.profileTable, "profiles"])
      )) {
        try {
          const rawProfileRows = await fetchAllSupabaseRows(
            creds.url,
            creds.serviceRoleKey,
            tableCandidate
          );
          if (rawProfileRows.length > 0) {
            profileRecords = rawProfileRows
              .map(mapSupabaseProfileRow)
              .filter((r): r is NormalizedProfileRecord => Boolean(r));
            break;
          }
        } catch (err) {
          if (!isMissingRelationError(err)) {
            console.warn(
              `[smartqr-failover] Profile table ${tableCandidate} read failed:`,
              err
            );
          }
        }
      }

      // 3. Fetch slug_aliases if present
      try {
        const rawAliasRows = await fetchAllSupabaseRows(
          creds.url,
          creds.serviceRoleKey,
          "slug_aliases"
        );
        const slugById = new Map(qrRecords.map((q) => [q.id, q.slug]));
        aliasRecords = rawAliasRows
          .filter(
            (r) =>
              typeof r.old_slug === "string" && typeof r.target_id === "string"
          )
          .map((r) => ({
            old_slug: String(r.old_slug).toLowerCase(),
            target_type: String(r.target_type ?? "card"),
            target_id: String(r.target_id),
            target_slug: slugById.get(String(r.target_id)) ?? "",
            created_at:
              typeof r.created_at === "string" ? r.created_at : timestamp,
          }));
      } catch (err) {
        if (!isMissingRelationError(err)) {
          console.warn("[smartqr-failover] slug_aliases read failed:", err);
        }
      }

      // 4. Mirror synced records into Cloudflare D1
      if (env.DB) {
        const statements: D1PreparedStatement[] = [
          ...qrRecords.map((r) => prepareUpsertQrStatement(env.DB, r)),
          ...profileRecords.map((p) => prepareUpsertProfileStatement(env.DB, p)),
          ...aliasRecords.map((a) => prepareUpsertAliasStatement(env.DB, a)),
        ];
        await batchExecuteD1(env.DB, statements);
      }
    } catch (err) {
      backupSource = "d1-fallback";
      supabaseError = err instanceof Error ? err.message : String(err);
      console.warn(
        "[smartqr-failover] Supabase sync failed; falling back to D1 rows for backup:",
        supabaseError
      );
    }
  } else {
    backupSource = "d1-fallback";
    supabaseError = "Supabase credentials not configured.";
  }

  // Fallback to D1 snapshot if Supabase was unreachable
  if (backupSource === "d1-fallback" && env.DB) {
    const [d1Qrs, d1Profiles, d1Aliases] = await Promise.all([
      env.DB.prepare("SELECT * FROM qr_codes").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM profiles").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM slug_aliases").all<Record<string, unknown>>(),
    ]);

    qrRecords = (d1Qrs.results ?? [])
      .map(mapD1QrRow)
      .filter((r): r is NormalizedQrRecord => Boolean(r));
    profileRecords = (d1Profiles.results ?? [])
      .map(mapD1ProfileRow)
      .filter((r): r is NormalizedProfileRecord => Boolean(r));
    aliasRecords = (d1Aliases.results ?? []).map((a) => ({
      old_slug: String(a.old_slug ?? ""),
      target_type: String(a.target_type ?? "card"),
      target_id: String(a.target_id ?? ""),
      target_slug: String(a.target_slug ?? ""),
      created_at: typeof a.created_at === "string" ? a.created_at : timestamp,
    }));
  }

  const stamp = timestamp.replace(/[:.]/g, "-");
  const fileName = `smartqr-backup-${stamp}.json`;
  const payload = JSON.stringify(
    {
      exportedAt: timestamp,
      backupSource,
      ...(supabaseError ? { supabaseError } : {}),
      counts: {
        qr_codes: qrRecords.length,
        profiles: profileRecords.length,
        slug_aliases: aliasRecords.length,
      },
      qr_codes: qrRecords,
      profiles: profileRecords,
      slug_aliases: aliasRecords,
    },
    null,
    2
  );

  try {
    const uploaded = await uploadJsonBackupToGoogleDrive(env, fileName, payload);
    return {
      ok: true,
      timestamp,
      backupSource,
      ...(supabaseError ? { supabaseError } : {}),
      syncedQrCount: qrRecords.length,
      syncedProfileCount: profileRecords.length,
      syncedAliasCount: aliasRecords.length,
      driveFileId: uploaded.id,
      driveFileName: uploaded.name,
    };
  } catch (err) {
    return {
      ok: false,
      timestamp,
      backupSource,
      ...(supabaseError ? { supabaseError } : {}),
      syncedQrCount: qrRecords.length,
      syncedProfileCount: profileRecords.length,
      syncedAliasCount: aliasRecords.length,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function isAuthorizedBackupTrigger(request: Request, env: FailoverEnv): boolean {
  const expected = cleanEnv(env.BACKUP_TRIGGER_SECRET);
  if (!expected) return true;
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token || token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i += 1) {
    diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

const workerHandler = {
  async fetch(
    request: Request,
    env: FailoverEnv,
    _ctx: WorkerExecutionContext
  ): Promise<Response> {
    void _ctx;
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (method === "GET" && pathname === "/health") {
      return jsonResponse({
        ok: true,
        mode: "supabase-primary-d1-failover",
        d1Configured: Boolean(env.DB),
        supabaseConfigured: Boolean(getSupabaseCredentials(env)),
        googleBackupConfigured: Boolean(
          cleanEnv(env.GOOGLE_CLIENT_ID) &&
            cleanEnv(env.GOOGLE_CLIENT_SECRET) &&
            cleanEnv(env.GOOGLE_REFRESH_TOKEN)
        ),
        timestamp: new Date().toISOString(),
      });
    }

    if (method === "GET" && pathname.startsWith("/api/qr/")) {
      const code = pathname.slice("/api/qr/".length);
      return handleGetQrByCode(code, env);
    }

    if (method === "GET" && pathname.startsWith("/api/profile/")) {
      const id = pathname.slice("/api/profile/".length);
      return handleGetProfileById(id, env);
    }

    if (
      (method === "GET" || method === "POST") &&
      pathname === "/test-backup"
    ) {
      if (!isAuthorizedBackupTrigger(request, env)) {
        return jsonResponse(
          { ok: false, error: "Unauthorized backup trigger." },
          401
        );
      }
      const report = await runDailySyncAndBackup(env);
      return jsonResponse(report, report.ok ? 200 : 502);
    }

    return jsonResponse(
      { ok: false, error: "Route not found." },
      404
    );
  },

  async scheduled(
    event: WorkerScheduledEvent,
    env: FailoverEnv,
    ctx: WorkerExecutionContext
  ): Promise<void> {
    if (event.cron === CRON_KEEP_ALIVE) {
      ctx.waitUntil(runSupabaseKeepAlive(env));
      return;
    }

    if (event.cron === CRON_DAILY_BACKUP) {
      ctx.waitUntil(
        runDailySyncAndBackup(env).then((report) => {
          if (!report.ok) {
            console.error("[smartqr-failover] Daily backup failed:", report);
          } else {
            console.log("[smartqr-failover] Daily backup completed:", report);
          }
        })
      );
      return;
    }

    ctx.waitUntil(runSupabaseKeepAlive(env));
  },
};

export default workerHandler;
