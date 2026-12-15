import test from "node:test";
import assert from "node:assert/strict";
import {
  formatCardsExportCsv,
  formatCardsExportJson,
  sanitizeCsvFormulaCell,
} from "./cards-export.ts";
import type { Card } from "./types.ts";

const SAMPLE_CARD: Card = {
  id: "card-1",
  user_id: "user-1",
  slug: "royal-spice",
  business_name: 'Royal "Spice", Cafe',
  client_phone: "+91 9876543210",
  destination_url: "https://g.page/r/test/review",
  logo_url: null,
  qr_color: "#151617",
  qr_label: "Review Royal Spice",
  scan_count: 42,
  is_active: true,
  start_date: "2026-12-01",
  end_date: "2027-12-01",
  deleted_at: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

test("sanitizeCsvFormulaCell prevents formula injection and escapes quotes/commas", () => {
  assert.equal(sanitizeCsvFormulaCell("=CMD|'/C calc'!A0"), "'=CMD|'/C calc'!A0");
  assert.equal(sanitizeCsvFormulaCell("+91 98765"), "'+91 98765");
  assert.equal(sanitizeCsvFormulaCell("-1+1"), "'-1+1");
  assert.equal(sanitizeCsvFormulaCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(sanitizeCsvFormulaCell('Cafe, "Best"'), '"Cafe, ""Best"""');
});

test("formatCardsExportCsv and formatCardsExportJson export complete structured records", () => {
  const rows = [
    {
      card: SAMPLE_CARD,
      origin: "https://qrnova.online",
      modeLabel: "Google Review",
      effectiveStatus: "active" as const,
      destinationSummary: "g.page/r/test/review",
    },
  ];

  const csv = formatCardsExportCsv(rows);
  assert.ok(csv.startsWith("id,business_name,slug,public_url,mode,status,"));
  assert.ok(csv.includes('"Royal ""Spice"", Cafe"'));
  assert.ok(csv.includes("https://qrnova.online/royal-spice"));
  assert.ok(csv.includes("'+91 9876543210"));

  const jsonRaw = formatCardsExportJson(rows, "2026-12-15T12:00:00Z");
  const parsed = JSON.parse(jsonRaw) as {
    exportedAt: string;
    count: number;
    records: Array<{ slug: string; status: string; scan_count: number }>;
  };
  assert.equal(parsed.exportedAt, "2026-12-15T12:00:00Z");
  assert.equal(parsed.count, 1);
  assert.equal(parsed.records[0]?.slug, "royal-spice");
  assert.equal(parsed.records[0]?.status, "active");
  assert.equal(parsed.records[0]?.scan_count, 42);
});
