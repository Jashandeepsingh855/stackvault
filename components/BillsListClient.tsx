"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Receipt,
  IndianRupee,
  CheckCircle2,
  FilePlus2,
  Search,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Loader2,
  Copy,
  BarChart3,
  Eye,
  X,
  MessageSquare,
  ClipboardCheck,
  Pencil,
  UserPlus,
  QrCode,
  Wallet,
  Download,
  Settings,
  RotateCcw,
} from "lucide-react";
import {
  DELIVERY_STATUS_LABELS,
  EMPTY_BILLING_PROFILE,
  PAYMENT_STATUS_LABELS,
  PRIMARY_CATEGORY_LABELS,
  buildUpiPaymentUri,
  buildWhatsAppSummary,
  computeMonthlySalesBreakdown,
  computePaymentSummary,
  computeServicePendingSummary,
  formatInr,
  formatInvoiceMoney,
  formatInvoiceDate,
  getInvoiceCurrency,
  mergeBillingProfile,
  type BillingProfile,
  type DeliveryStatus,
  type InvoiceRecord,
  type PaymentStatus,
  type PrimaryServiceFilter,
} from "@/lib/billing";
import {
  deleteInvoiceById,
  loadBillingProfile,
  loadInvoices,
  saveBillingProfile,
  updateInvoiceTracking,
} from "@/lib/billing-store";
import { useEditorialReveal } from "@/lib/useEditorialReveal";
import { AppShell } from "./AppShell";
import { QrCodePreview } from "./QrCodePreview";
import { useInvoicePdfDownload } from "./billing/useInvoicePdfDownload";
import {
  TrackerAddJobDrawer,
  type ExistingClientPreset,
} from "./TrackerAddJobDrawer";
import { useToast } from "./ToastProvider";

export type BillsViewMode = "invoices" | "tracker" | "sales";

interface BillsListClientProps {
  userId: string;
  userEmail: string;
  mode?: BillsViewMode;
  initialCategory?: PrimaryServiceFilter;
}

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  draft: "bg-[#EAECEB] text-[#6A6D6B] border-[#E6E8E7]",
  unpaid: "bg-white text-[#151617] border-[#E6E8E7]",
  advance_paid: "bg-[#F5E0C0] text-[#151617] border-[#ECD0A6]",
  paid: "bg-[#D6E2FA] text-[#151617] border-[#BDD1F6]",
  overdue: "bg-rose-50 text-[#DC2626] border-rose-200",
};

const DELIVERY_STYLES: Record<DeliveryStatus, string> = {
  pending: "bg-[#F5E0C0]/60 text-[#151617] border-[#ECD0A6]",
  in_progress: "bg-[#D6E2FA]/70 text-[#151617] border-[#BDD1F6]",
  delivered: "bg-[#212224] text-white border-[#212224]",
  completed: "bg-[#EAECEB] text-[#151617] border-[#D6D8D7]",
};

export function BillsListClient({
  userId,
  userEmail,
  mode = "tracker",
  initialCategory,
}: BillsListClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const { downloadingKey, downloadInvoicePdf, pdfHostNode } =
    useInvoicePdfDownload();
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [brandProfile, setBrandProfile] = useState<BillingProfile>(
    EMPTY_BILLING_PROFILE
  );
  const [loading, setLoading] = useState(true);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("supabase");

  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<"all" | PaymentStatus>("all");
  const [deliveryFilter, setDeliveryFilter] = useState<"all" | DeliveryStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | PrimaryServiceFilter>(
    initialCategory ?? "all"
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [upiModalId, setUpiModalId] = useState<string | null>(null);
  const [quickUpiInput, setQuickUpiInput] = useState("");
  const [savingUpi, setSavingUpi] = useState(false);
  const [drawerInvoice, setDrawerInvoice] = useState<
    InvoiceRecord | null | undefined
  >(undefined);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [invRes, profRes] = await Promise.all([
        loadInvoices(userId),
        loadBillingProfile(userId),
      ]);
      if (!active) return;
      setInvoices(invRes.invoices);
      setBrandProfile(profRes.profile);
      setQuickUpiInput(profRes.profile.upi_id || "");
      setStorageMode(invRes.source);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const upiModalInvoice = useMemo(
    () => invoices.find((i) => i.id === upiModalId) ?? null,
    [invoices, upiModalId]
  );

  const existingClients = useMemo<ExistingClientPreset[]>(() => {
    const map = new Map<string, ExistingClientPreset>();
    for (const inv of invoices) {
      const name = inv.client_name.trim();
      if (!name) continue;
      const key = `${name.toLowerCase()}::${inv.client_phone.trim()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          client_name: name,
          client_phone: inv.client_phone,
          client_email: inv.client_email,
          client_address: inv.client_address,
          client_gstin: inv.client_gstin,
          linked_card_slug: inv.linked_card_slug,
        });
      }
    }
    return Array.from(map.values());
  }, [invoices]);

  useEffect(() => {
    if (!upiModalId && drawerInvoice === undefined) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUpiModalId(null);
        setDrawerInvoice(undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [upiModalId, drawerInvoice]);

  const stats = useMemo(() => {
    const totalCount = invoices.length;
    const totalBilled = invoices.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const collectedAmount = invoices.reduce(
      (s, i) =>
        s +
        (i.payment_status === "paid"
          ? Number(i.total_amount || 0)
          : Number(i.advance_amount || 0)),
      0
    );
    const balanceDue = Math.max(0, totalBilled - collectedAmount);
    return { totalCount, totalBilled, collectedAmount, balanceDue };
  }, [invoices]);

  const monthlyBreakdown = useMemo(
    () => computeMonthlySalesBreakdown(invoices),
    [invoices]
  );

  const servicePending = useMemo(
    () => computeServicePendingSummary(invoices),
    [invoices]
  );

  const hasActiveFilters =
    Boolean(search.trim()) ||
    paymentFilter !== "all" ||
    (mode === "tracker" && (deliveryFilter !== "all" || categoryFilter !== "all")) ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  function clearFilters() {
    setSearch("");
    setPaymentFilter("all");
    setDeliveryFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (paymentFilter !== "all" && inv.payment_status !== paymentFilter) return false;
      if (mode === "tracker") {
        if (deliveryFilter !== "all" && inv.delivery_status !== deliveryFilter) {
          return false;
        }
        if (
          categoryFilter !== "all" &&
          inv.primary_service_category !== categoryFilter
        ) {
          return false;
        }
      }

      const refDate =
        mode === "tracker"
          ? inv.delivery_date || inv.start_date || inv.issue_date || ""
          : inv.issue_date || "";
      if (dateFrom && refDate && refDate < dateFrom) return false;
      if (dateTo && refDate && refDate > dateTo) return false;

      if (!q) return true;
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.client_name.toLowerCase().includes(q) ||
        inv.client_phone.toLowerCase().includes(q) ||
        inv.client_email.toLowerCase().includes(q) ||
        inv.linked_card_slug.toLowerCase().includes(q) ||
        inv.project_title.toLowerCase().includes(q)
      );
    });
  }, [
    invoices,
    mode,
    search,
    paymentFilter,
    deliveryFilter,
    categoryFilter,
    dateFrom,
    dateTo,
  ]);

  useEditorialReveal(
    containerRef,
    `${mode}-${loading}-${filtered.length}-${categoryFilter}-${paymentFilter}`
  );

  async function handlePaymentChange(inv: InvoiceRecord, next: PaymentStatus) {
    if (!inv.id) return;
    const nextAdvance =
      next === "paid"
        ? inv.total_amount
        : next === "unpaid" || next === "draft"
        ? 0
        : inv.advance_amount;
    const summary = computePaymentSummary(inv.total_amount, nextAdvance, next);
    const patch = {
      payment_status: next,
      advance_amount: summary.advance_amount,
      balance_due: summary.balance_due,
    };

    setInvoices((prev) =>
      prev.map((i) => (i.id === inv.id ? { ...i, ...patch, status: next } : i))
    );
    await updateInvoiceTracking(userId, inv, patch);
    showToast(`Updated ${inv.invoice_number} payment to ${PAYMENT_STATUS_LABELS[next]}.`);
  }

  async function handleDeliveryChange(inv: InvoiceRecord, next: DeliveryStatus) {
    if (!inv.id) return;
    setInvoices((prev) =>
      prev.map((i) => (i.id === inv.id ? { ...i, delivery_status: next } : i))
    );
    await updateInvoiceTracking(userId, inv, { delivery_status: next });
    showToast(`Updated ${inv.invoice_number} delivery to ${DELIVERY_STATUS_LABELS[next]}.`);
  }

  function getEffectiveProfile(inv: InvoiceRecord): BillingProfile {
    return mergeBillingProfile(brandProfile, inv.brand_snapshot);
  }

  async function handleCopyWhatsApp(inv: InvoiceRecord) {
    const text = buildWhatsAppSummary(
      inv,
      inv.items ?? [],
      getEffectiveProfile(inv)
    );
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied WhatsApp reminder for ${inv.invoice_number}.`);
    } catch {
      showToast("Could not copy to clipboard.", "error");
    }
  }

  async function handleSendWhatsApp(inv: InvoiceRecord) {
    const text = buildWhatsAppSummary(
      inv,
      inv.items ?? [],
      getEffectiveProfile(inv)
    );
    const digits = inv.client_phone.replace(/[^\d]/g, "");
    if (!digits) {
      try {
        await navigator.clipboard.writeText(text);
        showToast("No phone saved — copied WhatsApp message to clipboard.");
      } catch {
        showToast("No client phone saved on this record.", "error");
      }
      return;
    }
    window.open(
      `https://wa.me/${digits}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleQuickSaveUpi() {
    const cleaned = quickUpiInput.trim();
    if (!cleaned.includes("@")) {
      showToast("Enter a valid UPI ID (e.g. name@okaxis).", "error");
      return;
    }
    setSavingUpi(true);
    try {
      const updated = { ...brandProfile, upi_id: cleaned };
      const res = await saveBillingProfile(userId, updated);
      setBrandProfile(res.profile);
      showToast("Saved UPI ID to your billing profile.");
    } finally {
      setSavingUpi(false);
    }
  }

  async function handleDelete(inv: InvoiceRecord) {
    if (!inv.id) return;
    if (!window.confirm(`Delete invoice ${inv.invoice_number} for ${inv.client_name}?`)) {
      return;
    }
    setDeletingId(inv.id);
    try {
      await deleteInvoiceById(userId, inv.id);
      setInvoices((prev) => prev.filter((i) => i.id !== inv.id));
      if (upiModalId === inv.id) setUpiModalId(null);
      showToast(`Deleted ${inv.invoice_number}.`);
    } finally {
      setDeletingId(null);
    }
  }

  const upiModalProfile = upiModalInvoice
    ? getEffectiveProfile(upiModalInvoice)
    : brandProfile;
  const upiModalUri = upiModalInvoice
    ? buildUpiPaymentUri({
        upiId: upiModalProfile.upi_id,
        payeeName: upiModalProfile.brand_name,
        amount: upiModalInvoice.balance_due,
        invoiceNumber: upiModalInvoice.invoice_number,
      })
    : null;

  const headerMeta =
    mode === "invoices"
      ? {
          badge: "3-Page UPI Invoices",
          title: "All client invoices",
          subtitle:
            "Create, browse, edit, and export 3-page A4 PDF bills with dynamic UPI codes.",
        }
      : mode === "sales"
      ? {
          badge: "Jobs & Revenue",
          title: "Monthly sales and services",
          subtitle:
            "Monthly revenue, collected advances, remaining balances, and category breakdown.",
        }
      : {
          badge: "Jobs & Revenue",
          title: "Job and payment tracker",
          subtitle:
            "Track every client order from onboarding and manufacturing dates through UPI balance settlement.",
        };

  return (
    <AppShell
      userEmail={userEmail}
      searchQuery={mode === "sales" ? undefined : search}
      onSearchChange={mode === "sales" ? undefined : setSearch}
    >
      <div ref={containerRef} className="space-y-6 pb-8">
        {/* Top Asymmetric Split Hero + Charcoal Financial Spotlight */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div
            data-reveal-hero
            className="xl:col-span-6 flex flex-col justify-between gap-4 pt-1"
          >
            <div className="space-y-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
                {headerMeta.badge}
              </span>
              <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#151617] tracking-[-0.03em] leading-tight">
                {headerMeta.title}
              </h1>
              <p className="text-sm text-[#6A6D6B] max-w-xl">
                {headerMeta.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {mode === "tracker" && (
                <>
                  <button
                    type="button"
                    onClick={() => setDrawerInvoice(null)}
                    className="tr-btn-press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                    <span>+ Add Client / Job</span>
                  </button>
                  <Link
                    href="/tracker/sales"
                    className="tr-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold"
                  >
                    <BarChart3 className="w-4 h-4 text-[#6A6D6B]" aria-hidden="true" />
                    <span>Monthly Sales &amp; Services</span>
                  </Link>
                  <Link
                    href="/settings"
                    className="tr-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold truncate"
                    title="Configure default UPI ID and brand payment details"
                  >
                    <Settings className="w-4 h-4 shrink-0 text-[#6A6D6B]" aria-hidden="true" />
                    <span className="truncate">
                      {brandProfile.upi_id
                        ? `UPI: ${brandProfile.upi_id}`
                        : "Setup Default UPI"}
                    </span>
                  </Link>
                </>
              )}
              {mode === "sales" && (
                <>
                  <Link
                    href="/bills/new"
                    className="tr-btn-press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold"
                  >
                    <FilePlus2 className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                    <span>New Invoice</span>
                  </Link>
                  <Link
                    href="/tracker"
                    className="tr-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold"
                  >
                    <ClipboardCheck className="w-4 h-4 text-[#6A6D6B]" aria-hidden="true" />
                    <span>Job &amp; Payment Tracker</span>
                  </Link>
                </>
              )}
              {mode === "invoices" && (
                <>
                  <Link
                    href="/bills/new"
                    className="tr-btn-press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold"
                  >
                    <FilePlus2 className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                    <span>New Invoice</span>
                  </Link>
                  <Link
                    href="/tracker"
                    className="tr-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold"
                  >
                    <ClipboardCheck className="w-4 h-4 text-[#6A6D6B]" aria-hidden="true" />
                    <span>Open Job Tracker</span>
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Right Financial Spotlight + Twin Sand & Powder Blue Tiles */}
          <div
            data-reveal-hero
            className="xl:col-span-6 grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-stretch"
          >
            {/* Dark Charcoal Total Billed Card */}
            <div
              data-spotlight-panel
              className="sm:col-span-6 rounded-[28px] bg-gradient-to-br from-[#2B2C2F] via-[#212224] to-[#17181A] text-white p-5 flex flex-col justify-between shadow-[0_24px_48px_-20px_rgba(21,22,23,0.4)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-2xl bg-white text-[#151617] flex items-center justify-center shrink-0">
                  <IndianRupee className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[#D9C096] font-mono text-[11px] font-bold">
                  {stats.totalCount} Bills
                </span>
              </div>

              <div className="my-4 space-y-1">
                <p className="text-xs text-white/65">Total Billed</p>
                <p className="font-mono text-2xl sm:text-3xl font-bold tracking-tight">
                  {formatInr(stats.totalBilled)}
                </p>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center" aria-hidden="true">
                  <span className="w-6 h-6 rounded-full bg-[#D9C096]" />
                  <span className="w-5 h-5 -ml-2 rounded-full bg-[#AE9978]" />
                  <span className="w-4 h-4 -ml-1.5 rounded-full bg-[#7E705A]" />
                </div>
                <span className="text-[11px] text-white/70">
                  Studio Revenue Ledger
                </span>
              </div>
            </div>

            {/* Paired Sand & Powder Blue Financial Tiles (2-col on mobile, stacked beside dark card on sm+) */}
            <div className="sm:col-span-6 grid grid-cols-2 sm:grid-cols-1 sm:grid-rows-2 gap-2.5 sm:gap-3.5">
              <div className="tr-card-lift rounded-[24px] bg-[#F5E0C0] p-4 flex flex-col justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-bold text-[#151617]/75">
                  Collected / Advance
                </span>
                <p className="font-mono text-lg sm:text-2xl font-bold text-[#151617] truncate">
                  {formatInr(stats.collectedAmount)}
                </p>
              </div>

              <div className="tr-card-lift rounded-[24px] bg-[#D6E2FA] p-4 flex flex-col justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-bold text-[#151617]/75">
                  Total Balance Due
                </span>
                <p className="font-mono text-lg sm:text-2xl font-bold text-[#151617] truncate">
                  {formatInr(stats.balanceDue)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {storageMode === "local" && (
          <div className="rounded-2xl border border-[#ECD0A6] bg-[#F5E0C0]/60 p-3.5 flex items-start gap-2.5 text-xs text-[#151617]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Using local browser storage fallback. Run{" "}
              <code className="font-mono font-bold">
                supabase-billing-setup.sql
              </code>{" "}
              in your Supabase SQL Editor to sync invoices to the cloud.
            </span>
          </div>
        )}

        {/* Invoices / Tracker Table + Filter Bar */}
        {mode !== "sales" && (
          <div
            data-reveal-section
            className="bg-white rounded-[28px] border border-[#E6E8E7] overflow-hidden shadow-[0_14px_40px_-24px_rgba(21,22,23,0.12)]"
          >
            <div className="p-4 bg-[#EAECEB]/80 border-b border-[#E6E8E7] grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5">
              <div className="relative sm:col-span-2 lg:flex-1 lg:min-w-[200px] lg:max-w-xs">
                <Search
                  className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    mode === "tracker"
                      ? "Search invoice #, client, slug..."
                      : "Search invoice #, client, project..."
                  }
                  className="w-full pl-9 pr-3.5 py-2 bg-white rounded-full text-xs text-[#151617] placeholder:text-[#6A6D6B] border border-[#E6E8E7] focus:border-[#151617] focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter by payment status"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as "all" | PaymentStatus)}
                className="w-full lg:w-auto px-3.5 py-2 rounded-full border border-[#E6E8E7] bg-white text-xs font-semibold text-[#151617]"
              >
                <option value="all">Payment: All</option>
                <option value="draft">Draft</option>
                <option value="unpaid">Unpaid</option>
                <option value="advance_paid">Advance Paid</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </select>

              {mode === "tracker" && (
                <>
                  <select
                    aria-label="Filter by delivery status"
                    value={deliveryFilter}
                    onChange={(e) =>
                      setDeliveryFilter(e.target.value as "all" | DeliveryStatus)
                    }
                    className="w-full lg:w-auto px-3.5 py-2 rounded-full border border-[#E6E8E7] bg-white text-xs font-semibold text-[#151617]"
                  >
                    <option value="all">Work/Delivery: All</option>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress / Manufacturing</option>
                    <option value="delivered">Delivered</option>
                    <option value="completed">Completed</option>
                  </select>

                  <select
                    aria-label="Filter by service category"
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as "all" | PrimaryServiceFilter)
                    }
                    className="w-full lg:w-auto px-3.5 py-2 rounded-full border border-[#E6E8E7] bg-white text-xs font-semibold text-[#151617]"
                  >
                    <option value="all">Service: All</option>
                    <option value="video_editing">Video Editing</option>
                    <option value="web_menu">Websites &amp; Menus</option>
                    <option value="qr_nfc">QR &amp; NFC Cards</option>
                    <option value="branding">Brand &amp; Print</option>
                    <option value="mixed">Mixed Services</option>
                  </select>
                </>
              )}

              <div className="sm:col-span-2 lg:col-span-1 grid grid-cols-2 sm:flex sm:items-center gap-2 text-xs text-[#6A6D6B]">
                <span className="hidden sm:inline shrink-0 font-semibold">Date:</span>
                <div className="min-w-0">
                  <span className="sm:hidden block text-[10px] font-semibold mb-0.5 pl-1">
                    From Date
                  </span>
                  <input
                    type="date"
                    aria-label="Filter date from"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full min-w-0 px-3 py-1.5 rounded-full border border-[#E6E8E7] bg-white text-xs text-[#151617]"
                  />
                </div>
                <span className="hidden sm:inline">–</span>
                <div className="min-w-0">
                  <span className="sm:hidden block text-[10px] font-semibold mb-0.5 pl-1">
                    To Date
                  </span>
                  <input
                    type="date"
                    aria-label="Filter date to"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full min-w-0 px-3 py-1.5 rounded-full border border-[#E6E8E7] bg-white text-xs text-[#151617]"
                  />
                </div>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="sm:col-span-2 lg:col-span-1 inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-full bg-white hover:bg-[#F4F5F4] border border-[#E6E8E7] text-xs font-semibold text-[#151617] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-[#6A6D6B]">
                <Loader2 className="w-4 h-4 animate-spin text-[#151617]" aria-hidden="true" />
                <span>
                  {mode === "tracker" ? "Loading tracker records..." : "Loading invoices..."}
                </span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-3">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-[#F5E0C0] flex items-center justify-center text-[#151617]">
                  <Receipt className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-heading text-base font-bold text-[#151617]">
                    {invoices.length === 0
                      ? "No invoices saved yet"
                      : "No matching records"}
                  </h2>
                  <p className="text-xs text-[#6A6D6B] max-w-sm mx-auto">
                    {invoices.length === 0
                      ? mode === "tracker"
                        ? "Add a client job here or generate a bill in the Invoice Studio to start tracking payments and deliveries."
                        : "Create your first 3-page PDF invoice in the Invoice Studio."
                      : "Try adjusting or clearing your active search and date filters."}
                  </p>
                </div>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="tr-btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset Filters</span>
                  </button>
                ) : mode === "tracker" ? (
                  <button
                    type="button"
                    onClick={() => setDrawerInvoice(null)}
                    className="tr-btn-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                    <span>+ Add Client / Job</span>
                  </button>
                ) : (
                  <Link
                    href="/bills/new"
                    className="tr-btn-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold"
                  >
                    <FilePlus2 className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                    <span>Create New Invoice</span>
                  </Link>
                )}
              </div>
            ) : mode === "tracker" ? (
              <div className="p-4 sm:p-5 space-y-4 bg-[#EAECEB]/65">
                {filtered.map((inv) => {
                  const validItems = (inv.items ?? []).filter(
                    (i) => i.description.trim() || i.line_total > 0
                  );
                  return (
                    <div
                      key={inv.id}
                      className="tr-card-lift bg-white rounded-[26px] border border-white p-5 space-y-4 shadow-xs"
                    >
                      {/* Header: Client, Invoice #, Badges + Inline Payment & Delivery Dropdowns */}
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 pb-3.5 border-b border-[#E6E8E7]">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#151617]">
                              {inv.invoice_number}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F4] text-[10px] text-[#6A6D6B] font-bold">
                              {inv.doc_type}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
                              {PRIMARY_CATEGORY_LABELS[inv.primary_service_category]}
                            </span>
                            {inv.linked_card_slug && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#D6E2FA]/75 font-mono text-[10px] font-semibold text-[#151617]">
                                /{inv.linked_card_slug}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                            <h3 className="font-heading text-lg font-bold text-[#151617]">
                              {inv.client_name}
                            </h3>
                            {inv.client_phone && (
                              <span className="font-mono text-xs text-[#6A6D6B]">
                                {inv.client_phone}
                              </span>
                            )}
                          </div>
                          {inv.project_title && (
                            <p className="text-xs text-[#6A6D6B]">
                              {inv.project_title}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-1 xs:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto shrink-0">
                          <div className="flex flex-col gap-1 flex-1 sm:flex-none">
                            <span className="text-[11px] font-semibold text-[#6A6D6B]">
                              Payment Status
                            </span>
                            <select
                              aria-label={`Payment status for ${inv.invoice_number}`}
                              value={inv.payment_status}
                              onChange={(e) =>
                                void handlePaymentChange(
                                  inv,
                                  e.target.value as PaymentStatus
                                )
                              }
                              className={`w-full px-3 py-2 sm:py-1.5 rounded-full border text-xs font-semibold cursor-pointer focus:outline-none ${
                                PAYMENT_STYLES[inv.payment_status]
                              }`}
                            >
                              {Object.entries(PAYMENT_STATUS_LABELS).map(([k, lbl]) => (
                                <option key={k} value={k}>
                                  {lbl}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-col gap-1 flex-1 sm:flex-none">
                            <span className="text-[11px] font-semibold text-[#6A6D6B]">
                              Work / Delivery
                            </span>
                            <select
                              aria-label={`Delivery status for ${inv.invoice_number}`}
                              value={inv.delivery_status}
                              onChange={(e) =>
                                void handleDeliveryChange(
                                  inv,
                                  e.target.value as DeliveryStatus
                                )
                              }
                              className={`w-full px-3 py-2 sm:py-1.5 rounded-full border text-xs font-semibold cursor-pointer focus:outline-none ${
                                DELIVERY_STYLES[inv.delivery_status]
                              }`}
                            >
                              {Object.entries(DELIVERY_STATUS_LABELS).map(([k, lbl]) => (
                                <option key={k} value={k}>
                                  {lbl}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      {/* Details Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="p-3.5 rounded-2xl bg-[#F4F5F4] space-y-1">
                          <span className="text-[11px] font-semibold text-[#6A6D6B] block">
                            Dates
                          </span>
                          <p className="text-[#6A6D6B]">
                            Start / Mfg:{" "}
                            <strong className="font-mono text-[#151617]">
                              {formatInvoiceDate(inv.start_date)}
                            </strong>
                          </p>
                          <p className="text-[#6A6D6B]">
                            Delivery / Due:{" "}
                            <strong className="font-mono text-[#151617]">
                              {formatInvoiceDate(inv.delivery_date || inv.due_date)}
                            </strong>
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-3 rounded-2xl bg-[#F5E0C0] space-y-0.5">
                            <span className="text-[10px] font-bold text-[#151617]/75 block">
                              Total / Paid
                            </span>
                            <p className="font-mono text-xs font-bold text-[#151617]">
                              {formatInvoiceMoney(inv.total_amount, getInvoiceCurrency(inv))}
                            </p>
                            <p className="font-mono text-[11px] font-semibold text-[#151617]/80">
                              Paid {formatInvoiceMoney(inv.advance_amount, getInvoiceCurrency(inv))}
                            </p>
                          </div>
                          <div className="p-3 rounded-2xl bg-[#D6E2FA] space-y-0.5">
                            <span className="text-[10px] font-bold text-[#151617]/75 block">
                              Balance Due
                            </span>
                            <p className="font-mono text-sm font-bold text-[#151617]">
                              {inv.balance_due > 0
                                ? formatInvoiceMoney(inv.balance_due, getInvoiceCurrency(inv))
                                : "Settled"}
                            </p>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-[#F4F5F4] space-y-1">
                          <span className="text-[11px] font-semibold text-[#6A6D6B] block">
                            Services ({validItems.length})
                          </span>
                          <p className="text-[#151617] line-clamp-2 font-medium">
                            {validItems.length > 0
                              ? validItems
                                  .map((i) => `${i.description || "Service"} × ${i.quantity}`)
                                  .join(" · ")
                              : "No line items"}
                          </p>
                          {inv.payment_reference && (
                            <p className="font-mono text-[10px] text-[#6A6D6B]">
                              Ref: {inv.payment_reference}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Clear Labeled Action Buttons */}
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleSendWhatsApp(inv)}
                          className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-[#F5E0C0]/65 hover:bg-[#F5E0C0] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopyWhatsApp(inv)}
                          className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0 text-[#6A6D6B]" aria-hidden="true" />
                          <span>Copy Note</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setUpiModalId(inv.id ?? null)}
                          className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-[#D6E2FA]/75 hover:bg-[#D6E2FA] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>UPI QR</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDrawerInvoice(inv)}
                          className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5 shrink-0 text-[#6A6D6B]" aria-hidden="true" />
                          <span>Record Payment / Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(downloadingKey)}
                          onClick={() =>
                            downloadInvoicePdf({
                              invoice: inv,
                              items: inv.items ?? [],
                              profile: getEffectiveProfile(inv),
                            })
                          }
                          className="tr-btn-press justify-center px-4 py-2 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {downloadingKey === (inv.id ?? inv.invoice_number) ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0 text-[#F5E0C0]" aria-hidden="true" />
                          )}
                          <span>
                            {downloadingKey === (inv.id ?? inv.invoice_number)
                              ? "Exporting..."
                              : "Download PDF"}
                          </span>
                        </button>

                        <Link
                          href={`/bills/new?id=${inv.id}&view=invoice`}
                          className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-white hover:bg-[#F4F5F4] border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#6A6D6B]" aria-hidden="true" />
                          <span>3-Page Bill</span>
                        </Link>

                        <button
                          type="button"
                          disabled={deletingId === inv.id}
                          onClick={() => void handleDelete(inv)}
                          className="col-span-2 sm:col-span-1 sm:ml-auto justify-center px-3 py-2 rounded-full text-[#6A6D6B] hover:text-[#DC2626] hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {deletingId === inv.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                {/* Mobile Invoice Cards */}
                <div className="md:hidden divide-y divide-[#E6E8E7]">
                  {filtered.map((inv) => (
                    <div key={inv.id} className="p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/bills/new?id=${inv.id}&view=invoice`}
                            className="font-mono font-bold text-[#151617] hover:underline"
                          >
                            {inv.invoice_number}
                          </Link>
                          <h3 className="font-heading text-sm font-bold text-[#151617] truncate mt-0.5">
                            {inv.client_name}
                          </h3>
                          {inv.project_title && (
                            <p className="text-[11px] text-[#6A6D6B] truncate">
                              {inv.project_title}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 ${
                            PAYMENT_STYLES[inv.payment_status]
                          }`}
                        >
                          {PAYMENT_STATUS_LABELS[inv.payment_status]}
                        </span>
                      </div>

                      <div className="flex items-center justify-between bg-[#F4F5F4] rounded-2xl px-3.5 py-2.5 font-mono">
                        <div>
                          <span className="text-[10px] text-[#6A6D6B] block font-sans">
                            Issued / Due
                          </span>
                          <span className="text-[11px] text-[#151617] font-semibold">
                            {formatInvoiceDate(inv.issue_date)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-[#151617] block">
                            {formatInvoiceMoney(inv.total_amount, getInvoiceCurrency(inv))}
                          </span>
                          <span className="text-[10px] text-[#6A6D6B] font-semibold">
                            Due: {formatInvoiceMoney(inv.balance_due, getInvoiceCurrency(inv))}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={Boolean(downloadingKey)}
                          onClick={() =>
                            downloadInvoicePdf({
                              invoice: inv,
                              items: inv.items ?? [],
                              profile: getEffectiveProfile(inv),
                            })
                          }
                          className="justify-center py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
                          <span>Download PDF</span>
                        </button>
                        <Link
                          href={`/bills/new?id=${inv.id}&view=invoice`}
                          className="justify-center py-2.5 px-3 rounded-full bg-[#F4F5F4] text-[#151617] font-semibold inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View</span>
                        </Link>
                        <Link
                          href={`/bills/new?id=${inv.id}`}
                          className="justify-center py-2.5 px-3 rounded-full bg-[#D6E2FA]/75 text-[#151617] font-semibold inline-flex items-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleCopyWhatsApp(inv)}
                          className="justify-center py-2.5 px-3 rounded-full bg-[#F5E0C0] text-[#151617] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy WA</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === inv.id}
                          onClick={() => void handleDelete(inv)}
                          className="col-span-2 justify-center py-2 px-3 rounded-full bg-white hover:bg-rose-50 border border-[#E6E8E7] text-[#DC2626] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {deletingId === inv.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>Delete Invoice</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Invoice Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F4F5F4] border-b border-[#E6E8E7] text-[#6A6D6B] text-[11px] font-semibold uppercase tracking-wider">
                        <th className="py-3.5 px-5">Invoice #</th>
                        <th className="py-3.5 px-5">Client &amp; Project</th>
                        <th className="py-3.5 px-5">Dates</th>
                        <th className="py-3.5 px-5 text-right">Amount / Due</th>
                        <th className="py-3.5 px-5 text-center">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E8E7] text-xs">
                      {filtered.map((inv) => (
                        <tr
                          key={inv.id}
                          className="hover:bg-[#F4F5F4]/60 transition-colors"
                        >
                          <td className="py-4 px-5">
                            <Link
                              href={`/bills/new?id=${inv.id}&view=invoice`}
                              className="font-mono text-xs font-bold text-[#151617] hover:underline"
                            >
                              {inv.invoice_number}
                            </Link>
                            <div>
                              <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#EAECEB] text-[10px] text-[#6A6D6B] font-bold">
                                {inv.doc_type}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <p className="text-[13px] font-bold text-[#151617]">
                              {inv.client_name}
                            </p>
                            <p className="text-[11px] text-[#6A6D6B] truncate max-w-[240px]">
                              {inv.project_title ||
                                inv.client_phone ||
                                inv.client_email ||
                                "—"}
                            </p>
                          </td>
                          <td className="py-4 px-5 font-mono text-[11px] text-[#151617] whitespace-nowrap">
                            <p>Issued: {formatInvoiceDate(inv.issue_date)}</p>
                            <p className="text-[#6A6D6B]">
                              Due: {formatInvoiceDate(inv.due_date)}
                            </p>
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            <p className="font-mono text-xs font-bold text-[#151617]">
                              {formatInvoiceMoney(inv.total_amount, getInvoiceCurrency(inv))}
                            </p>
                            <p className="text-[10px] text-[#6A6D6B] font-mono">
                              Paid {formatInvoiceMoney(inv.advance_amount, getInvoiceCurrency(inv))} · Due{" "}
                              <strong className="text-[#151617]">
                                {formatInvoiceMoney(inv.balance_due, getInvoiceCurrency(inv))}
                              </strong>
                            </p>
                          </td>
                          <td className="py-4 px-5 text-center">
                            <span
                              className={`inline-block px-3 py-1 rounded-full border text-[11px] font-semibold ${
                                PAYMENT_STYLES[inv.payment_status]
                              }`}
                            >
                              {PAYMENT_STATUS_LABELS[inv.payment_status]}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={Boolean(downloadingKey)}
                                onClick={() =>
                                  downloadInvoicePdf({
                                    invoice: inv,
                                    items: inv.items ?? [],
                                    profile: getEffectiveProfile(inv),
                                  })
                                }
                                className="tr-btn-press px-3 py-1.5 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {downloadingKey === (inv.id ?? inv.invoice_number) ? (
                                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Download className="w-3 h-3 text-[#F5E0C0]" aria-hidden="true" />
                                )}
                                <span>Download PDF</span>
                              </button>
                              <Link
                                href={`/bills/new?id=${inv.id}&view=invoice`}
                                className="px-3 py-1.5 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Eye className="w-3 h-3" aria-hidden="true" />
                                <span>View</span>
                              </Link>
                              <Link
                                href={`/bills/new?id=${inv.id}`}
                                title="Edit Invoice"
                                aria-label={`Edit invoice ${inv.invoice_number}`}
                                className="p-2 rounded-full text-[#6A6D6B] hover:text-[#151617] hover:bg-[#F4F5F4] transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => void handleCopyWhatsApp(inv)}
                                title="Copy WhatsApp Summary"
                                aria-label={`Copy WhatsApp reminder for ${inv.invoice_number}`}
                                className="p-2 rounded-full text-[#6A6D6B] hover:text-[#151617] hover:bg-[#F5E0C0]/60 transition-colors cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === inv.id}
                                onClick={() => void handleDelete(inv)}
                                title="Delete Invoice"
                                aria-label={`Delete invoice ${inv.invoice_number}`}
                                className="p-2 rounded-full text-[#6A6D6B] hover:text-[#DC2626] hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                {deletingId === inv.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* Pending Jobs by Service Category + Monthly Sales Breakdown (/tracker/sales) */}
        {mode === "sales" && (
          <>
            <section
              data-reveal-section
              className="bg-[#EAECEB] rounded-[30px] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-lg font-bold text-[#151617]">
                    Pending Jobs by Service Category
                  </h2>
                  <p className="text-xs text-[#6A6D6B] mt-0.5">
                    Active workload, remaining balances, and next scheduled delivery dates
                  </p>
                </div>
                <Link
                  href="/tracker"
                  className="px-3.5 py-1.5 rounded-full bg-white text-xs font-semibold text-[#151617] hover:bg-[#F4F5F4] transition-colors"
                >
                  View all in Job Tracker →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(
                  [
                    { key: "video_editing", label: "Video Editing", tone: "sand" },
                    { key: "web_menu", label: "Websites & Menus", tone: "blue" },
                    { key: "qr_nfc", label: "QR & NFC Cards", tone: "sand" },
                    { key: "mixed", label: "Mixed Services", tone: "blue" },
                  ] as const
                ).map((cat) => {
                  const row = servicePending[cat.key];
                  return (
                    <Link
                      key={cat.key}
                      href={`/tracker?category=${cat.key}`}
                      className="tr-card-lift p-4 rounded-[24px] bg-white border border-white flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#151617]">
                          {cat.label}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                            cat.tone === "sand"
                              ? "bg-[#F5E0C0] text-[#151617]"
                              : "bg-[#D6E2FA] text-[#151617]"
                          }`}
                        >
                          {row.activeCount} active
                        </span>
                      </div>
                      <p className="font-mono text-base font-bold text-[#151617]">
                        {formatInr(row.pendingBalance)}
                      </p>
                      <p className="text-[11px] text-[#6A6D6B]">
                        Next:{" "}
                        <span className="text-[#151617] font-semibold">
                          {row.nextDeliveryDate
                            ? formatInvoiceDate(row.nextDeliveryDate)
                            : "None scheduled"}
                        </span>
                      </p>
                    </Link>
                  );
                })}
              </div>
            </section>

            <section
              data-reveal-section
              className="bg-white rounded-[28px] border border-[#E6E8E7] overflow-hidden"
            >
              <div className="p-5 border-b border-[#E6E8E7] bg-[#F4F5F4]/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#F5E0C0] text-[#151617] flex items-center justify-center">
                    <BarChart3 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-heading text-base font-bold text-[#151617]">
                      Monthly Sales &amp; Service Breakdown
                    </h2>
                    <p className="text-xs text-[#6A6D6B]">
                      Aggregated automatically from saved invoices and line items
                    </p>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#6A6D6B]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#151617]" aria-hidden="true" />
                  <span>Calculating monthly sales...</span>
                </div>
              ) : monthlyBreakdown.length === 0 ? (
                <div className="p-6 text-xs text-[#6A6D6B] text-center">
                  Monthly sales and per-service earnings will appear here once you
                  generate your first invoice.
                </div>
              ) : (
                <>
                  {/* Mobile Monthly Cards */}
                  <div className="md:hidden divide-y divide-[#E6E8E7]">
                    {monthlyBreakdown.map((m) => (
                      <div key={m.monthKey} className="p-4 space-y-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-heading text-base font-bold text-[#151617]">
                            {m.monthLabel}
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EAECEB] font-mono text-[11px] font-bold text-[#151617]">
                            {m.invoiceCount} orders
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div className="p-2.5 rounded-2xl bg-[#F4F5F4]">
                            <span className="text-[10px] font-semibold text-[#6A6D6B] block">
                              Billed
                            </span>
                            <span className="font-mono font-bold text-[#151617]">
                              {formatInr(m.totalBilled)}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-2xl bg-[#F5E0C0]">
                            <span className="text-[10px] font-semibold text-[#151617]/75 block">
                              Collected
                            </span>
                            <span className="font-mono font-bold text-[#151617]">
                              {formatInr(m.collectedAmount)}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-2xl bg-[#D6E2FA]">
                            <span className="text-[10px] font-semibold text-[#151617]/75 block">
                              Due
                            </span>
                            <span className="font-mono font-bold text-[#151617]">
                              {formatInr(m.balanceDue)}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-[#6A6D6B] font-mono">
                          <div className="flex justify-between gap-2">
                            <span>Video:</span>
                            <strong className="text-[#151617]">
                              {formatInr(m.byCategory.video_editing)}
                            </strong>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>Web/Menu:</span>
                            <strong className="text-[#151617]">
                              {formatInr(m.byCategory.web_menu)}
                            </strong>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>QR/NFC:</span>
                            <strong className="text-[#151617]">
                              {formatInr(m.byCategory.qr_nfc)}
                            </strong>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>Mixed:</span>
                            <strong className="text-[#151617]">
                              {formatInr(m.mixedBilled)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F4F5F4] border-b border-[#E6E8E7] text-[#6A6D6B] text-[11px] font-semibold uppercase tracking-wider">
                          <th className="py-3.5 px-4">Month</th>
                          <th className="py-3.5 px-4 text-center">Orders</th>
                          <th className="py-3.5 px-4 text-right">Total Billed</th>
                          <th className="py-3.5 px-4 text-right">Collected</th>
                          <th className="py-3.5 px-4 text-right">Balance Due</th>
                          <th className="py-3.5 px-4 text-right">Video Editing</th>
                          <th className="py-3.5 px-4 text-right">Websites &amp; Menus</th>
                          <th className="py-3.5 px-4 text-right">QR &amp; NFC</th>
                          <th className="py-3.5 px-4 text-right">Mixed Packages</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E8E7] text-xs font-mono">
                        {monthlyBreakdown.map((m) => (
                          <tr key={m.monthKey} className="hover:bg-[#F4F5F4]/60">
                            <td className="py-3.5 px-4 font-sans font-bold text-[#151617]">
                              {m.monthLabel}
                            </td>
                            <td className="py-3.5 px-4 text-center text-[#6A6D6B]">
                              {m.invoiceCount}
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold text-[#151617]">
                              {formatInr(m.totalBilled)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-[#0F766E]">
                              {formatInr(m.collectedAmount)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-[#151617]">
                              {formatInr(m.balanceDue)}
                            </td>
                            <td className="py-3.5 px-4 text-right text-[#6A6D6B]">
                              {formatInr(m.byCategory.video_editing)}
                            </td>
                            <td className="py-3.5 px-4 text-right text-[#6A6D6B]">
                              {formatInr(m.byCategory.web_menu)}
                            </td>
                            <td className="py-3.5 px-4 text-right text-[#6A6D6B]">
                              {formatInr(m.byCategory.qr_nfc)}
                            </td>
                            <td className="py-3.5 px-4 text-right text-[#6A6D6B]">
                              {formatInr(m.mixedBilled)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>

      {/* Dynamic UPI QR Modal */}
      {mode === "tracker" && upiModalInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#151617]/45 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setUpiModalId(null);
          }}
        >
          <div className="w-full max-w-md bg-[#F4F5F4] rounded-[30px] border border-white shadow-[0_24px_60px_-20px_rgba(21,22,23,0.3)] overflow-hidden">
            <div className="px-5 py-4 bg-white border-b border-[#E6E8E7] flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#6A6D6B]">
                  {upiModalInvoice.invoice_number}
                </p>
                <h2 className="font-heading text-base font-bold text-[#151617]">
                  {upiModalInvoice.client_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUpiModalId(null)}
                aria-label="Close UPI QR modal"
                className="w-9 h-9 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-[#F5E0C0]">
                  <span className="text-[10px] font-bold text-[#151617]/75 block">
                    Total Billed
                  </span>
                  <span className="font-mono text-sm font-bold text-[#151617]">
                    {formatInvoiceMoney(
                      upiModalInvoice.total_amount,
                      getInvoiceCurrency(upiModalInvoice)
                    )}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-[#D6E2FA]">
                  <span className="text-[10px] font-bold text-[#151617]/75 block">
                    Balance Due
                  </span>
                  <span className="font-mono text-sm font-bold text-[#151617]">
                    {formatInvoiceMoney(
                      upiModalInvoice.balance_due,
                      getInvoiceCurrency(upiModalInvoice)
                    )}
                  </span>
                </div>
              </div>

              {upiModalInvoice.balance_due <= 0 ? (
                <div className="p-5 rounded-2xl bg-white border border-[#E6E8E7] text-[#0F766E] font-bold flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  <span>Fully Paid — 0 Balance Due</span>
                </div>
              ) : upiModalUri ? (
                <div className="flex flex-col items-center gap-3 p-5 rounded-[24px] bg-white border border-[#E6E8E7]">
                  <QrCodePreview
                    url={upiModalUri}
                    color="#151617"
                    dotStyle="square"
                    cornerStyle="square"
                    size={190}
                    showLogo={false}
                  />
                  <div className="text-center space-y-1">
                    <p className="font-heading text-sm font-bold text-[#151617]">
                      Scan to Pay{" "}
                      {formatInvoiceMoney(
                        upiModalInvoice.balance_due,
                        getInvoiceCurrency(upiModalInvoice)
                      )}
                    </p>
                    <p className="font-mono text-xs text-[#6A6D6B]">
                      UPI ID: {upiModalProfile.upi_id}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          `${upiModalProfile.upi_id} (Amount: ${formatInvoiceMoney(
                            upiModalInvoice.balance_due,
                            getInvoiceCurrency(upiModalInvoice)
                          )})`
                        );
                        showToast("Copied UPI ID & balance due!");
                      }}
                      className="tr-btn-press px-3.5 py-2 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy UPI &amp; Amount</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSendWhatsApp(upiModalInvoice)}
                      className="tr-btn-press px-3.5 py-2 rounded-full bg-[#212224] hover:bg-[#151617] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
                      <span>Send via WhatsApp</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#F5E0C0]/65 border border-[#ECD0A6] space-y-2.5">
                  <p className="text-[#151617] font-semibold">
                    No UPI ID is saved in your billing profile yet. Enter it
                    below to generate live UPI QRs automatically across all
                    tracker jobs:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickUpiInput}
                      onChange={(e) => setQuickUpiInput(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="flex-1 px-3 py-2 rounded-full border border-[#E6E8E7] bg-white font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={savingUpi}
                      onClick={() => void handleQuickSaveUpi()}
                      className="px-4 py-2 rounded-full bg-[#212224] hover:bg-[#151617] text-white font-semibold cursor-pointer"
                    >
                      {savingUpi ? "Saving..." : "Save UPI"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unified Add / Edit / Record Payment Drawer */}
      {mode === "tracker" && drawerInvoice !== undefined && (
        <TrackerAddJobDrawer
          key={drawerInvoice?.id ?? "new-job"}
          userId={userId}
          brandProfile={brandProfile}
          existingClients={existingClients}
          editingInvoice={drawerInvoice}
          onClose={() => setDrawerInvoice(undefined)}
          onSaved={(saved, source, isEdit) => {
            setInvoices((prev) =>
              isEdit
                ? prev.map((i) => (i.id === saved.id ? saved : i))
                : [saved, ...prev]
            );
            setStorageMode(source);
            setDrawerInvoice(undefined);
          }}
        />
      )}
      {pdfHostNode}
    </AppShell>
  );
}
