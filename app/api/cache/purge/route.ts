import { NextResponse } from "next/server";
import { purgeQrEdgeCache, type QrCacheKind } from "@/lib/edge-cache";
import { requireAdminApiContext } from "@/lib/supabase/server";

interface PurgeRequestBody {
  kind?: unknown;
  slug?: unknown;
  slugs?: unknown;
}

export async function POST(request: Request) {
  const auth = await requireAdminApiContext();
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status }
    );
  }

  let body: PurgeRequestBody;
  try {
    body = (await request.json()) as PurgeRequestBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const kind: QrCacheKind | null =
    body.kind === "card" || body.kind === "menu" ? body.kind : null;

  if (!kind) {
    return NextResponse.json(
      { ok: false, error: "kind must be 'card' or 'menu'." },
      { status: 400 }
    );
  }

  const candidateSlugs: string[] = [];
  if (typeof body.slug === "string") {
    candidateSlugs.push(body.slug);
  }
  if (Array.isArray(body.slugs)) {
    for (const item of body.slugs) {
      if (typeof item === "string") {
        candidateSlugs.push(item);
      }
    }
  }

  if (candidateSlugs.length === 0 || candidateSlugs.length > 20) {
    return NextResponse.json(
      { ok: false, error: "Provide between 1 and 20 slugs to purge." },
      { status: 400 }
    );
  }

  const purged = await purgeQrEdgeCache(kind, candidateSlugs);
  return NextResponse.json({
    ok: true,
    kind,
    purged,
  });
}
