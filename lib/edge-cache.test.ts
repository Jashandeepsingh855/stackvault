import test from "node:test";
import assert from "node:assert/strict";
import {
  buildQrEdgeCacheKey,
  clearInMemoryQrCacheForTests,
  getCachedQrPayload,
  isEdgeQrCacheEnabledValue,
  purgeQrEdgeCache,
  setCachedQrPayload,
} from "./edge-cache.ts";

test("buildQrEdgeCacheKey normalizes slugs cleanly", () => {
  assert.equal(
    buildQrEdgeCacheKey("card", "  Cafe-One "),
    "https://qr-cache.internal/v2/card/cafe-one"
  );
  assert.throws(() => buildQrEdgeCacheKey("card", "   "));
});

test("isEdgeQrCacheEnabledValue accepts true or 1 only", () => {
  assert.equal(isEdgeQrCacheEnabledValue("true"), true);
  assert.equal(isEdgeQrCacheEnabledValue(" TRUE "), true);
  assert.equal(isEdgeQrCacheEnabledValue("1"), true);
  assert.equal(isEdgeQrCacheEnabledValue("false"), false);
  assert.equal(isEdgeQrCacheEnabledValue(undefined), false);
});

test("edge cache stores, expires, and purges card payloads", async () => {
  clearInMemoryQrCacheForTests();

  const cardPayload = { destination_url: "https://example.com", is_active: true };
  await setCachedQrPayload("card", "Test-Shop", cardPayload, true, 60);

  // Disabled flag bypasses cache reads
  assert.equal(await getCachedQrPayload("card", "test-shop", false), null);

  // Enabled flag returns normalized cached entry
  assert.deepEqual(
    await getCachedQrPayload("card", "test-shop", true),
    cardPayload
  );

  // Purging clears cached entry immediately
  const purged = await purgeQrEdgeCache("card", ["Test-Shop", "test-shop"]);
  assert.deepEqual(purged, ["test-shop"]);
  assert.equal(await getCachedQrPayload("card", "test-shop", true), null);

  // TTL expiration check
  await setCachedQrPayload("card", "expiring-shop", cardPayload, true, 0);
  assert.equal(await getCachedQrPayload("card", "expiring-shop", true), null);
});
