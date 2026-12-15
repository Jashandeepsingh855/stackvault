import type { Card, StandeeEffectiveStatus } from "./types";

export interface CardExportRowInput {
  card: Card;
  origin: string;
  modeLabel: string;
  effectiveStatus: StandeeEffectiveStatus;
  destinationSummary: string;
}

export interface CardExportRecord {
  id: string;
  business_name: string;
  slug: string;
  public_url: string;
  mode: string;
  status: string;
  is_active: boolean;
  client_phone: string;
  destination_summary: string;
  destination_url: string;
  scan_count: number;
  start_date: string;
  end_date: string;
  deleted_at: string;
  created_at: string;
}

/**
 * Neutralize spreadsheet formula triggers (`=`, `+`, `-`, `@`, tab, CR)
 * before wrapping in RFC 4180 CSV quotes.
 */
export function sanitizeCsvFormulaCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? "" : String(raw);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const safe = needsFormulaGuard ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCardExportRecords(
  items: CardExportRowInput[]
): CardExportRecord[] {
  const cleanOrigin = items[0]?.origin.replace(/\/+$/, "") ?? "";
  return items.map(({ card, origin, modeLabel, effectiveStatus, destinationSummary }) => {
    const base = origin ? origin.replace(/\/+$/, "") : cleanOrigin;
    const status = card.deleted_at ? "archived" : effectiveStatus;
    return {
      id: card.id,
      business_name: card.business_name,
      slug: card.slug,
      public_url: base ? `${base}/${card.slug}` : `/${card.slug}`,
      mode: modeLabel,
      status,
      is_active: card.is_active,
      client_phone: card.client_phone ?? "",
      destination_summary: destinationSummary,
      destination_url: card.destination_url,
      scan_count: card.scan_count,
      start_date: card.start_date ?? "",
      end_date: card.end_date ?? "",
      deleted_at: card.deleted_at ?? "",
      created_at: card.created_at,
    };
  });
}

const CSV_HEADERS: Array<keyof CardExportRecord> = [
  "id",
  "business_name",
  "slug",
  "public_url",
  "mode",
  "status",
  "is_active",
  "client_phone",
  "destination_summary",
  "scan_count",
  "start_date",
  "end_date",
  "deleted_at",
  "created_at",
];

export function formatCardsExportCsv(items: CardExportRowInput[]): string {
  const records = buildCardExportRecords(items);
  const lines = [CSV_HEADERS.join(",")];
  for (const row of records) {
    lines.push(
      CSV_HEADERS.map((key) => sanitizeCsvFormulaCell(row[key])).join(",")
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

export function formatCardsExportJson(
  items: CardExportRowInput[],
  exportedAt = new Date().toISOString()
): string {
  const records = buildCardExportRecords(items);
  return `${JSON.stringify(
    {
      exportedAt,
      count: records.length,
      records,
    },
    null,
    2
  )}\n`;
}
