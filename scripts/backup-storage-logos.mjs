#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";

const BUCKET_NAME = "business-logos";

function readRequiredEnv(name, fallbackName) {
  const raw =
    process.env[name] ?? (fallbackName ? process.env[fallbackName] : undefined);
  const cleaned = typeof raw === "string" ? raw.trim().replace(/\/+$/, "") : "";
  if (!cleaned) {
    throw new Error(
      `Missing required environment variable: ${name}${
        fallbackName ? ` (or ${fallbackName})` : ""
      }`
    );
  }
  return cleaned;
}

function resolveSafeTargetPath(rootDir, objectKey) {
  const segments = objectKey.split("/").filter(Boolean);
  if (
    segments.length === 0 ||
    segments.some((seg) => seg === "." || seg === ".." || seg.includes("\\"))
  ) {
    throw new Error(`Unsafe storage object path: ${objectKey}`);
  }
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, ...segments);
  if (
    resolvedTarget !== resolvedRoot &&
    !resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    throw new Error(`Path traversal rejected for object: ${objectKey}`);
  }
  return resolvedTarget;
}

async function listPrefixRecursive(supabaseUrl, serviceRoleKey, prefix = "") {
  const files = [];
  let offset = 0;
  const limit = 1000;

  while (true) {
    const res = await fetch(
      `${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(BUCKET_NAME)}`,
      {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prefix,
          limit,
          offset,
          sortBy: { column: "name", order: "asc" },
        }),
      }
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `Failed listing ${BUCKET_NAME} prefix "${prefix}" (HTTP ${res.status}): ${body}`
      );
    }

    const entries = await res.json();
    if (!Array.isArray(entries) || entries.length === 0) {
      break;
    }

    for (const entry of entries) {
      if (!entry || typeof entry.name !== "string" || !entry.name) continue;
      const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      // Folder placeholders returned by Supabase Storage have id === null
      if (entry.id === null) {
        const nested = await listPrefixRecursive(
          supabaseUrl,
          serviceRoleKey,
          fullPath
        );
        files.push(...nested);
      } else {
        files.push(fullPath);
      }
    }

    if (entries.length < limit) {
      break;
    }
    offset += entries.length;
  }

  return files;
}

async function downloadObject(supabaseUrl, serviceRoleKey, objectKey, destRoot) {
  const encodedKey = objectKey
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

  const res = await fetch(
    `${supabaseUrl}/storage/v1/object/${encodeURIComponent(BUCKET_NAME)}/${encodedKey}`,
    {
      method: "GET",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    }
  );

  if (!res.ok) {
    throw new Error(
      `Failed downloading ${BUCKET_NAME}/${objectKey} (HTTP ${res.status})`
    );
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  const outPath = resolveSafeTargetPath(destRoot, objectKey);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, buffer);
  return buffer.byteLength;
}

async function main() {
  const outputDir = process.argv[2];
  if (!outputDir) {
    throw new Error("Usage: node scripts/backup-storage-logos.mjs <output-dir>");
  }

  const supabaseUrl = readRequiredEnv("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = readRequiredEnv("SUPABASE_SERVICE_ROLE_KEY");

  const bucketDir = path.join(outputDir, BUCKET_NAME);
  await fs.mkdir(bucketDir, { recursive: true });

  const objectKeys = await listPrefixRecursive(supabaseUrl, serviceRoleKey);
  let totalBytes = 0;

  for (const key of objectKeys) {
    totalBytes += await downloadObject(
      supabaseUrl,
      serviceRoleKey,
      key,
      bucketDir
    );
  }

  const manifest = {
    bucket: BUCKET_NAME,
    fileCount: objectKeys.length,
    totalBytes,
    downloadedAt: new Date().toISOString(),
  };

  await fs.writeFile(
    path.join(outputDir, "storage-manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );

  console.log(
    `[backup-storage] Exported ${objectKeys.length} file(s) (${totalBytes} bytes) from ${BUCKET_NAME}.`
  );
}

main().catch((err) => {
  console.error(
    "[backup-storage] Error:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
