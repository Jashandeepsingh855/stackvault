import test from "node:test";
import assert from "node:assert/strict";
import {
  extractLogoStoragePath,
  resolvePublicMediaUrl,
  toCanonicalMediaReference,
} from "./media.ts";

test("media helpers normalize Supabase business-logos URLs into project-agnostic /media/logos paths", () => {
  const legacyUrl =
    "https://azofzwtwsnrhutjitjdt.supabase.co/storage/v1/object/public/business-logos/user-1/logo-123.png";
  const newProjectUrl =
    "https://newprojref999.supabase.co/storage/v1/object/public/business-logos/user-1/logo-123.png";

  assert.equal(extractLogoStoragePath(legacyUrl), "user-1/logo-123.png");
  assert.equal(
    toCanonicalMediaReference(legacyUrl),
    "/media/logos/user-1/logo-123.png"
  );
  assert.equal(
    resolvePublicMediaUrl(newProjectUrl),
    "/media/logos/user-1/logo-123.png"
  );
  assert.equal(
    resolvePublicMediaUrl("/media/logos/user-1/logo-123.png"),
    "/media/logos/user-1/logo-123.png"
  );

  // External non-Supabase URLs and data:image URIs pass through unchanged
  assert.equal(
    resolvePublicMediaUrl("https://cdn.example.com/photo.webp"),
    "https://cdn.example.com/photo.webp"
  );
  assert.equal(
    extractLogoStoragePath("/media/logos/../../etc/passwd"),
    null
  );
});
