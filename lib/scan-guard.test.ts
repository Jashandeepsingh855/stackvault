import test from "node:test";
import assert from "node:assert/strict";
import { RESERVED_SLUGS } from "./cards.ts";
import {
  SCAN_ALLOW_HEADER,
  SCAN_COOLDOWN_SECONDS,
  SCAN_SKIP_HEADER,
  checkScanRateLimit,
  evaluateScanEligibility,
  parseScanCookieMap,
  parseTrackableScanTarget,
  serializeScanCookieMap,
} from "./scan-guard.ts";

function makeHeaders(init: Record<string, string>): { get(name: string): string | null } {
  const lower = new Map<string, string>();
  for (const [k, v] of Object.entries(init)) {
    lower.set(k.toLowerCase(), v);
  }
  return {
    get(name: string) {
      return lower.get(name.toLowerCase()) ?? null;
    },
  };
}

const HUMAN_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "sec-fetch-dest": "document",
};

test("parseTrackableScanTarget matches card and menu slugs while ignoring reserved app routes", () => {
  assert.deepEqual(parseTrackableScanTarget("/my-cafe-101", RESERVED_SLUGS), {
    kind: "card",
    slug: "my-cafe-101",
    key: "c.my-cafe-101",
  });
  assert.deepEqual(parseTrackableScanTarget("/q/my-cafe-101", RESERVED_SLUGS), {
    kind: "card",
    slug: "my-cafe-101",
    key: "c.my-cafe-101",
  });
  assert.equal(parseTrackableScanTarget("/menu/bistro-99", RESERVED_SLUGS), null);
  assert.equal(parseTrackableScanTarget("/", RESERVED_SLUGS), null);
  assert.equal(parseTrackableScanTarget("/dashboard", RESERVED_SLUGS), null);
  assert.equal(parseTrackableScanTarget("/bills/new", RESERVED_SLUGS), null);
  assert.equal(parseTrackableScanTarget("/menus", RESERVED_SLUGS), null);
  assert.equal(parseTrackableScanTarget("/api/parse-menu", RESERVED_SLUGS), null);
  assert.equal(parseTrackableScanTarget("/icon.svg", RESERVED_SLUGS), null);
});

test("evaluateScanEligibility counts first real scan and blocks browser refreshes within cooldown", () => {
  const now = 1_700_000_000;
  const first = evaluateScanEligibility({
    method: "GET",
    headers: makeHeaders(HUMAN_HEADERS),
    targetKey: "c.bistro",
    nowSeconds: now,
  });
  assert.equal(first.shouldCount, true);
  assert.equal(first.reason, "ok");
  assert.ok(first.nextCookieValue?.includes("c.bistro~"));

  // Immediate refresh in same browser
  const refresh = evaluateScanEligibility({
    method: "GET",
    headers: makeHeaders(HUMAN_HEADERS),
    cookieValue: first.nextCookieValue,
    targetKey: "c.bistro",
    nowSeconds: now + 15,
  });
  assert.equal(refresh.shouldCount, false);
  assert.equal(refresh.reason, "duplicate_recent");

  // Different QR slug in same browser still counts once
  const otherSlug = evaluateScanEligibility({
    method: "GET",
    headers: makeHeaders(HUMAN_HEADERS),
    cookieValue: first.nextCookieValue,
    targetKey: "m.coffee-house",
    nowSeconds: now + 20,
  });
  assert.equal(otherSlug.shouldCount, true);

  // Same slug after cooldown expiry counts again
  const afterCooldown = evaluateScanEligibility({
    method: "GET",
    headers: makeHeaders(HUMAN_HEADERS),
    cookieValue: first.nextCookieValue,
    targetKey: "c.bistro",
    nowSeconds: now + SCAN_COOLDOWN_SECONDS + 1,
  });
  assert.equal(afterCooldown.shouldCount, true);
});

test("evaluateScanEligibility rejects prefetches, RSC requests, non-document fetches, and bots", () => {
  const now = 1_700_000_000;

  assert.equal(
    evaluateScanEligibility({
      headers: makeHeaders({ ...HUMAN_HEADERS, "next-router-prefetch": "1" }),
      targetKey: "m:cafe",
      nowSeconds: now,
    }).reason,
    "prefetch"
  );

  assert.equal(
    evaluateScanEligibility({
      headers: makeHeaders({ ...HUMAN_HEADERS, "sec-purpose": "prefetch" }),
      targetKey: "m:cafe",
      nowSeconds: now,
    }).reason,
    "prefetch"
  );

  assert.equal(
    evaluateScanEligibility({
      headers: makeHeaders({ ...HUMAN_HEADERS, rsc: "1" }),
      targetKey: "m:cafe",
      nowSeconds: now,
    }).reason,
    "rsc"
  );

  assert.equal(
    evaluateScanEligibility({
      headers: makeHeaders({ ...HUMAN_HEADERS, "sec-fetch-dest": "empty" }),
      targetKey: "m:cafe",
      nowSeconds: now,
    }).reason,
    "non_document"
  );

  assert.equal(
    evaluateScanEligibility({
      headers: makeHeaders({ "user-agent": "WhatsApp/2.23.20 A" }),
      targetKey: "c:cafe",
      nowSeconds: now,
    }).reason,
    "bot"
  );

  assert.equal(
    evaluateScanEligibility({
      headers: makeHeaders({ ...HUMAN_HEADERS, [SCAN_SKIP_HEADER]: "1" }),
      targetKey: "c.cafe",
      nowSeconds: now,
    }).reason,
    "skip_header"
  );

  assert.equal(
    evaluateScanEligibility({
      headers: makeHeaders({ ...HUMAN_HEADERS, [SCAN_ALLOW_HEADER]: "1" }),
      cookieValue: "c.cafe~1999999999",
      targetKey: "c.cafe",
      nowSeconds: now,
    }).shouldCount,
    true
  );
});

test("serializeScanCookieMap prunes expired entries and caps total size", () => {
  const now = 1_700_000_000;
  const map = new Map<string, number>();
  map.set("c.expired", now - 10);
  for (let i = 0; i < 30; i += 1) {
    map.set(`c.slug-${i}`, now + 100 + i);
  }
  const serialized = serializeScanCookieMap(map, now);
  const parsed = parseScanCookieMap(serialized, now);
  assert.equal(parsed.has("c.expired"), false);
  assert.equal(parsed.size, 25);
  assert.equal(parsed.has("c.slug-29"), true);
});

test("checkScanRateLimit throttles bursts per client IP and target slug", () => {
  const headers = makeHeaders({ "cf-connecting-ip": "203.0.113.9" });
  const nowMs = 1_700_000_000_000;
  for (let i = 0; i < 10; i += 1) {
    assert.equal(checkScanRateLimit(headers, "c.rate-test", nowMs + i * 100), true);
  }
  assert.equal(checkScanRateLimit(headers, "c.rate-test", nowMs + 1500), false);
  // After 60s window expires, rate limit resets cleanly
  assert.equal(checkScanRateLimit(headers, "c.rate-test", nowMs + 61_000), true);
});
