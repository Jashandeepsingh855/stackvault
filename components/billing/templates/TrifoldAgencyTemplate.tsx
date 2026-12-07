"use client";

import {
  Video,
  Code2,
  Utensils,
  QrCode,
  Layers,
  Megaphone,
  Sparkles,
  Mail,
  Phone,
  Globe,
  Wallet,
  FileText,
  Clapperboard,
  CheckCircle2,
} from "lucide-react";
import {
  DELIVERY_STATUS_LABELS,
  buildUpiPaymentUri,
  formatInvoiceDate,
  formatInvoiceMoney,
  getInvoiceCurrency,
  getInvoiceTaxLabel,
} from "@/lib/billing";
import { QrCodePreview } from "@/components/QrCodePreview";
import type { InvoiceTemplateProps } from "./types";

function ServiceIcon({ name, pdfMode = false }: { name: string; pdfMode?: boolean }) {
  const cls = `${pdfMode ? "w-6 h-6" : "w-4 h-4 print:w-6 print:h-6"} text-slate-900`;
  switch (name) {
    case "video":
      return <Video className={cls} />;
    case "code":
      return <Code2 className={cls} />;
    case "utensils":
      return <Utensils className={cls} />;
    case "qr":
      return <QrCode className={cls} />;
    case "layers":
      return <Layers className={cls} />;
    case "megaphone":
      return <Megaphone className={cls} />;
    default:
      return <Sparkles className={cls} />;
  }
}

function BrandLockup({
  brandName,
  tagline,
  logoUrl,
  accentColor,
  dark = false,
  pdfMode = false,
}: {
  brandName: string;
  tagline: string;
  logoUrl: string | null;
  accentColor: string;
  dark?: boolean;
  pdfMode?: boolean;
}) {
  const displayName = brandName.trim() || "Your Brand";
  const displayTagline = tagline.trim() || "CREATIVE STUDIO";

  return (
    <div className={`flex items-center ${pdfMode ? "gap-3" : "gap-2 print:gap-3"} min-w-0`}>
      {logoUrl && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={logoUrl}
          alt={displayName}
          crossOrigin={logoUrl.startsWith("http") ? "anonymous" : undefined}
          className={`${pdfMode ? "w-10 h-10" : "w-7 h-7 print:w-10 print:h-10"} rounded-md object-contain shrink-0 ${
            dark ? "bg-white/95 p-0.5" : "bg-white border border-slate-200 p-0.5"
          }`}
        />
      )}
      <div className="min-w-0">
        <div
          className={`font-heading ${pdfMode ? "text-xl" : "text-[15px] print:text-xl"} font-bold leading-none tracking-tight flex items-center gap-0.5 truncate ${
            dark ? "text-white" : "text-slate-900"
          }`}
        >
          <span className="truncate">{displayName}</span>
          <span style={{ color: accentColor }}>/</span>
        </div>
        <p
          className={`${pdfMode ? "text-[10px]" : "text-[8px] print:text-[10px]"} font-semibold uppercase tracking-[0.2em] mt-1 truncate ${
            dark ? "text-slate-400" : "text-slate-500"
          }`}
        >
          {displayTagline}
        </p>
      </div>
    </div>
  );
}

export function TrifoldAgencyTemplate({
  invoice,
  items,
  profile,
  upiQrAmount,
  pdfMode = false,
}: InvoiceTemplateProps) {
  const accent = profile.accent_color || "#D4F408";
  const currency = getInvoiceCurrency(invoice);
  const taxLabel = getInvoiceTaxLabel(invoice);
  const docLabel =
    invoice.doc_type === "ESTIMATE"
      ? "Estimate"
      : invoice.doc_type === "RECEIPT"
      ? "Receipt"
      : "Invoice";

  const pillars =
    profile.cover_pillars.length > 0
      ? profile.cover_pillars
      : ["Strategy", "Design", "Video", "Web"];
  const tiles = profile.service_tiles.slice(0, 6);
  const terms = profile.default_terms.filter((t) => t.trim().length > 0);

  const activePayAmount =
    upiQrAmount !== undefined ? upiQrAmount : invoice.balance_due;
  const upiUri = buildUpiPaymentUri({
    upiId: profile.upi_id,
    payeeName: profile.brand_name,
    amount: activePayAmount,
    invoiceNumber: invoice.invoice_number,
  });

  return (
    <div
      id={pdfMode ? undefined : "invoice-print-sheet"}
      className={
        pdfMode
          ? "w-[794px] bg-white block"
          : "w-full lg:min-w-[900px] bg-white shadow-lg rounded-xl overflow-hidden border border-slate-200 grid grid-cols-1 lg:grid-cols-12 print:block print:shadow-none print:border-0 print:rounded-none print:min-w-0 print:w-full print:overflow-visible"
      }
    >
      {/* PAGE 1 / PANEL 1: FRONT COVER */}
      <section
        className={`invoice-print-page bg-[#171A20] text-white flex flex-col justify-between relative overflow-hidden ${
          pdfMode ? "w-[794px] min-h-[1123px] p-14" : "lg:col-span-3 p-6 sm:p-5 print:p-14"
        }`}
      >
        <div
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          className={`absolute rounded-full opacity-90 pointer-events-none ${
            pdfMode
              ? "-right-20 bottom-40 w-64 h-64"
              : "-right-12 bottom-24 print:-right-20 print:bottom-40 w-32 h-32 print:w-64 print:h-64"
          }`}
          style={{ backgroundColor: accent }}
        />

        <div className="relative z-10 flex items-start justify-between gap-2">
          <BrandLockup
            brandName={profile.brand_name}
            tagline={profile.tagline}
            logoUrl={profile.logo_url}
            accentColor={accent}
            dark
            pdfMode={pdfMode}
          />
          <ul
            className={`text-right text-slate-300 font-medium shrink-0 ${
              pdfMode
                ? "text-xs space-y-1.5"
                : "text-[9px] print:text-xs space-y-0.5 print:space-y-1.5"
            }`}
          >
            {pillars.slice(0, 5).map((pillar, i) => (
              <li key={i}>{pillar}</li>
            ))}
          </ul>
        </div>

        <div className={`relative z-10 ${pdfMode ? "py-12 space-y-6" : "py-6 print:py-12 space-y-4 print:space-y-6"}`}>
          <div className="space-y-1">
            <h2
              className={`font-heading font-bold leading-[1.06] tracking-tight text-white ${
                pdfMode ? "text-6xl" : "text-[28px] print:text-6xl"
              }`}
            >
              Project
              <span className="block italic" style={{ color: accent }}>
                {docLabel}
              </span>
            </h2>
            <div
              className={`rounded-full ${
                pdfMode ? "w-16 h-1 mt-4" : "w-9 print:w-16 h-[3px] print:h-1 mt-2 print:mt-4"
              }`}
              style={{ backgroundColor: accent }}
            />
          </div>
          <p className={`text-slate-300 leading-relaxed max-w-md ${pdfMode ? "text-base" : "text-xs print:text-base"}`}>
            {invoice.project_title.trim()
              ? `Prepared for ${invoice.project_title.trim()}.`
              : "A detailed billing summary for your project."}
          </p>

          <div
            className={`rounded-xl border border-white/15 bg-[#22262F] flex items-center max-w-sm ${
              pdfMode ? "p-5 gap-4" : "p-3 print:p-5 gap-2.5 print:gap-4"
            }`}
          >
            <div
              className={`rounded-lg flex items-center justify-center text-slate-950 shrink-0 ${
                pdfMode ? "w-12 h-12" : "w-8 h-8 print:w-12 print:h-12"
              }`}
              style={{ backgroundColor: accent }}
            >
              <Clapperboard className={pdfMode ? "w-6 h-6" : "w-4 h-4 print:w-6 print:h-6"} />
            </div>
            <div className="min-w-0">
              <p className={`font-bold uppercase tracking-wider text-white truncate ${pdfMode ? "text-sm" : "text-[10px] print:text-sm"}`}>
                {invoice.invoice_number || "INV-DRAFT"}
              </p>
              <p className={`text-slate-400 truncate ${pdfMode ? "text-xs" : "text-[10px] print:text-xs"}`}>
                {formatInvoiceDate(invoice.issue_date)}
              </p>
            </div>
          </div>
        </div>

        <div className={`relative z-10 border-t border-white/10 flex items-center justify-between gap-2 ${pdfMode ? "pt-6" : "pt-4 print:pt-6"}`}>
          <p className={`uppercase tracking-[0.2em] text-slate-400 leading-relaxed ${pdfMode ? "text-xs" : "text-[8px] print:text-xs"}`}>
            Creative Solutions
            <br />
            For Brands &amp; Businesses
          </p>
          <span
            className={`rounded-full shrink-0 ${pdfMode ? "w-12 h-1" : "w-7 print:w-12 h-[2px] print:h-1"}`}
            style={{ backgroundColor: accent }}
          />
        </div>
      </section>

      {/* PAGE 2 / PANEL 2: MAIN INVOICE SHEET */}
      <section
        className={`invoice-print-page bg-[#F7F7F5] text-slate-900 flex flex-col justify-between ${
          pdfMode
            ? "w-[794px] min-h-[1123px] p-12 border-0"
            : "lg:col-span-6 p-4 sm:p-6 print:p-12 border-y lg:border-y-0 lg:border-x border-slate-200/80 print:border-0"
        }`}
      >
        <div className={pdfMode ? "space-y-6" : "space-y-4 print:space-y-6"}>
          {/* Header */}
          <div className={`flex items-center justify-between gap-4 border-b border-slate-200 ${pdfMode ? "pb-5" : "pb-3.5 print:pb-5"}`}>
            <BrandLockup
              brandName={profile.brand_name}
              tagline={profile.tagline}
              logoUrl={profile.logo_url}
              accentColor={accent}
              pdfMode={pdfMode}
            />
            <div className="text-right shrink-0">
              <p className={`font-heading font-bold tracking-[0.18em] text-slate-900 uppercase leading-none ${pdfMode ? "text-2xl" : "text-base print:text-2xl"}`}>
                {invoice.doc_type}
              </p>
              <span
                className={`inline-block mt-1.5 rounded font-mono font-bold text-slate-950 ${
                  pdfMode ? "px-3.5 py-1 text-xs" : "px-2.5 py-0.5 print:px-3.5 print:py-1 text-[10px] print:text-xs"
                }`}
                style={{ backgroundColor: accent }}
              >
                # {invoice.invoice_number || "DRAFT"}
              </span>
            </div>
          </div>

          {/* Client & Dates */}
          <div className={`grid ${pdfMode ? "grid-cols-12 gap-6" : "grid-cols-1 sm:grid-cols-12 gap-4 print:grid-cols-12 print:gap-6"} items-start`}>
            <div className={`${pdfMode ? "col-span-6 space-y-1.5" : "sm:col-span-6 space-y-1 print:col-span-6 print:space-y-1.5"}`}>
              <span
                className={`inline-block rounded-full font-bold text-slate-950 ${
                  pdfMode ? "px-3 py-1 text-xs" : "px-2 py-0.5 print:px-3 print:py-1 text-[10px] print:text-xs"
                }`}
                style={{ backgroundColor: accent }}
              >
                Billed To
              </span>
              <p className={`font-heading font-bold text-slate-900 pt-0.5 ${pdfMode ? "text-lg" : "text-sm print:text-lg"}`}>
                {invoice.client_name.trim() || "Client Name"}
              </p>
              <div className={`text-slate-600 space-y-0.5 leading-snug ${pdfMode ? "text-xs" : "text-[11px] print:text-xs"}`}>
                {invoice.client_email && <p>{invoice.client_email}</p>}
                {invoice.client_phone && <p>{invoice.client_phone}</p>}
                {invoice.client_address && <p>{invoice.client_address}</p>}
                {invoice.client_gstin && (
                  <p className={`font-mono ${pdfMode ? "text-xs" : "text-[10px] print:text-xs"}`}>
                    GSTIN: {invoice.client_gstin}
                  </p>
                )}
              </div>
            </div>

            <div className={`${pdfMode ? "col-span-6 border-l border-slate-300 pl-6 space-y-1.5 text-xs" : "sm:col-span-6 border-t sm:border-t-0 sm:border-l border-slate-300 pt-3 sm:pt-0 sm:pl-4 print:col-span-6 print:border-t-0 print:border-l print:pt-0 print:pl-6 space-y-1 print:space-y-1.5 text-[11px] print:text-xs"}`}>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Issue Date</span>
                <span className="font-semibold text-slate-900">
                  {formatInvoiceDate(invoice.issue_date)}
                </span>
              </div>
              {invoice.due_date && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Due Date</span>
                  <span className="font-semibold text-slate-900">
                    {formatInvoiceDate(invoice.due_date)}
                  </span>
                </div>
              )}
              {(invoice.start_date || invoice.delivery_date) && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Schedule</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {formatInvoiceDate(invoice.start_date)} →{" "}
                    {formatInvoiceDate(invoice.delivery_date)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Work Status</span>
                <span className="font-semibold text-slate-900 text-right">
                  {DELIVERY_STATUS_LABELS[invoice.delivery_status]}
                </span>
              </div>
              {invoice.project_title && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Project</span>
                  <span className={`font-semibold text-slate-900 text-right truncate ${pdfMode ? "max-w-[220px]" : "max-w-[140px] print:max-w-[220px]"}`}>
                    {invoice.project_title}
                  </span>
                </div>
              )}
              {invoice.linked_card_slug && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Card Slug</span>
                  <span className={`font-mono font-semibold text-slate-800 ${pdfMode ? "text-xs" : "text-[10px] print:text-xs"}`}>
                    /{invoice.linked_card_slug}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`bg-[#23272F] text-white font-semibold ${pdfMode ? "text-xs" : "text-[10px] print:text-xs"}`}>
                  <th className={`rounded-l-md ${pdfMode ? "py-3 px-3.5 w-10" : "py-2 px-2.5 print:py-3 print:px-3.5 w-8 print:w-10"}`}>
                    #
                  </th>
                  <th className={pdfMode ? "py-3 px-3.5" : "py-2 px-2.5 print:py-3 print:px-3.5"}>
                    Description
                  </th>
                  <th className={`text-center ${pdfMode ? "py-3 px-3 w-14" : "py-2 px-2 print:py-3 print:px-3 w-10 print:w-14"}`}>
                    Qty
                  </th>
                  <th className={`text-right ${pdfMode ? "py-3 px-3.5 w-28" : "py-2 px-2.5 print:py-3 print:px-3.5 w-20 print:w-28"}`}>
                    Rate ({currency})
                  </th>
                  <th className={`text-right rounded-r-md ${pdfMode ? "py-3 px-3.5 w-32" : "py-2 px-2.5 print:py-3 print:px-3.5 w-24 print:w-32"}`}>
                    Amount ({currency})
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y divide-slate-200 ${pdfMode ? "text-sm" : "text-[11px] print:text-sm"}`}>
                {items.map((item, idx) => (
                  <tr key={idx} className="align-top">
                    <td className={`font-mono text-slate-500 ${pdfMode ? "py-3 px-3.5" : "py-2 px-2.5 print:py-3 print:px-3.5"}`}>
                      {String(idx + 1).padStart(2, "0")}
                    </td>
                    <td className={`font-medium text-slate-900 ${pdfMode ? "py-3 px-3.5" : "py-2 px-2.5 print:py-3 print:px-3.5"}`}>
                      {item.description.trim() || "Service description"}
                    </td>
                    <td className={`text-center font-mono text-slate-700 ${pdfMode ? "py-3 px-3" : "py-2 px-2 print:py-3 print:px-3"}`}>
                      {item.quantity}
                    </td>
                    <td className={`text-right font-mono text-slate-700 ${pdfMode ? "py-3 px-3.5" : "py-2 px-2.5 print:py-3 print:px-3.5"}`}>
                      {formatInvoiceMoney(item.unit_rate, currency, false)}
                    </td>
                    <td className={`text-right font-mono font-semibold text-slate-900 ${pdfMode ? "py-3 px-3.5" : "py-2 px-2.5 print:py-3 print:px-3.5"}`}>
                      {formatInvoiceMoney(item.line_total, currency, false)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals + Advance & Balance Due */}
          <div className={`flex flex-col items-end pt-1 ${pdfMode ? "space-y-1.5 text-sm" : "space-y-1 print:space-y-1.5 text-xs print:text-sm"}`}>
            <div className={`${pdfMode ? "w-72" : "w-full sm:w-60 print:w-72"} flex items-center justify-between text-slate-600`}>
              <span>Subtotal</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatInvoiceMoney(invoice.subtotal, currency)}
              </span>
            </div>
            {invoice.discount_amount > 0 && (
              <div className={`${pdfMode ? "w-72" : "w-full sm:w-60 print:w-72"} flex items-center justify-between text-slate-600`}>
                <span>Discount</span>
                <span className="font-mono font-semibold text-emerald-700">
                  −{formatInvoiceMoney(invoice.discount_amount, currency)}
                </span>
              </div>
            )}
            {invoice.gst_enabled && (
              <div className={`${pdfMode ? "w-72" : "w-full sm:w-60 print:w-72"} flex items-center justify-between text-slate-600`}>
                <span>{taxLabel} ({invoice.gst_rate}%)</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatInvoiceMoney(invoice.tax_amount, currency)}
                </span>
              </div>
            )}
            <div className="mt-1 flex items-center rounded-md overflow-hidden shadow-xs">
              <span className={`bg-[#1F242D] text-white font-heading font-bold ${pdfMode ? "px-5 py-2 text-sm" : "px-3.5 py-1.5 print:px-5 print:py-2 text-xs print:text-sm"}`}>
                Total Amount
              </span>
              <span
                className={`font-mono font-bold text-slate-950 ${pdfMode ? "px-5 py-2 text-lg" : "px-3.5 py-1.5 print:px-5 print:py-2 text-sm print:text-lg"}`}
                style={{ backgroundColor: accent }}
              >
                {formatInvoiceMoney(invoice.total_amount, currency)}
              </span>
            </div>

            {(invoice.advance_amount > 0 || invoice.balance_due < invoice.total_amount) && (
              <div className={`${pdfMode ? "w-72 text-xs" : "w-full sm:w-60 print:w-72 text-[11px] print:text-xs"} pt-1.5 space-y-1`}>
                <div className="flex items-center justify-between text-emerald-700 font-medium">
                  <span>Advance / Paid</span>
                  <span className="font-mono font-semibold">
                    −{formatInvoiceMoney(invoice.advance_amount, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-900 font-bold border-t border-slate-300 pt-1">
                  <span>Balance Due</span>
                  <span className="font-mono">
                    {formatInvoiceMoney(invoice.balance_due, currency)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Payment Details (with Dynamic UPI QR) + Terms + Footer Contacts */}
        <div className={`pt-4 mt-4 border-t border-slate-200 ${pdfMode ? "space-y-4" : "space-y-3 print:space-y-4"}`}>
          <div className={`grid ${pdfMode ? "grid-cols-12 gap-6 text-xs" : "grid-cols-1 sm:grid-cols-12 gap-4 print:grid-cols-12 print:gap-6 text-[10px] print:text-xs"}`}>
            <div className={`${pdfMode ? "col-span-6 space-y-2" : "sm:col-span-6 print:col-span-6 space-y-2"}`}>
              <div className={`flex items-center gap-1.5 font-heading font-bold text-slate-900 ${pdfMode ? "text-sm" : "text-xs print:text-sm"}`}>
                <Wallet className={`${pdfMode ? "w-4 h-4" : "w-3.5 h-3.5 print:w-4 print:h-4"} text-slate-700`} />
                <span>Payment Details</span>
              </div>

              <div className="flex items-start gap-3">
                {invoice.balance_due <= 0 && invoice.total_amount > 0 ? (
                  <div className="px-2.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-1.5 shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <div>
                      <p className="font-heading text-[10px] font-bold">
                        PAID IN FULL
                      </p>
                      <p className="font-mono text-[9px]">0 Balance</p>
                    </div>
                  </div>
                ) : upiUri ? (
                  <div className="p-1.5 bg-white rounded-lg border border-slate-200 shadow-xs flex flex-col items-center shrink-0">
                    <QrCodePreview
                      url={upiUri}
                      color="#0F172A"
                      dotStyle="square"
                      cornerStyle="square"
                      size={66}
                      showLogo={false}
                    />
                    <span className="mt-1 font-mono text-[8px] font-bold text-slate-700">
                      Pay {formatInvoiceMoney(activePayAmount, currency)}
                    </span>
                  </div>
                ) : null}

                <div className={`text-slate-600 min-w-0 ${pdfMode ? "space-y-1" : "space-y-0.5 print:space-y-1"}`}>
                  {profile.upi_id && (
                    <p className="truncate">
                      <span className="text-slate-400">UPI:</span>{" "}
                      <span className="font-mono font-semibold text-slate-800">
                        {profile.upi_id}
                      </span>
                    </p>
                  )}
                  {profile.bank_name && (
                    <p className="truncate">
                      <span className="text-slate-400">Bank:</span>{" "}
                      <span className="font-medium text-slate-800">
                        {profile.bank_name}
                      </span>
                    </p>
                  )}
                  {profile.account_number && (
                    <p className="truncate">
                      <span className="text-slate-400">A/C:</span>{" "}
                      <span className="font-mono text-slate-800">
                        {profile.account_number}
                      </span>
                    </p>
                  )}
                  {profile.ifsc && (
                    <p className="truncate">
                      <span className="text-slate-400">IFSC:</span>{" "}
                      <span className="font-mono text-slate-800">
                        {profile.ifsc}
                      </span>
                    </p>
                  )}
                  {!profile.upi_id &&
                    !profile.bank_name &&
                    !profile.account_number && (
                      <p className="text-slate-400 italic">
                        Add UPI ID in Brand &amp; Payment for live UPI QR.
                      </p>
                    )}
                </div>
              </div>
            </div>

            <div className={`${pdfMode ? "col-span-6 border-l border-slate-200 space-y-1.5 pl-6" : "sm:col-span-6 border-t sm:border-t-0 sm:border-l border-slate-200 pt-3 sm:pt-0 sm:pl-4 print:col-span-6 print:border-t-0 print:border-l print:pt-0 print:pl-6 space-y-1.5"}`}>
              <div className={`flex items-center gap-1.5 font-heading font-bold text-slate-900 ${pdfMode ? "text-sm" : "text-xs print:text-sm"}`}>
                <FileText className={`${pdfMode ? "w-4 h-4" : "w-3.5 h-3.5 print:w-4 print:h-4"} text-slate-700`} />
                <span>Terms &amp; Conditions</span>
              </div>
              <ul className="space-y-1 text-slate-600">
                {terms.map((term, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${pdfMode ? "mt-1.5" : "mt-1 print:mt-1.5"}`}
                      style={{ backgroundColor: accent }}
                    />
                    <span>{term}</span>
                  </li>
                ))}
                {invoice.notes && (
                  <li className="flex items-start gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${pdfMode ? "mt-1.5" : "mt-1 print:mt-1.5"}`}
                      style={{ backgroundColor: accent }}
                    />
                    <span>{invoice.notes}</span>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className={`border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-slate-600 ${pdfMode ? "pt-4 text-xs" : "pt-2.5 print:pt-4 text-[10px] print:text-xs"}`}>
            {profile.contact_email && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className={`${pdfMode ? "w-3.5 h-3.5" : "w-3 h-3 print:w-3.5 print:h-3.5"} text-slate-800`} />
                {profile.contact_email}
              </span>
            )}
            {profile.phone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className={`${pdfMode ? "w-3.5 h-3.5" : "w-3 h-3 print:w-3.5 print:h-3.5"} text-slate-800`} />
                {profile.phone}
              </span>
            )}
            {profile.website && (
              <span className="inline-flex items-center gap-1.5">
                <Globe className={`${pdfMode ? "w-3.5 h-3.5" : "w-3 h-3 print:w-3.5 print:h-3.5"} text-slate-800`} />
                {profile.website}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* PAGE 3 / PANEL 3: THANK YOU & SERVICES BACK PAGE */}
      <section
        className={`invoice-print-page invoice-print-page-last bg-[#171A20] text-white flex flex-col justify-between relative overflow-hidden ${
          pdfMode ? "w-[794px] min-h-[1123px] p-14" : "lg:col-span-3 p-6 sm:p-5 print:p-14"
        }`}
      >
        <div
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          className={`absolute -bottom-8 -left-6 right-0 -rotate-3 opacity-90 pointer-events-none ${
            pdfMode ? "h-20" : "h-12 print:h-20"
          }`}
          style={{ backgroundColor: accent }}
        />

        <div className="relative z-10">
          <BrandLockup
            brandName={profile.brand_name}
            tagline={profile.tagline}
            logoUrl={profile.logo_url}
            accentColor={accent}
            dark
            pdfMode={pdfMode}
          />
        </div>

        <div className={`relative z-10 ${pdfMode ? "py-10 space-y-7" : "py-5 print:py-10 space-y-4 print:space-y-7"}`}>
          <div className="space-y-1.5">
            <h2
              className={`font-heading font-bold italic leading-[1.02] tracking-tight text-white ${
                pdfMode ? "text-6xl" : "text-[28px] print:text-6xl"
              }`}
            >
              Thank
              <span className="block" style={{ color: accent }}>
                You!
              </span>
            </h2>
            <div
              className={`rounded-full ${
                pdfMode ? "w-16 h-1 mt-4" : "w-9 print:w-16 h-[3px] print:h-1 mt-2 print:mt-4"
              }`}
              style={{ backgroundColor: accent }}
            />
          </div>

          <p className={`text-slate-300 leading-relaxed max-w-md ${pdfMode ? "text-base" : "text-[11px] print:text-base"}`}>
            It was a pleasure working with you. We truly appreciate your trust
            and support.
          </p>

          <div className={`pt-1 ${pdfMode ? "space-y-4" : "space-y-2 print:space-y-4"}`}>
            <p className={`font-heading font-bold tracking-tight text-white flex items-center gap-1.5 ${pdfMode ? "text-lg" : "text-xs print:text-lg"}`}>
              <span style={{ color: accent }}>/</span>
              <span>Our Services</span>
            </p>
            <div className={`grid grid-cols-2 ${pdfMode ? "gap-4" : "gap-2 print:gap-4"}`}>
              {tiles.map((tile, idx) => (
                <div
                  key={idx}
                  className={`bg-[#E7E9E6] text-slate-900 flex flex-col items-center text-center shadow-xs ${
                    pdfMode
                      ? "rounded-xl p-5 gap-2.5"
                      : "rounded-lg print:rounded-xl p-2 print:p-5 gap-1 print:gap-2.5"
                  }`}
                >
                  <ServiceIcon name={tile.icon} pdfMode={pdfMode} />
                  <span className={`font-semibold leading-tight ${pdfMode ? "text-xs" : "text-[9px] print:text-xs"}`}>
                    {tile.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className={`relative z-10 ${pdfMode ? "h-8" : "h-4 print:h-8"}`} />
      </section>
    </div>
  );
}
