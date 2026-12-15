export type StandeeEffectiveStatus =
  | "active"
  | "paused"
  | "expired"
  | "scheduled";

export interface Card {
  id: string;
  user_id: string;
  slug: string;
  business_name: string;
  client_phone: string | null;
  destination_url: string;
  logo_url: string | null;
  qr_color: string;
  qr_label: string | null;
  scan_count: number;
  is_active: boolean;
  start_date?: string | null;
  end_date?: string | null;
  deleted_at?: string | null;
  client_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientProfile {
  id: string;
  user_id?: string;
  business_name: string;
  owner_name?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  status: "active" | "paused" | "archived";
  created_at: string;
  updated_at: string;
}

export interface CardFormInput {
  slug: string;
  business_name: string;
  client_phone: string;
  destination_url: string;
  logo_url: string | null;
  qr_color: string;
  qr_label: string;
  start_date?: string | null;
  end_date?: string | null;
}

export type QrDotStyle = "rounded" | "dots" | "classy-rounded" | "square";
export type QrCornerStyle = "extra-rounded" | "dot" | "square";
export type QrColorMode = "solid" | "gradient";
export type QrLogoBadgeShape = "rounded" | "circle";

export const QR_DOT_STYLES: { id: QrDotStyle; label: string }[] = [
  { id: "rounded", label: "Rounded" },
  { id: "dots", label: "Dots" },
  { id: "classy-rounded", label: "Classy" },
  { id: "square", label: "Square" },
];

export const QR_CORNER_STYLES: { id: QrCornerStyle; label: string }[] = [
  { id: "extra-rounded", label: "Extra Rounded" },
  { id: "dot", label: "Dot" },
  { id: "square", label: "Square" },
];

export const QR_COLOR_SWATCHES = [
  { name: "Obsidian Slate", hex: "#0F172A" },
  { name: "Royal Blue", hex: "#1E3A8A" },
  { name: "Deep Emerald", hex: "#065F46" },
  { name: "Warm Bronze", hex: "#7C2D12" },
] as const;

export const QR_GRADIENT_PRESETS = [
  { name: "Obsidian → Blue", start: "#0F172A", end: "#2563EB" },
  { name: "Indigo → Cyan", start: "#1E1B4B", end: "#0369A1" },
  { name: "Pine → Emerald", start: "#064E3B", end: "#059669" },
  { name: "Bronze → Amber", start: "#431407", end: "#B45309" },
] as const;

export const RESERVED_SLUGS = new Set([
  "login",
  "dashboard",
  "cards",
  "menu",
  "menus",
  "bills",
  "tracker",
  "settings",
  "design-preview",
  "supabase",
  "api",
  "auth",
  "_next",
  "favicon.ico",
]);
