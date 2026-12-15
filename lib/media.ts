export const CANONICAL_LOGO_MEDIA_PREFIX = "/media/logos/";

const SUPABASE_PUBLIC_LOGO_PATH_RE =
  /\/storage\/v1\/object\/public\/business-logos\/(.+)$/i;

function sanitizeStorageObjectPath(rawPath: string): string | null {
  const trimmed = rawPath.trim().replace(/^\/+/, "");
  if (!trimmed || trimmed.includes("..") || trimmed.includes("\\")) {
    return null;
  }
  const cleanSegments = trimmed
    .split("/")
    .map((seg) => seg.trim())
    .filter(Boolean);
  if (cleanSegments.length === 0) return null;
  return cleanSegments.join("/");
}

/**
 * Extract the bucket-relative object path (`<userId>/<file.png>`) from either
 * a canonical `/media/logos/...` path or a Supabase `business-logos` public URL.
 */
export function extractLogoStoragePath(rawValue?: string | null): string | null {
  if (typeof rawValue !== "string") return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(CANONICAL_LOGO_MEDIA_PREFIX)) {
    const rest = trimmed.slice(CANONICAL_LOGO_MEDIA_PREFIX.length).split(/[?#]/)[0];
    return sanitizeStorageObjectPath(rest);
  }

  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      const match = parsed.pathname.match(SUPABASE_PUBLIC_LOGO_PATH_RE);
      if (match?.[1]) {
        return sanitizeStorageObjectPath(decodeURIComponent(match[1]));
      }
      return null;
    }
  } catch {
    return null;
  }

  const proxyMatch = trimmed.split(/[?#]/)[0].match(SUPABASE_PUBLIC_LOGO_PATH_RE);
  if (proxyMatch?.[1]) {
    return sanitizeStorageObjectPath(proxyMatch[1]);
  }

  return null;
}

/**
 * Normalize a stored/uploaded logo or media URL to the project-agnostic canonical
 * `/media/logos/...` path whenever it references the `business-logos` bucket.
 * External HTTPS URLs and `data:image/` strings pass through unchanged.
 */
export function toCanonicalMediaReference(
  rawValue?: string | null
): string | null {
  if (typeof rawValue !== "string") return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const objectPath = extractLogoStoragePath(trimmed);
  if (objectPath) {
    return `${CANONICAL_LOGO_MEDIA_PREFIX}${objectPath}`;
  }

  return trimmed;
}

/**
 * Resolve any legacy Supabase `business-logos` URL or canonical path into the
 * project-independent `/media/logos/...` path so future Supabase migrations never
 * break stored logos or custom dish images.
 */
export function resolvePublicMediaUrl(rawValue?: string | null): string | null {
  return toCanonicalMediaReference(rawValue);
}
