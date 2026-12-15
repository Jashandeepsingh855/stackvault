import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizePublicSlug,
  sanitizeSlug,
  generateCardSlug,
  isSafeHttpUrl,
  normalizeDestinationUrl,
  isValidHexColor,
  isPreviewDeploymentHost,
  resolveCanonicalOrigin,
  computeDashboardStats,
  getStandeeEffectiveStatus,
  addSubscriptionDuration,
  getNextAnnualRenewalDate,
  isStandeeExpiringSoon,
  formatSubscriptionRange,
} from "./cards.ts";
import type { Card } from "./types.ts";

test("sanitizeSlug strips unsafe characters and normalizes spaces", () => {
  assert.equal(sanitizeSlug("  Sharma Sweets & Cafe! "), "sharma-sweets-cafe");
  assert.equal(sanitizeSlug("Card_101"), "card_101");
});

test("generateCardSlug avoids reserved paths and formats suffixes", () => {
  assert.match(generateCardSlug("dashboard"), /^card-\d{3}$/);
  assert.match(generateCardSlug("tracker"), /^card-\d{3}$/);
  assert.match(generateCardSlug("settings"), /^card-\d{3}$/);

  const named = generateCardSlug("Royal Dental Clinic");
  assert.match(named, /^royal-dental-clinic-\d{3}$/);
});

test("URL validation rejects javascript: and accepts https:", () => {
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("https://g.page/r/test/review"), true);
  assert.equal(
    normalizeDestinationUrl("g.page/r/test/review"),
    "https://g.page/r/test/review"
  );
  assert.equal(normalizeDestinationUrl("ftp://example.com"), null);
});

test("isValidHexColor validates 6-digit hex codes", () => {
  assert.equal(isValidHexColor("#0F172A"), true);
  assert.equal(isValidHexColor("#fff"), false);
});

test("resolveCanonicalOrigin prefers explicit site URL and production Vercel URL over preview origin", () => {
  assert.equal(
    resolveCanonicalOrigin("https://dynamic-qr-git-main-team.vercel.app", "https://tap.mybrand.com/", "dynamic-qr.vercel.app"),
    "https://tap.mybrand.com"
  );
  assert.equal(
    resolveCanonicalOrigin("https://dynamic-qr-git-main-team.vercel.app", undefined, "dynamic-qr.vercel.app"),
    "https://dynamic-qr.vercel.app"
  );
  assert.equal(
    isPreviewDeploymentHost("https://dynamic-qr-git-main-team.vercel.app"),
    true
  );
  assert.equal(isPreviewDeploymentHost("https://dynamic-qr.vercel.app"), false);
});

test("computeDashboardStats aggregates totals and top performer", () => {
  const sample: Card[] = [
    {
      id: "1",
      user_id: "u1",
      slug: "a",
      business_name: "Alpha Cafe",
      client_phone: null,
      destination_url: "https://example.com/a",
      logo_url: null,
      qr_color: "#0F172A",
      qr_label: null,
      scan_count: 120,
      is_active: true,
      created_at: "",
      updated_at: "",
    },
    {
      id: "2",
      user_id: "u1",
      slug: "b",
      business_name: "Beta Spa",
      client_phone: null,
      destination_url: "https://example.com/b",
      logo_url: null,
      qr_color: "#0F172A",
      qr_label: null,
      scan_count: 15,
      is_active: false,
      created_at: "",
      updated_at: "",
    },
  ];
  const stats = computeDashboardStats(sample);
  assert.equal(stats.totalCards, 2);
  assert.equal(stats.totalScans, 135);
  assert.equal(stats.activeCards, 1);
  assert.equal(stats.pausedCards, 1);
  assert.equal(stats.expiredCards, 0);
  assert.equal(stats.scheduledCards, 0);
  assert.equal(stats.topCard?.business_name, "Alpha Cafe");
});

test("getStandeeEffectiveStatus enforces end_date, start_date, and is_active precedence", () => {
  const now = new Date(2026, 11, 5, 14, 30, 0); // 2026-12-05 14:30 local

  assert.equal(
    getStandeeEffectiveStatus({ is_active: true, start_date: null, end_date: null }, now),
    "active"
  );
  assert.equal(
    getStandeeEffectiveStatus(
      { is_active: true, start_date: "2026-12-01", end_date: "2026-12-05" },
      now
    ),
    "active"
  );
  assert.equal(
    getStandeeEffectiveStatus(
      { is_active: true, start_date: "2025-12-01", end_date: "2026-12-04" },
      now
    ),
    "expired"
  );
  assert.equal(
    getStandeeEffectiveStatus(
      { is_active: false, start_date: "2025-12-01", end_date: "2026-12-04" },
      now
    ),
    "expired"
  );
  assert.equal(
    getStandeeEffectiveStatus(
      { is_active: true, start_date: "2026-12-06", end_date: "2027-12-06" },
      now
    ),
    "scheduled"
  );
  assert.equal(
    getStandeeEffectiveStatus(
      { is_active: false, start_date: "2026-12-01", end_date: "2027-12-01" },
      now
    ),
    "paused"
  );
});

test("subscription date presets and annual renewal clamp month-ends and extend active plans", () => {
  assert.equal(addSubscriptionDuration("2026-01-31", "1_month"), "2026-02-28");
  assert.equal(addSubscriptionDuration("2024-02-29", "1_year"), "2025-02-28");
  assert.equal(addSubscriptionDuration("2026-12-05", "1_year"), "2027-12-05");

  const now = new Date(2026, 11, 5, 10, 0, 0); // 2026-12-05
  // Expired plan renews 1 year from today
  assert.equal(getNextAnnualRenewalDate("2026-10-01", now), "2027-12-05");
  // Active expiring-soon plan adds 1 year onto existing end_date
  assert.equal(getNextAnnualRenewalDate("2026-12-20", now), "2027-12-20");

  assert.equal(
    isStandeeExpiringSoon(
      { is_active: true, start_date: "2025-12-20", end_date: "2026-12-20" },
      now
    ),
    true
  );
  assert.equal(
    formatSubscriptionRange("2026-12-05", "2027-12-05"),
    "05 Dec 2026 → 05 Dec 2027"
  );
  assert.equal(formatSubscriptionRange(null, null), "Lifetime");
});

test("normalizePublicSlug trims whitespace, decodes percent encoding, and lowercases slugs", () => {
  assert.equal(normalizePublicSlug("  My-Cafe-101  "), "my-cafe-101");
  assert.equal(normalizePublicSlug("Noir%20Roastery"), "noir roastery");
  assert.equal(normalizePublicSlug("UPPER_Slug"), "upper_slug");
});
