export type ServiceCategory =
  | "video_editing"
  | "web_menu"
  | "qr_nfc"
  | "branding"
  | "other";

export type PrimaryServiceFilter = ServiceCategory | "mixed";
export type PaymentStatus =
  | "draft"
  | "unpaid"
  | "advance_paid"
  | "paid"
  | "overdue";
export type DeliveryStatus = "pending" | "in_progress" | "delivered" | "completed";
export type InvoiceDocType = "INVOICE" | "ESTIMATE" | "RECEIPT";
export type InvoiceCurrencyCode = "INR" | "LKR" | "USD" | "EUR" | "GBP";

export const INVOICE_CURRENCY_OPTIONS: {
  code: InvoiceCurrencyCode;
  label: string;
  symbol: string;
}[] = [
  { code: "INR", label: "INR (₹)", symbol: "₹" },
  { code: "LKR", label: "LKR", symbol: "LKR " },
  { code: "USD", label: "USD ($)", symbol: "$" },
  { code: "EUR", label: "EUR (€)", symbol: "€" },
  { code: "GBP", label: "GBP (£)", symbol: "£" },
];

export interface ServiceTile {
  icon: string;
  label: string;
}

export interface BillingProfile {
  id?: string;
  user_id?: string;
  brand_name: string;
  studio_subtitle?: string;
  tagline: string;
  logo_url: string | null;
  accent_color: string;
  contact_email: string;
  phone: string;
  website: string;
  social_handle?: string;
  upi_id: string;
  bank_name: string;
  account_name?: string;
  account_number: string;
  ifsc: string;
  default_currency?: InvoiceCurrencyCode;
  default_terms: string[];
  cover_pillars: string[];
  service_tiles: ServiceTile[];
  invoice_currency?: InvoiceCurrencyCode;
  invoice_payment_terms?: string;
  invoice_tax_label?: string;
}

export interface InvoiceItemInput {
  id?: string;
  sort_order: number;
  description: string;
  service_category: ServiceCategory;
  quantity: number;
  unit_rate: number;
  line_total: number;
  metadata_json?: Record<string, string>;
}

export interface InvoiceRecord {
  id?: string;
  user_id?: string;
  invoice_number: string;
  doc_type: InvoiceDocType;
  issue_date: string;
  due_date: string;
  start_date: string;
  delivery_date: string;
  project_title: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  client_address: string;
  client_gstin: string;
  linked_card_slug: string;
  primary_service_category: PrimaryServiceFilter;
  gst_enabled: boolean;
  gst_rate: number;
  discount_amount: number;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  advance_amount: number;
  balance_due: number;
  payment_reference: string;
  status: string;
  payment_status: PaymentStatus;
  delivery_status: DeliveryStatus;
  notes: string;
  template_id: string;
  currency?: InvoiceCurrencyCode;
  payment_terms?: string;
  tax_label?: string;
  brand_snapshot?: BillingProfile;
  items?: InvoiceItemInput[];
  created_at?: string;
  updated_at?: string;
}

export const SERVICE_CATEGORY_LABELS: Record<ServiceCategory, string> = {
  video_editing: "Video Editing",
  web_menu: "Websites & Menus",
  qr_nfc: "QR & NFC Cards",
  branding: "Brand & Print",
  other: "Other Service",
};

export const PRIMARY_CATEGORY_LABELS: Record<PrimaryServiceFilter, string> = {
  ...SERVICE_CATEGORY_LABELS,
  mixed: "Mixed Services",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  draft: "Draft",
  unpaid: "Unpaid",
  advance_paid: "Advance Paid",
  paid: "Paid",
  overdue: "Overdue",
};

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  pending: "Pending",
  in_progress: "In Progress / Manufacturing",
  delivered: "Delivered",
  completed: "Completed",
};

export const QUICK_SERVICE_PRESETS: {
  label: string;
  category: ServiceCategory;
  description: string;
  subDescription?: string;
  quantity: number;
  unit_rate: number;
}[] = [
  {
    label: "+ Website Design",
    category: "web_menu",
    description: "Website Design & Development",
    subDescription: "Business website, responsive design and basic SEO setup",
    quantity: 1,
    unit_rate: 45000,
  },
  {
    label: "+ Digital Menu (QR)",
    category: "web_menu",
    description: "Restaurant Digital Menu (QR)",
    subDescription: "Digital menu setup with QR access and menu design",
    quantity: 1,
    unit_rate: 8000,
  },
  {
    label: "+ Menu Design",
    category: "branding",
    description: "Menu Design",
    subDescription: "Custom menu design (print & digital)",
    quantity: 1,
    unit_rate: 12000,
  },
  {
    label: "+ Video Edit",
    category: "video_editing",
    description: "Social Media Video Edit (30–60s)",
    subDescription: "Color grade, sound mix and vertical export",
    quantity: 2,
    unit_rate: 5000,
  },
  {
    label: "+ NFC/QR Pack",
    category: "qr_nfc",
    description: "Dynamic QR & NFC Review Card Pack",
    subDescription: "Custom laser standees & dynamic review link setup",
    quantity: 5,
    unit_rate: 999,
  },
];

export const EMPTY_BILLING_PROFILE: BillingProfile = {
  brand_name: "",
  studio_subtitle: "STUDIO",
  tagline: "",
  logo_url: null,
  accent_color: "#1D63ED",
  contact_email: "",
  phone: "",
  website: "",
  social_handle: "",
  upi_id: "",
  bank_name: "",
  account_name: "",
  account_number: "",
  ifsc: "",
  default_currency: "INR",
  default_terms: [
    "50% advance to start the project.",
    "Remaining 50% on final delivery.",
    "Revisions as per agreed scope.",
  ],
  cover_pillars: ["DIGITAL", "DESIGN", "CREATIVE"],
  service_tiles: [
    { icon: "video", label: "Video Production & Editing" },
    { icon: "code", label: "Website Design & Development" },
    { icon: "utensils", label: "Menu Design (Cafe & Dining)" },
    { icon: "qr", label: "Smart NFC & QR Cards" },
    { icon: "layers", label: "Brand Identity & Print" },
    { icon: "megaphone", label: "Social Media Content" },
  ],
};

export function mergeBillingProfile(
  base: BillingProfile,
  snapshot?: Partial<BillingProfile> | null
): BillingProfile {
  if (!snapshot) return base;
  return {
    ...base,
    ...snapshot,
    brand_name: base.brand_name.trim() || snapshot.brand_name || "",
    studio_subtitle: snapshot.studio_subtitle?.trim() || base.studio_subtitle || "STUDIO",
    tagline: snapshot.tagline?.trim() || base.tagline || "",
    logo_url: snapshot.logo_url || base.logo_url || null,
    accent_color: snapshot.accent_color || base.accent_color || "#1D63ED",
    contact_email: snapshot.contact_email?.trim() || base.contact_email || "",
    phone: snapshot.phone?.trim() || base.phone || "",
    website: snapshot.website?.trim() || base.website || "",
    social_handle: snapshot.social_handle?.trim() || base.social_handle || "",
    upi_id: base.upi_id.trim() || snapshot.upi_id || "",
    bank_name: snapshot.bank_name?.trim() || base.bank_name || "",
    account_name: snapshot.account_name?.trim() || base.account_name || "",
    account_number: snapshot.account_number?.trim() || base.account_number || "",
    ifsc: snapshot.ifsc?.trim() || base.ifsc || "",
    default_currency: snapshot.default_currency || base.default_currency || "INR",
  };
}

export function getInvoiceCurrency(
  invoice: Pick<InvoiceRecord, "currency" | "brand_snapshot">
): InvoiceCurrencyCode {
  const candidate =
    invoice.currency ||
    invoice.brand_snapshot?.invoice_currency ||
    invoice.brand_snapshot?.default_currency;
  if (
    candidate === "INR" ||
    candidate === "LKR" ||
    candidate === "USD" ||
    candidate === "EUR" ||
    candidate === "GBP"
  ) {
    return candidate;
  }
  return "INR";
}

export function getInvoicePaymentTerms(
  invoice: Pick<InvoiceRecord, "payment_terms" | "brand_snapshot">
): string {
  return (
    invoice.payment_terms?.trim() ||
    invoice.brand_snapshot?.invoice_payment_terms?.trim() ||
    "Net 14 Days"
  );
}

export function getInvoiceTaxLabel(
  invoice: Pick<InvoiceRecord, "tax_label" | "brand_snapshot">
): string {
  return (
    invoice.tax_label?.trim() ||
    invoice.brand_snapshot?.invoice_tax_label?.trim() ||
    "Tax"
  );
}

export function withInvoiceMetaSnapshot(
  invoice: Pick<InvoiceRecord, "currency" | "payment_terms" | "tax_label">,
  profile: BillingProfile
): BillingProfile {
  return {
    ...profile,
    invoice_currency: invoice.currency ?? profile.default_currency ?? "INR",
    invoice_payment_terms: invoice.payment_terms ?? "Net 14 Days",
    invoice_tax_label: invoice.tax_label ?? "Tax",
  };
}

export function generateInvoiceNumber(): string {
  const yyyy = new Date().getFullYear();
  const suffix = `${String(Date.now()).slice(-3)}${Math.floor(Math.random() * 10)}`;
  return `INV-${yyyy}-${suffix}`;
}

export function createEmptyInvoice(
  defaultProfile?: BillingProfile,
  invoiceNumber = "INV-2026-101"
): InvoiceRecord {
  const today = new Date();
  const due = new Date(today.getTime() + 14 * 86400_000);
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  const isoToday = `${yyyy}-${mm}-${dd}`;
  const isoDue = due.toISOString().slice(0, 10);

  return {
    invoice_number: invoiceNumber,
    doc_type: "INVOICE",
    issue_date: isoToday,
    due_date: isoDue,
    start_date: isoToday,
    delivery_date: isoDue,
    project_title: "",
    client_name: "",
    client_email: "",
    client_phone: "",
    client_address: "",
    client_gstin: "",
    linked_card_slug: "",
    primary_service_category: "web_menu",
    gst_enabled: true,
    gst_rate: 18,
    discount_amount: 0,
    subtotal: 0,
    tax_amount: 0,
    total_amount: 0,
    advance_amount: 0,
    balance_due: 0,
    payment_reference: "",
    status: "unpaid",
    payment_status: "unpaid",
    delivery_status: "pending",
    notes: "",
    template_id: "official-studio",
    currency: defaultProfile?.default_currency ?? "INR",
    payment_terms: "Net 14 Days",
    tax_label: "Tax",
    brand_snapshot: defaultProfile ?? EMPTY_BILLING_PROFILE,
    items: [
      {
        sort_order: 0,
        description: "",
        service_category: "web_menu",
        quantity: 1,
        unit_rate: 0,
        line_total: 0,
        metadata_json: {},
      },
    ],
  };
}

export function computeLineTotal(quantity: number, unitRate: number): number {
  const q = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  const r = Number.isFinite(unitRate) && unitRate >= 0 ? unitRate : 0;
  return Math.round(q * r * 100) / 100;
}

export function computeInvoiceTotals(
  items: Pick<InvoiceItemInput, "quantity" | "unit_rate">[],
  gstEnabled: boolean,
  gstRate: number,
  discountAmount = 0
) {
  const subtotal = items.reduce(
    (sum, item) => sum + computeLineTotal(item.quantity, item.unit_rate),
    0
  );
  const safeDiscount =
    Number.isFinite(discountAmount) && discountAmount > 0
      ? Math.min(discountAmount, subtotal)
      : 0;
  const taxable = Math.max(0, subtotal - safeDiscount);
  const rate =
    gstEnabled && Number.isFinite(gstRate) && gstRate > 0 ? gstRate : 0;
  const tax_amount = Math.round(taxable * (rate / 100) * 100) / 100;
  const total_amount = Math.round((taxable + tax_amount) * 100) / 100;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    tax_amount,
    total_amount,
  };
}

export function computePaymentSummary(
  totalAmount: number,
  advanceAmount: number,
  currentStatus?: PaymentStatus
): {
  advance_amount: number;
  balance_due: number;
  payment_status: PaymentStatus;
} {
  const safeTotal = Number.isFinite(totalAmount) && totalAmount > 0 ? totalAmount : 0;
  const rawAdv = Number.isFinite(advanceAmount) && advanceAmount > 0 ? advanceAmount : 0;
  const clampedAdvance = Math.round(Math.min(rawAdv, safeTotal) * 100) / 100;
  const balance_due = Math.round(Math.max(0, safeTotal - clampedAdvance) * 100) / 100;

  let payment_status: PaymentStatus;
  if (safeTotal > 0 && balance_due <= 0) {
    payment_status = "paid";
  } else if (currentStatus === "overdue") {
    payment_status = "overdue";
  } else if (clampedAdvance > 0) {
    payment_status = "advance_paid";
  } else if (currentStatus === "draft") {
    payment_status = "draft";
  } else {
    payment_status = "unpaid";
  }

  return { advance_amount: clampedAdvance, balance_due, payment_status };
}

export function inferServiceCategory(
  description: string,
  fallback: ServiceCategory = "other"
): ServiceCategory {
  const text = description.toLowerCase();
  if (/(qr|nfc|standee|google review|review card|tap)/i.test(text)) return "qr_nfc";
  if (/(video|reel|edit|shoot|motion|youtube|shorts)/i.test(text)) return "video_editing";
  if (/(web|website|menu|landing|site|domain|hosting)/i.test(text)) return "web_menu";
  if (/(logo|brand|flyer|poster|print|packaging|card design)/i.test(text)) return "branding";
  return fallback;
}

export function derivePrimaryServiceCategory(
  items: Pick<InvoiceItemInput, "description" | "service_category" | "unit_rate">[]
): PrimaryServiceFilter {
  const active = items.filter(
    (i) => i.description.trim().length > 0 || i.unit_rate > 0
  );
  const source = active.length > 0 ? active : items;
  const unique = new Set(source.map((i) => i.service_category));
  if (unique.size === 0) return "other";
  if (unique.size === 1) return Array.from(unique)[0];
  return "mixed";
}

export function buildUpiPaymentUri({
  upiId,
  payeeName,
  amount,
  invoiceNumber,
}: {
  upiId: string;
  payeeName: string;
  amount: number;
  invoiceNumber: string;
}): string | null {
  const pa = upiId.trim();
  if (!pa || !pa.includes("@")) return null;
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const pn = (payeeName.trim() || "Merchant").slice(0, 50);
  const tn = `Invoice ${invoiceNumber.trim() || "Payment"}`.slice(0, 60);
  const am = amount.toFixed(2);

  return `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(
    pn
  )}&am=${am}&cu=INR&tn=${encodeURIComponent(tn)}`;
}

export function buildWhatsAppSummary(
  invoice: InvoiceRecord,
  items: InvoiceItemInput[],
  profile: BillingProfile
): string {
  const brand = profile.brand_name.trim() || "Billing Team";
  const currency = getInvoiceCurrency(invoice);
  const fmt = (val: number) => formatInvoiceMoney(val, currency);
  const lines = [
    `*${invoice.doc_type} ${invoice.invoice_number}* — ${brand}`,
    `Client: ${invoice.client_name || "Client"}`,
  ];

  if (invoice.project_title.trim()) {
    lines.push(`Project: ${invoice.project_title.trim()}`);
  }
  if (invoice.start_date || invoice.delivery_date) {
    lines.push(
      `Timeline: ${formatInvoiceDate(invoice.start_date)} → ${formatInvoiceDate(
        invoice.delivery_date
      )} (${DELIVERY_STATUS_LABELS[invoice.delivery_status]})`
    );
  }

  const validItems = items.filter((i) => i.description.trim() || i.line_total > 0);
  if (validItems.length > 0) {
    lines.push("", "*Services:*");
    validItems.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.description || "Service"} (${item.quantity} × ${fmt(
          item.unit_rate
        )}) = ${fmt(item.line_total)}`
      );
    });
  }

  lines.push(
    "",
    `Total Amount: *${fmt(invoice.total_amount)}*`,
    `Advance / Paid: ${fmt(invoice.advance_amount)}`,
    `Balance Due: *${fmt(invoice.balance_due)}* (${PAYMENT_STATUS_LABELS[invoice.payment_status]})`
  );

  if (profile.upi_id.trim() && invoice.balance_due > 0) {
    lines.push(`UPI ID: ${profile.upi_id.trim()}`);
  }

  return lines.join("\n");
}

export interface MonthlyBreakdownRow {
  monthKey: string;
  monthLabel: string;
  invoiceCount: number;
  totalBilled: number;
  collectedAmount: number;
  balanceDue: number;
  mixedBilled: number;
  byCategory: Record<ServiceCategory, number>;
}

export function computeMonthlySalesBreakdown(
  invoices: InvoiceRecord[]
): MonthlyBreakdownRow[] {
  const buckets = new Map<string, MonthlyBreakdownRow>();

  for (const inv of invoices) {
    const key =
      inv.issue_date && inv.issue_date.length >= 7
        ? inv.issue_date.slice(0, 7)
        : "unknown";

    let row = buckets.get(key);
    if (!row) {
      const labelDate =
        key !== "unknown" ? new Date(`${key}-01T00:00:00`) : null;
      const monthLabel =
        labelDate && !Number.isNaN(labelDate.getTime())
          ? labelDate.toLocaleDateString("en-US", {
              month: "short",
              year: "numeric",
            })
          : "Other";

      row = {
        monthKey: key,
        monthLabel,
        invoiceCount: 0,
        totalBilled: 0,
        collectedAmount: 0,
        balanceDue: 0,
        mixedBilled: 0,
        byCategory: {
          video_editing: 0,
          web_menu: 0,
          qr_nfc: 0,
          branding: 0,
          other: 0,
        },
      };
      buckets.set(key, row);
    }

    const total = Number(inv.total_amount || 0);
    const collected =
      inv.payment_status === "paid"
        ? total
        : Math.min(total, Number(inv.advance_amount || 0));
    const due = Math.max(0, total - collected);

    row.invoiceCount += 1;
    row.totalBilled += total;
    row.collectedAmount += collected;
    row.balanceDue += due;
    if (inv.primary_service_category === "mixed") {
      row.mixedBilled += total;
    }

    const items = inv.items ?? [];
    if (items.length > 0) {
      const itemsSum = items.reduce(
        (s, i) => s + computeLineTotal(i.quantity, i.unit_rate),
        0
      );
      for (const item of items) {
        const line = computeLineTotal(item.quantity, item.unit_rate);
        const share = itemsSum > 0 ? (line / itemsSum) * total : 0;
        const cat = item.service_category || "other";
        row.byCategory[cat] = (row.byCategory[cat] || 0) + share;
      }
    } else if (
      inv.primary_service_category &&
      inv.primary_service_category !== "mixed"
    ) {
      row.byCategory[inv.primary_service_category] += total;
    } else {
      row.byCategory.other += total;
    }
  }

  return Array.from(buckets.values())
    .map((r) => ({
      ...r,
      totalBilled: Math.round(r.totalBilled * 100) / 100,
      collectedAmount: Math.round(r.collectedAmount * 100) / 100,
      balanceDue: Math.round(r.balanceDue * 100) / 100,
      mixedBilled: Math.round(r.mixedBilled * 100) / 100,
      byCategory: {
        video_editing: Math.round(r.byCategory.video_editing * 100) / 100,
        web_menu: Math.round(r.byCategory.web_menu * 100) / 100,
        qr_nfc: Math.round(r.byCategory.qr_nfc * 100) / 100,
        branding: Math.round(r.byCategory.branding * 100) / 100,
        other: Math.round(r.byCategory.other * 100) / 100,
      },
    }))
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}

export function computeServicePendingSummary(invoices: InvoiceRecord[]) {
  const summary: Record<
    PrimaryServiceFilter,
    {
      activeCount: number;
      pendingBalance: number;
      totalCount: number;
      nextDeliveryDate: string | null;
    }
  > = {
    video_editing: { activeCount: 0, pendingBalance: 0, totalCount: 0, nextDeliveryDate: null },
    web_menu: { activeCount: 0, pendingBalance: 0, totalCount: 0, nextDeliveryDate: null },
    qr_nfc: { activeCount: 0, pendingBalance: 0, totalCount: 0, nextDeliveryDate: null },
    branding: { activeCount: 0, pendingBalance: 0, totalCount: 0, nextDeliveryDate: null },
    mixed: { activeCount: 0, pendingBalance: 0, totalCount: 0, nextDeliveryDate: null },
    other: { activeCount: 0, pendingBalance: 0, totalCount: 0, nextDeliveryDate: null },
  };

  for (const inv of invoices) {
    const cat =
      inv.primary_service_category ||
      derivePrimaryServiceCategory(inv.items ?? []);
    const bucket = summary[cat] ?? summary.other;
    bucket.totalCount += 1;
    const isPending =
      inv.delivery_status !== "completed" || Number(inv.balance_due || 0) > 0;
    if (isPending) {
      bucket.activeCount += 1;
      bucket.pendingBalance += Number(inv.balance_due || 0);
      const delDate = inv.delivery_date || inv.due_date || "";
      if (
        delDate &&
        (!bucket.nextDeliveryDate || delDate < bucket.nextDeliveryDate)
      ) {
        bucket.nextDeliveryDate = delDate;
      }
    }
  }

  return summary;
}

export function formatInr(amount: number, withSymbol = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(safe);
  return withSymbol ? `₹${formatted}` : formatted;
}

export function formatInvoiceMoney(
  amount: number,
  currency: string = "INR",
  withSymbol = true
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const code = currency.toUpperCase();
  if (code === "INR") {
    return formatInr(safe, withSymbol);
  }
  const locale = code === "GBP" ? "en-GB" : "en-US";
  const formatted = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
  }).format(safe);
  if (!withSymbol) return formatted;
  if (code === "LKR") return `LKR ${formatted}`;
  if (code === "USD") return `$${formatted}`;
  if (code === "EUR") return `€${formatted}`;
  if (code === "GBP") return `£${formatted}`;
  return `${code} ${formatted}`;
}

export function formatInvoiceDate(isoDate: string): string {
  if (!isoDate) return "—";
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
