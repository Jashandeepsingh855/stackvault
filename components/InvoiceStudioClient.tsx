"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  Printer,
  Plus,
  Trash2,
  Loader2,
  AlertTriangle,
  Building2,
  FileSpreadsheet,
  ListChecks,
  CheckCircle2,
  MessageSquare,
  Copy,
  Pencil,
  Save,
  Download,
  FilePlus2,
} from "lucide-react";
import {
  EMPTY_BILLING_PROFILE,
  INVOICE_CURRENCY_OPTIONS,
  PAYMENT_STATUS_LABELS,
  QUICK_SERVICE_PRESETS,
  buildWhatsAppSummary,
  computeInvoiceTotals,
  computeLineTotal,
  computePaymentSummary,
  createEmptyInvoice,
  derivePrimaryServiceCategory,
  formatInvoiceMoney,
  generateInvoiceNumber,
  getInvoiceCurrency,
  inferServiceCategory,
  mergeBillingProfile,
  withInvoiceMetaSnapshot,
  type BillingProfile,
  type InvoiceCurrencyCode,
  type InvoiceDocType,
  type InvoiceItemInput,
  type InvoiceRecord,
  type PaymentStatus,
} from "@/lib/billing";
import {
  loadBillingProfile,
  loadInvoiceById,
  saveBillingProfile,
  saveInvoice,
} from "@/lib/billing-store";
import { useEditorialReveal } from "@/lib/useEditorialReveal";
import { TEMPLATE_LIST, getInvoiceTemplate } from "./billing/templates/registry";
import { useInvoicePdfDownload } from "./billing/useInvoicePdfDownload";
import { AppShell } from "./AppShell";
import { LogoUploader } from "./LogoUploader";
import { useToast } from "./ToastProvider";

interface InvoiceStudioClientProps {
  userId: string;
  userEmail: string;
  editId?: string;
  initialViewMode?: "edit" | "invoice";
  initialInvoiceNumber: string;
}

type EditorTab = "client" | "items" | "brand";
type UpiQrMode = "balance" | "half_advance" | "custom";

const ACCENT_PRESETS = ["#1D63ED", "#212224", "#C2410C", "#0F766E", "#D9C096"] as const;

export function InvoiceStudioClient({
  userId,
  userEmail,
  editId,
  initialViewMode = "edit",
  initialInvoiceNumber,
}: InvoiceStudioClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { showToast } = useToast();
  const { downloadingKey, downloadInvoicePdf, pdfHostNode } =
    useInvoicePdfDownload();
  const [activeTab, setActiveTab] = useState<EditorTab>("client");
  const [viewMode, setViewMode] = useState<"edit" | "invoice">(initialViewMode);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingBrand, setSavingBrand] = useState(false);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("supabase");

  const [profile, setProfile] = useState<BillingProfile>(EMPTY_BILLING_PROFILE);
  const [invoice, setInvoice] = useState<InvoiceRecord>(() =>
    createEmptyInvoice(EMPTY_BILLING_PROFILE, initialInvoiceNumber)
  );
  const [items, setItems] = useState<InvoiceItemInput[]>(
    () =>
      createEmptyInvoice(EMPTY_BILLING_PROFILE, initialInvoiceNumber).items ??
      []
  );
  const [upiQrMode, setUpiQrMode] = useState<UpiQrMode>("balance");
  const [customUpiAmount, setCustomUpiAmount] = useState<number>(0);

  useEditorialReveal(containerRef, `${viewMode}-${activeTab}-${loading}`);

  useEffect(() => {
    let active = true;
    void (async () => {
      const profRes = await loadBillingProfile(userId);
      if (!active) return;
      setProfile(profRes.profile);
      setStorageMode(profRes.source);

      if (editId) {
        const invRes = await loadInvoiceById(userId, editId);
        if (!active) return;
        if (invRes.invoice) {
          setInvoice(invRes.invoice);
          setItems(
            invRes.invoice.items && invRes.invoice.items.length > 0
              ? invRes.invoice.items
              : createEmptyInvoice(profRes.profile, initialInvoiceNumber).items!
          );
          setProfile(
            mergeBillingProfile(profRes.profile, invRes.invoice.brand_snapshot)
          );
          setStorageMode(invRes.source);
        }
      } else {
        const fresh = createEmptyInvoice(profRes.profile, initialInvoiceNumber);
        setInvoice(fresh);
        setItems(fresh.items ?? []);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [userId, editId, initialInvoiceNumber]);

  const computedItems = useMemo(
    () =>
      items.map((item, idx) => ({
        ...item,
        sort_order: idx,
        line_total: computeLineTotal(item.quantity, item.unit_rate),
      })),
    [items]
  );

  const totals = useMemo(
    () =>
      computeInvoiceTotals(
        computedItems,
        invoice.gst_enabled,
        invoice.gst_rate,
        invoice.discount_amount
      ),
    [computedItems, invoice.gst_enabled, invoice.gst_rate, invoice.discount_amount]
  );

  const paymentSummary = useMemo(
    () =>
      computePaymentSummary(
        totals.total_amount,
        invoice.advance_amount,
        invoice.payment_status
      ),
    [totals.total_amount, invoice.advance_amount, invoice.payment_status]
  );

  const primaryCategory = useMemo(
    () => derivePrimaryServiceCategory(computedItems),
    [computedItems]
  );

  const activeCurrency = getInvoiceCurrency(invoice);
  const currencySymbol =
    INVOICE_CURRENCY_OPTIONS.find((c) => c.code === activeCurrency)?.symbol.trim() ||
    activeCurrency;

  const liveInvoice: InvoiceRecord = useMemo(
    () => ({
      ...invoice,
      ...totals,
      ...paymentSummary,
      status: paymentSummary.payment_status,
      primary_service_category: primaryCategory,
      brand_snapshot: withInvoiceMetaSnapshot(invoice, profile),
      items: computedItems,
    }),
    [invoice, totals, paymentSummary, primaryCategory, profile, computedItems]
  );

  const activeUpiQrAmount = useMemo(() => {
    if (liveInvoice.balance_due <= 0) return 0;
    if (upiQrMode === "half_advance") {
      return Math.round(liveInvoice.total_amount * 0.5 * 100) / 100;
    }
    if (upiQrMode === "custom") {
      return Math.max(0, customUpiAmount);
    }
    return liveInvoice.balance_due;
  }, [liveInvoice.balance_due, liveInvoice.total_amount, upiQrMode, customUpiAmount]);

  const templateDef = getInvoiceTemplate(invoice.template_id);
  const TemplateComponent = templateDef.Component;

  function addPresetItem(preset: (typeof QUICK_SERVICE_PRESETS)[number]) {
    setItems((prev) => {
      const emptyOnly =
        prev.length === 1 && !prev[0].description.trim() && prev[0].unit_rate === 0;
      const next: InvoiceItemInput = {
        sort_order: emptyOnly ? 0 : prev.length,
        description: preset.description,
        service_category: preset.category,
        quantity: preset.quantity,
        unit_rate: preset.unit_rate,
        line_total: computeLineTotal(preset.quantity, preset.unit_rate),
        metadata_json: preset.subDescription
          ? { sub_description: preset.subDescription }
          : {},
      };
      return emptyOnly ? [next] : [...prev, next];
    });
  }

  function updateItem(idx: number, patch: Partial<InvoiceItemInput>) {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  function removeItem(idx: number) {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  function handlePaymentStatusChange(next: PaymentStatus) {
    setInvoice((prev) => {
      if (next === "paid") {
        return {
          ...prev,
          payment_status: "paid",
          advance_amount: totals.total_amount,
        };
      }
      if (next === "unpaid") {
        return { ...prev, payment_status: "unpaid", advance_amount: 0 };
      }
      return { ...prev, payment_status: next };
    });
  }

  async function handleCopyWhatsApp() {
    const text = buildWhatsAppSummary(liveInvoice, computedItems, profile);
    try {
      await navigator.clipboard.writeText(text);
      showToast("WhatsApp invoice summary copied!");
    } catch {
      showToast("Could not copy to clipboard.", "error");
    }
  }

  function handleOpenWhatsApp() {
    const text = buildWhatsAppSummary(liveInvoice, computedItems, profile);
    const digits = invoice.client_phone.replace(/[^\d]/g, "");
    const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
    window.open(`${base}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  async function handleSaveBrandProfile() {
    setSavingBrand(true);
    try {
      const res = await saveBillingProfile(userId, profile);
      setProfile(res.profile);
      setStorageMode(res.source);
      showToast(
        res.source === "supabase"
          ? "Brand & payment profile saved to cloud."
          : "Brand profile saved locally."
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save brand profile.",
        "error"
      );
    } finally {
      setSavingBrand(false);
    }
  }

  async function handleGenerateBill() {
    if (!invoice.client_name.trim()) {
      showToast("Client name is required.", "error");
      setViewMode("edit");
      setActiveTab("client");
      return;
    }
    if (computedItems.every((i) => !i.description.trim())) {
      showToast("Add at least one service description.", "error");
      setViewMode("edit");
      setActiveTab("items");
      return;
    }

    const assignedNumber = invoice.invoice_number.trim() || generateInvoiceNumber();
    const toSave: InvoiceRecord = {
      ...liveInvoice,
      invoice_number: assignedNumber,
    };

    setSaving(true);
    try {
      const res = await saveInvoice(userId, toSave, computedItems);
      setInvoice(res.invoice);
      setStorageMode(res.source);
      setViewMode("invoice");
      if (res.invoice.id) {
        router.replace(`/bills/new?id=${res.invoice.id}&view=invoice`);
      }
      showToast(
        res.source === "supabase"
          ? `Bill ${res.invoice.invoice_number} generated & saved!`
          : `Bill ${res.invoice.invoice_number} saved locally!`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to generate bill.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell userEmail={userEmail}>
      <div
        ref={containerRef}
        className="space-y-5 pb-8 print:p-0 print:m-0 print:space-y-0"
      >
        {/* Top Studio Toolbar */}
        <div
          data-reveal-hero
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#E6E8E7] print:hidden"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#6A6D6B]">
              <Link href="/bills" className="hover:text-[#151617] font-medium">
                3-Page UPI Invoices
              </Link>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="text-[#151617] font-bold font-mono">
                {invoice.id ? invoice.invoice_number : "New Invoice"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#151617] tracking-[-0.03em]">
                {viewMode === "invoice"
                  ? `Generated Bill — ${liveInvoice.invoice_number}`
                  : "Invoice & Billing Studio"}
              </h1>
              <span className="px-3 py-1 rounded-full bg-[#F5E0C0] text-[11px] font-bold text-[#151617]">
                {PAYMENT_STATUS_LABELS[liveInvoice.payment_status]}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            {invoice.id && (
              <Link
                href="/bills/new"
                className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Blank</span>
              </Link>
            )}

            {viewMode === "invoice" ? (
              <button
                type="button"
                onClick={() => setViewMode("edit")}
                className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Details</span>
              </button>
            ) : (
              <select
                aria-label="Select invoice template"
                value={invoice.template_id}
                onChange={(e) =>
                  setInvoice((prev) => ({ ...prev, template_id: e.target.value }))
                }
                className="col-span-2 sm:col-span-1 px-3.5 py-2 rounded-full bg-white border border-[#E6E8E7] text-xs font-semibold text-[#151617] focus:border-[#151617] focus:outline-none"
              >
                {TEMPLATE_LIST.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    Template: {tpl.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => void handleCopyWhatsApp()}
              className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleOpenWhatsApp}
              className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Send WhatsApp</span>
            </button>

            <button
              type="button"
              disabled={Boolean(downloadingKey)}
              onClick={() =>
                downloadInvoicePdf({
                  invoice: liveInvoice,
                  items: computedItems,
                  profile,
                  upiQrAmount: activeUpiQrAmount,
                })
              }
              className="tr-btn-press justify-center px-4 py-2 rounded-full bg-[#D6E2FA] hover:bg-[#BDD1F6] disabled:opacity-60 text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {downloadingKey ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{downloadingKey ? "Preparing PDF..." : "Download PDF"}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="tr-btn-press justify-center px-3.5 py-2 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleGenerateBill()}
              className="tr-btn-press col-span-2 sm:col-span-1 justify-center px-5 py-2.5 sm:py-2 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
              )}
              <span>
                {saving
                  ? "Generating..."
                  : invoice.id
                  ? "Update & View Bill"
                  : "Generate Bill"}
              </span>
            </button>
          </div>
        </div>

        {storageMode === "local" && (
          <div className="rounded-2xl border border-[#ECD0A6] bg-[#F5E0C0]/60 p-3 flex items-start gap-2.5 text-xs text-[#151617] print:hidden">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Local fallback active — run{" "}
              <code className="font-mono font-bold">
                supabase-billing-setup.sql
              </code>{" "}
              in Supabase SQL Editor to store billing profiles &amp; invoices in
              the cloud.
            </span>
          </div>
        )}

        {loading ? (
          <div className="py-20 flex items-center justify-center gap-2 text-xs text-[#6A6D6B]">
            <Loader2 className="w-4 h-4 animate-spin text-[#151617]" aria-hidden="true" />
            <span>Loading billing studio...</span>
          </div>
        ) : (
          <>
            {/* Editor Form Panel */}
            {viewMode === "edit" && (
              <div
                data-reveal-hero
                className="bg-white rounded-[28px] border border-[#E6E8E7] overflow-hidden print:hidden shadow-[0_14px_40px_-24px_rgba(21,22,23,0.1)]"
              >
                <div className="border-b border-[#E6E8E7] p-3 flex flex-wrap gap-1.5 bg-[#EAECEB]/75">
                  {(
                    [
                      { id: "client", label: "1. Invoice & Client", icon: FileSpreadsheet },
                      { id: "items", label: "2. Services, Tax & UPI QR", icon: ListChecks },
                      { id: "brand", label: "3. Brand & Payment", icon: Building2 },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? "bg-[#212224] text-white shadow-xs"
                            : "bg-white/75 text-[#6A6D6B] hover:text-[#151617] hover:bg-white"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="p-5 sm:p-6">
                  {activeTab === "client" && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Document Type
                        </label>
                        <select
                          value={invoice.doc_type}
                          onChange={(e) =>
                            setInvoice((p) => ({
                              ...p,
                              doc_type: e.target.value as InvoiceDocType,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs font-semibold text-[#151617]"
                        >
                          <option value="INVOICE">INVOICE</option>
                          <option value="ESTIMATE">ESTIMATE</option>
                          <option value="RECEIPT">RECEIPT</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Invoice Number (Auto if blank)
                        </label>
                        <input
                          type="text"
                          value={invoice.invoice_number}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, invoice_number: e.target.value }))
                          }
                          placeholder="INV-2026-001"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none font-mono text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Status
                        </label>
                        <select
                          value={liveInvoice.payment_status}
                          onChange={(e) =>
                            handlePaymentStatusChange(e.target.value as PaymentStatus)
                          }
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs font-semibold text-[#151617]"
                        >
                          {Object.entries(PAYMENT_STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Issue Date
                        </label>
                        <input
                          type="date"
                          value={invoice.issue_date}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, issue_date: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Due Date
                        </label>
                        <input
                          type="date"
                          value={invoice.due_date}
                          onChange={(e) =>
                            setInvoice((p) => ({
                              ...p,
                              due_date: e.target.value,
                              delivery_date: p.id ? p.delivery_date : e.target.value,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Currency
                        </label>
                        <select
                          value={activeCurrency}
                          onChange={(e) =>
                            setInvoice((p) => ({
                              ...p,
                              currency: e.target.value as InvoiceCurrencyCode,
                            }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs font-semibold text-[#151617]"
                        >
                          {INVOICE_CURRENCY_OPTIONS.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Payment Terms
                        </label>
                        <input
                          type="text"
                          list="invoice-payment-terms-presets"
                          value={invoice.payment_terms ?? "Net 14 Days"}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, payment_terms: e.target.value }))
                          }
                          placeholder="Net 14 Days"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                        />
                        <datalist id="invoice-payment-terms-presets">
                          <option value="Net 14 Days" />
                          <option value="Net 7 Days" />
                          <option value="Net 30 Days" />
                          <option value="Due on Receipt" />
                          <option value="50% Advance / 50% Final" />
                        </datalist>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Cover Subtitle / Project Title
                        </label>
                        <input
                          type="text"
                          value={invoice.project_title}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, project_title: e.target.value }))
                          }
                          placeholder="Project Billing & Summary"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Client Name *
                        </label>
                        <input
                          type="text"
                          value={invoice.client_name}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, client_name: e.target.value }))
                          }
                          placeholder="e.g. Sharma Sweets & Cafe"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Client Phone (WhatsApp)
                        </label>
                        <input
                          type="text"
                          value={invoice.client_phone}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, client_phone: e.target.value }))
                          }
                          placeholder="+91 98765 00000"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Client Email
                        </label>
                        <input
                          type="email"
                          value={invoice.client_email}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, client_email: e.target.value }))
                          }
                          placeholder="client@business.com"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Client Address
                        </label>
                        <input
                          type="text"
                          value={invoice.client_address}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, client_address: e.target.value }))
                          }
                          placeholder="City, State"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Client GSTIN (Optional)
                        </label>
                        <input
                          type="text"
                          value={invoice.client_gstin}
                          onChange={(e) =>
                            setInvoice((p) => ({
                              ...p,
                              client_gstin: e.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="Optional GSTIN"
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none font-mono text-xs text-[#151617]"
                        />
                      </div>
                    </div>
                  )}

                  {activeTab === "items" && (
                    <div className="space-y-4">
                      {/* Quick Presets */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-[#6A6D6B] mr-1">
                          Quick Add:
                        </span>
                        {QUICK_SERVICE_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => addPresetItem(preset)}
                            className="px-3 py-1 rounded-full bg-[#F5E0C0]/60 hover:bg-[#F5E0C0] text-[#151617] text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      {/* Line Item Rows */}
                      <div className="space-y-2.5">
                        {computedItems.map((item, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-12 gap-2 items-end sm:items-center p-3 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7]"
                          >
                            <div className="col-span-12 sm:col-span-6 space-y-1.5">
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) => {
                                  const description = e.target.value;
                                  updateItem(idx, {
                                    description,
                                    service_category: inferServiceCategory(
                                      description,
                                      item.service_category
                                    ),
                                  });
                                }}
                                placeholder="Item title (e.g. Website Design & Development)"
                                className="w-full px-3 py-2 rounded-xl border border-[#E6E8E7] bg-white text-xs font-semibold text-[#151617]"
                              />
                              <input
                                type="text"
                                value={item.metadata_json?.sub_description ?? ""}
                                onChange={(e) =>
                                  updateItem(idx, {
                                    metadata_json: {
                                      ...(item.metadata_json ?? {}),
                                      sub_description: e.target.value,
                                    },
                                  })
                                }
                                placeholder="Short deliverable details (optional subtitle under title)"
                                className="w-full px-3 py-1.5 rounded-xl border border-[#E6E8E7] bg-white/80 text-[11px] text-[#6A6D6B] focus:bg-white focus:text-[#151617] focus:outline-none"
                              />
                            </div>

                            <div className="col-span-3 sm:col-span-1">
                              <span className="sm:hidden block text-[10px] font-semibold text-[#6A6D6B] mb-0.5">
                                Qty
                              </span>
                              <input
                                type="number"
                                min={0}
                                step="1"
                                aria-label="Quantity"
                                value={item.quantity}
                                onChange={(e) =>
                                  updateItem(idx, {
                                    quantity: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full px-2 py-2 rounded-xl border border-[#E6E8E7] bg-white font-mono text-xs text-center text-[#151617]"
                              />
                            </div>

                            <div className="col-span-5 sm:col-span-2">
                              <span className="sm:hidden block text-[10px] font-semibold text-[#6A6D6B] mb-0.5">
                                Rate ({currencySymbol})
                              </span>
                              <input
                                type="number"
                                min={0}
                                step="1"
                                aria-label={`Unit rate ${activeCurrency}`}
                                value={item.unit_rate}
                                onChange={(e) =>
                                  updateItem(idx, {
                                    unit_rate: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-full px-2.5 py-2 rounded-xl border border-[#E6E8E7] bg-white font-mono text-xs text-right text-[#151617]"
                              />
                            </div>

                            <div className="col-span-3 sm:col-span-2 text-right font-mono text-xs font-bold text-[#151617] py-2 sm:py-0 whitespace-nowrap">
                              {formatInvoiceMoney(item.line_total, activeCurrency)}
                            </div>

                            <div className="col-span-1 text-right py-1.5 sm:py-0">
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                aria-label="Remove line item"
                                className="p-1 text-[#6A6D6B] hover:text-[#DC2626] rounded cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => [
                              ...prev,
                              {
                                sort_order: prev.length,
                                description: "",
                                service_category: "video_editing",
                                quantity: 1,
                                unit_rate: 0,
                                line_total: 0,
                              },
                            ])
                          }
                          className="px-3.5 py-1.5 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-xs font-semibold text-[#151617] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Add Line Item</span>
                        </button>

                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={invoice.gst_enabled}
                              onChange={(e) =>
                                setInvoice((p) => ({
                                  ...p,
                                  gst_enabled: e.target.checked,
                                }))
                              }
                              className="rounded border-[#E6E8E7]"
                            />
                            <span className="font-semibold text-[#151617]">
                              Apply Tax / GST
                            </span>
                          </label>

                          {invoice.gst_enabled && (
                            <div className="flex items-center gap-2">
                              <select
                                aria-label="Tax Label"
                                value={invoice.tax_label ?? "Tax"}
                                onChange={(e) =>
                                  setInvoice((p) => ({
                                    ...p,
                                    tax_label: e.target.value,
                                  }))
                                }
                                className="px-2.5 py-1 rounded-full border border-[#E6E8E7] bg-white text-xs font-semibold text-[#151617]"
                              >
                                <option value="Tax">Tax</option>
                                <option value="GST">GST</option>
                                <option value="VAT">VAT</option>
                              </select>
                              <span className="text-[#6A6D6B]">%</span>
                              <input
                                type="number"
                                min={0}
                                max={28}
                                aria-label="Tax Rate Percent"
                                value={invoice.gst_rate}
                                onChange={(e) =>
                                  setInvoice((p) => ({
                                    ...p,
                                    gst_rate: Number(e.target.value) || 0,
                                  }))
                                }
                                className="w-16 px-2 py-1 rounded-full border border-[#E6E8E7] font-mono text-xs text-center"
                              />
                            </div>
                          )}

                          <div className="flex items-center gap-1.5">
                            <span className="text-[#6A6D6B]">Discount ({currencySymbol})</span>
                            <input
                              type="number"
                              min={0}
                              value={invoice.discount_amount}
                              onChange={(e) =>
                                setInvoice((p) => ({
                                  ...p,
                                  discount_amount: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-24 px-2.5 py-1 rounded-full border border-[#E6E8E7] font-mono text-xs text-right"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Advance Paid, Payment Status & Dynamic UPI QR Target */}
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-4 rounded-[24px] bg-[#EAECEB]">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-[#151617]">
                            Advance / Paid ({currencySymbol})
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={invoice.advance_amount}
                            onChange={(e) =>
                              setInvoice((p) => ({
                                ...p,
                                advance_amount: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-2xl border border-[#E6E8E7] bg-white font-mono text-xs text-[#151617]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-[#151617]">
                            Payment Status
                          </label>
                          <select
                            value={liveInvoice.payment_status}
                            onChange={(e) =>
                              handlePaymentStatusChange(e.target.value as PaymentStatus)
                            }
                            className="w-full px-3 py-2 rounded-2xl border border-[#E6E8E7] bg-white text-xs font-semibold text-[#151617]"
                          >
                            {Object.entries(PAYMENT_STATUS_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-[#151617]">
                            UPI Payment QR Amount
                          </label>
                          <select
                            value={upiQrMode}
                            onChange={(e) => setUpiQrMode(e.target.value as UpiQrMode)}
                            className="w-full px-3 py-2 rounded-2xl border border-[#E6E8E7] bg-white text-xs font-semibold text-[#151617]"
                          >
                            <option value="balance">
                              Balance Due ({formatInvoiceMoney(liveInvoice.balance_due, activeCurrency)})
                            </option>
                            <option value="half_advance">
                              50% Advance ({formatInvoiceMoney(liveInvoice.total_amount * 0.5, activeCurrency)})
                            </option>
                            <option value="custom">Custom Request</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          {upiQrMode === "custom" ? (
                            <>
                              <label className="block text-[11px] font-semibold text-[#151617]">
                                Custom UPI QR ({currencySymbol})
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={customUpiAmount}
                                onChange={(e) =>
                                  setCustomUpiAmount(Number(e.target.value) || 0)
                                }
                                className="w-full px-3 py-2 rounded-2xl border border-[#E6E8E7] bg-white font-mono text-xs"
                              />
                            </>
                          ) : (
                            <>
                              <span className="block text-[11px] font-semibold text-[#151617]">
                                Remaining Balance Due
                              </span>
                              <div className="px-3 py-2 rounded-2xl bg-[#D6E2FA] font-mono text-xs font-bold text-[#151617]">
                                {formatInvoiceMoney(liveInvoice.balance_due, activeCurrency)}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Extra Invoice Notes (Optional)
                        </label>
                        <input
                          type="text"
                          value={invoice.notes}
                          onChange={(e) =>
                            setInvoice((p) => ({ ...p, notes: e.target.value }))
                          }
                          placeholder="e.g. All deliverables shared digitally via Google Drive."
                          className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                        />
                      </div>
                    </div>
                  )}

                  {activeTab === "brand" && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Your Brand / Studio Name
                          </label>
                          <input
                            type="text"
                            value={profile.brand_name}
                            onChange={(e) =>
                              setProfile((p) => ({ ...p, brand_name: e.target.value }))
                            }
                            placeholder="e.g. heyvybe"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs text-[#151617]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Logo Subtitle
                          </label>
                          <input
                            type="text"
                            value={profile.studio_subtitle ?? "STUDIO"}
                            onChange={(e) =>
                              setProfile((p) => ({
                                ...p,
                                studio_subtitle: e.target.value,
                              }))
                            }
                            placeholder="STUDIO"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs uppercase text-[#151617]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Cover Description / Tagline
                          </label>
                          <input
                            type="text"
                            value={profile.tagline}
                            onChange={(e) =>
                              setProfile((p) => ({ ...p, tagline: e.target.value }))
                            }
                            placeholder="Creative Studio for Digital, Design & Media."
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs text-[#151617]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Accent Highlight Color
                          </label>
                          <div className="flex items-center gap-2">
                            {ACCENT_PRESETS.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  setProfile((p) => ({ ...p, accent_color: hex }))
                                }
                                className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                                  profile.accent_color.toUpperCase() === hex
                                    ? "border-[#151617] scale-110"
                                    : "border-[#E6E8E7]"
                                }`}
                                style={{ backgroundColor: hex }}
                                aria-label={`Select accent ${hex}`}
                              />
                            ))}
                            <input
                              type="color"
                              aria-label="Custom invoice accent color"
                              value={profile.accent_color || "#212224"}
                              onChange={(e) =>
                                setProfile((p) => ({
                                  ...p,
                                  accent_color: e.target.value,
                                }))
                              }
                              className="w-8 h-8 rounded-full border border-[#E6E8E7] cursor-pointer p-0.5"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Studio Logo (Uploaded to Supabase Storage)
                        </label>
                        <LogoUploader
                          value={profile.logo_url}
                          onChange={(url) =>
                            setProfile((p) => ({ ...p, logo_url: url }))
                          }
                          userId={userId}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Contact Email
                          </label>
                          <input
                            type="email"
                            value={profile.contact_email}
                            onChange={(e) =>
                              setProfile((p) => ({
                                ...p,
                                contact_email: e.target.value,
                              }))
                            }
                            placeholder="hello@yourstudio.com"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Phone
                          </label>
                          <input
                            type="text"
                            value={profile.phone}
                            onChange={(e) =>
                              setProfile((p) => ({ ...p, phone: e.target.value }))
                            }
                            placeholder="+91 98765 43210"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Instagram / Handle
                          </label>
                          <input
                            type="text"
                            value={profile.social_handle ?? ""}
                            onChange={(e) =>
                              setProfile((p) => ({
                                ...p,
                                social_handle: e.target.value,
                              }))
                            }
                            placeholder="@yourstudio"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            UPI ID (Optional QR)
                          </label>
                          <input
                            type="text"
                            value={profile.upi_id}
                            onChange={(e) =>
                              setProfile((p) => ({ ...p, upi_id: e.target.value }))
                            }
                            placeholder="studio@upi"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Bank Name
                          </label>
                          <input
                            type="text"
                            value={profile.bank_name}
                            onChange={(e) =>
                              setProfile((p) => ({ ...p, bank_name: e.target.value }))
                            }
                            placeholder="Sampath Bank"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Account Holder Name
                          </label>
                          <input
                            type="text"
                            value={profile.account_name ?? ""}
                            onChange={(e) =>
                              setProfile((p) => ({ ...p, account_name: e.target.value }))
                            }
                            placeholder="Studio Account Name"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Account Number
                          </label>
                          <input
                            type="text"
                            value={profile.account_number}
                            onChange={(e) =>
                              setProfile((p) => ({
                                ...p,
                                account_number: e.target.value,
                              }))
                            }
                            placeholder="1234 5678 9012"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            IFSC / Swift (Optional)
                          </label>
                          <input
                            type="text"
                            value={profile.ifsc}
                            onChange={(e) =>
                              setProfile((p) => ({ ...p, ifsc: e.target.value }))
                            }
                            placeholder="SBIN0000000"
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] font-mono text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Cover Pillars (comma separated)
                          </label>
                          <input
                            type="text"
                            value={profile.cover_pillars.join(", ")}
                            onChange={(e) =>
                              setProfile((p) => ({
                                ...p,
                                cover_pillars: e.target.value
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#151617]">
                            Default Terms (one per line)
                          </label>
                          <textarea
                            rows={3}
                            value={profile.default_terms.join("\n")}
                            onChange={(e) =>
                              setProfile((p) => ({
                                ...p,
                                default_terms: e.target.value.split("\n"),
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-xs"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#151617]">
                          Back Panel Service Tiles (6 tiles)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {profile.service_tiles.slice(0, 6).map((tile, idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-2 p-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4]"
                            >
                              <select
                                value={tile.icon}
                                onChange={(e) =>
                                  setProfile((p) => ({
                                    ...p,
                                    service_tiles: p.service_tiles.map((t, i) =>
                                      i === idx ? { ...t, icon: e.target.value } : t
                                    ),
                                  }))
                                }
                                className="px-2.5 py-1.5 rounded-xl border border-[#E6E8E7] bg-white text-[11px]"
                              >
                                <option value="video">Video</option>
                                <option value="code">Web</option>
                                <option value="utensils">Menu</option>
                                <option value="qr">QR/NFC</option>
                                <option value="layers">Brand</option>
                                <option value="megaphone">Social</option>
                                <option value="sparkles">Custom</option>
                              </select>
                              <input
                                type="text"
                                value={tile.label}
                                onChange={(e) =>
                                  setProfile((p) => ({
                                    ...p,
                                    service_tiles: p.service_tiles.map((t, i) =>
                                      i === idx ? { ...t, label: e.target.value } : t
                                    ),
                                  }))
                                }
                                className="flex-1 px-2.5 py-1.5 rounded-xl border border-[#E6E8E7] bg-white text-xs min-w-0"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={savingBrand}
                          onClick={() => void handleSaveBrandProfile()}
                          className="tr-btn-press px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {savingBrand ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Save className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
                          )}
                          <span>Save Brand Profile for Future Invoices</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Live Tri-Fold Preview Stage inside Elevated Stone Sheet */}
            <div
              data-reveal-section
              className="bg-[#EAECEB] rounded-[30px] p-4 sm:p-6 space-y-3 print:bg-white print:p-0 print:rounded-none print:space-y-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6A6D6B] print:hidden">
                <span>
                  Live Preview —{" "}
                  <strong className="text-[#151617]">{templateDef.name}</strong>
                </span>
                <span className="font-mono text-[11px]">
                  Print / Save PDF exports 3 separate portrait A4 pages
                </span>
              </div>
              <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
                <TemplateComponent
                  invoice={liveInvoice}
                  items={computedItems}
                  profile={profile}
                  upiQrAmount={activeUpiQrAmount}
                />
              </div>
            </div>
          </>
        )}
      </div>
      {pdfHostNode}
    </AppShell>
  );
}
