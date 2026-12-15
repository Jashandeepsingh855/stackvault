import { NextResponse } from "next/server";
import { getSupabaseEnvConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  if (!Array.isArray(path) || path.length === 0) {
    return NextResponse.json({ error: "Missing media path." }, { status: 400 });
  }

  const cleanSegments: string[] = [];
  for (const rawSeg of path) {
    const seg = rawSeg.trim();
    if (!seg || seg === "." || seg === ".." || !SAFE_SEGMENT_RE.test(seg)) {
      return NextResponse.json({ error: "Invalid media path." }, { status: 400 });
    }
    cleanSegments.push(seg);
  }

  const config = getSupabaseEnvConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Media storage backend is not configured." },
      { status: 503 }
    );
  }

  const encodedPath = cleanSegments.map((s) => encodeURIComponent(s)).join("/");
  const upstreamUrl = `${config.url}/storage/v1/object/public/business-logos/${encodedPath}`;

  try {
    const res = await fetch(upstreamUrl, {
      method: "GET",
      signal: AbortSignal.timeout(8_000),
    });

    if (!res.ok) {
      return new NextResponse("Media not found", {
        status: res.status === 404 ? 404 : 502,
      });
    }

    const contentType = res.headers.get("content-type") ?? "image/png";
    const allowedType =
      contentType.startsWith("image/png") ||
      contentType.startsWith("image/jpeg") ||
      contentType.startsWith("image/webp")
        ? contentType
        : "application/octet-stream";

    return new NextResponse(res.body, {
      status: 200,
      headers: {
        "Content-Type": allowedType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Failed to load media", { status: 502 });
  }
}
