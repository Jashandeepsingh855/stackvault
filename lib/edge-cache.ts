export type QrCacheKind = "card" | "menu";

export const EDGE_CACHE_TTL_SECONDS = 120;
const MAX_IN_MEMORY_CACHE_ENTRIES = 500;

interface MemoryCacheEntry {
  serialized: string;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryCacheEntry>();

export function normalizeCacheSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

export function buildQrEdgeCacheKey(kind: QrCacheKind, slug: string): string {
  const normalized = normalizeCacheSlug(slug);
  if (!normalized) {
    throw new Error("Cache slug must not be empty.");
  }
  return `https://qr-cache.internal/v1/${kind}/${encodeURIComponent(normalized)}`;
}

export function isEdgeQrCacheEnabledValue(
  rawValue: string | undefined | null
): boolean {
  if (!rawValue) return false;
  const cleaned = rawValue.trim().toLowerCase();
  return cleaned === "true" || cleaned === "1";
}

function getCloudflareDefaultCache(): Cache | null {
  try {
    const cacheStorage = (globalThis as { caches?: CacheStorage & { default?: Cache } })
      .caches;
    return cacheStorage?.default ?? null;
  } catch {
    return null;
  }
}

function setMemoryEntry(key: string, serialized: string, ttlSeconds: number): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }
  while (memoryCache.size >= MAX_IN_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

function getMemoryEntry<T>(key: string, now = Date.now()): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    memoryCache.delete(key);
    return null;
  }
  // Refresh insertion order for lightweight LRU eviction
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  try {
    return JSON.parse(entry.serialized) as T;
  } catch {
    memoryCache.delete(key);
    return null;
  }
}

export async function getCachedQrPayload<T>(
  kind: QrCacheKind,
  slug: string,
  enabled: boolean
): Promise<T | null> {
  if (!enabled) return null;
  const normalized = normalizeCacheSlug(slug);
  if (!normalized) return null;

  const key = buildQrEdgeCacheKey(kind, normalized);
  const memHit = getMemoryEntry<T>(key);
  if (memHit !== null) {
    return memHit;
  }

  const cfCache = getCloudflareDefaultCache();
  if (!cfCache) return null;

  try {
    const match = await cfCache.match(new Request(key));
    if (!match) return null;
    const text = await match.text();
    const parsed = JSON.parse(text) as T;
    setMemoryEntry(key, text, EDGE_CACHE_TTL_SECONDS);
    return parsed;
  } catch {
    return null;
  }
}

export async function setCachedQrPayload<T>(
  kind: QrCacheKind,
  slug: string,
  payload: T,
  enabled: boolean,
  ttlSeconds = EDGE_CACHE_TTL_SECONDS
): Promise<void> {
  if (!enabled) return;
  const normalized = normalizeCacheSlug(slug);
  if (!normalized) return;

  const key = buildQrEdgeCacheKey(kind, normalized);
  const serialized = JSON.stringify(payload);
  setMemoryEntry(key, serialized, ttlSeconds);

  const cfCache = getCloudflareDefaultCache();
  if (!cfCache) return;

  try {
    const response = new Response(serialized, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, s-maxage=${ttlSeconds}, max-age=0`,
      },
    });
    await cfCache.put(new Request(key), response);
  } catch {
    // Cache writes are best-effort; never fail public requests
  }
}

export async function purgeQrEdgeCache(
  kind: QrCacheKind,
  slugs: string[]
): Promise<string[]> {
  const uniqueSlugs = Array.from(
    new Set(slugs.map((item) => normalizeCacheSlug(item)).filter(Boolean))
  );
  if (uniqueSlugs.length === 0) return [];

  const cfCache = getCloudflareDefaultCache();

  await Promise.all(
    uniqueSlugs.map(async (slug) => {
      const key = buildQrEdgeCacheKey(kind, slug);
      memoryCache.delete(key);
      if (cfCache) {
        try {
          await cfCache.delete(new Request(key));
        } catch {
          // Ignore best-effort edge cache delete errors
        }
      }
    })
  );

  return uniqueSlugs;
}

export function clearInMemoryQrCacheForTests(): void {
  memoryCache.clear();
}

/**
 * Non-blocking client helper to invalidate cached public QR/menu payloads
 * immediately after an admin mutation.
 */
export function purgeClientEdgeCache(kind: QrCacheKind, slugs: string[]): void {
  if (typeof window === "undefined") return;
  const cleaned = Array.from(
    new Set(slugs.map((s) => normalizeCacheSlug(s)).filter(Boolean))
  );
  if (cleaned.length === 0) return;

  void fetch("/api/cache/purge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, slugs: cleaned }),
  }).catch(() => undefined);
}
