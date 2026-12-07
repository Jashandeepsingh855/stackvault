"use client";

import { Mail, Phone } from "lucide-react";
import {
  buildUpiPaymentUri,
  formatInvoiceDate,
  formatInvoiceMoney,
  getInvoiceCurrency,
  getInvoicePaymentTerms,
  getInvoiceTaxLabel,
} from "@/lib/billing";
import { QrCodePreview } from "@/components/QrCodePreview";
import type { InvoiceTemplateProps } from "./types";

function OfficialBrandLockup({
  brandName,
  subtitle,
  logoUrl,
  dark = false,
  compact = false,
  pdfMode = false,
}: {
  brandName: string;
  subtitle?: string;
  logoUrl: string | null;
  dark?: boolean;
  compact?: boolean;
  pdfMode?: boolean;
}) {
  const displayName = brandName.trim() || "Your Studio";
  const displaySub = (subtitle || "STUDIO").trim() || "STUDIO";

  const iconSize = pdfMode
    ? compact
      ? "w-7 h-7"
      : "w-9 h-9"
    : compact
    ? "w-6 h-6 print:w-7 print:h-7"
    : "w-7 h-7 print:w-9 print:h-9";

  const nameSize = pdfMode
    ? compact
      ? "text-[20px]"
      : "text-[24px]"
    : compact
    ? "text-[16px] print:text-[20px]"
    : "text-[19px] print:text-[24px]";

  const subSize = pdfMode
    ? compact
      ? "text-[7px]"
      : "text-[8px]"
    : compact
    ? "text-[6.5px] print:text-[7px]"
    : "text-[7px] print:text-[8px]";

  return (
    <div className={`inline-flex items-center ${pdfMode ? "gap-2.5" : "gap-2 print:gap-2.5"} min-w-0`}>
      {logoUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={logoUrl}
          alt={displayName}
          crossOrigin={logoUrl.startsWith("http") ? "anonymous" : undefined}
          className={`${iconSize} object-contain shrink-0 rounded-md`}
        />
      ) : (
        <svg
          viewBox="0 0 36 32"
          fill="none"
          aria-hidden="true"
          className={`${iconSize} shrink-0`}
        >
          <path
            d="M4.5 23.5L10.8 7.5C11.6 5.4 14.5 5.4 15.2 7.6L19.4 20.8C20 22.7 22.7 22.8 23.5 20.9L28.6 8.5C29.4 6.5 32.3 7.2 31.7 9.4L26.5 25.4C25.6 28 21.9 28.1 20.9 25.5L16.5 13.7C15.9 12 13.4 12.1 12.8 13.8L9 24.4C8.2 26.8 3.6 25.9 4.5 23.5Z"
            fill={dark ? "#FFFFFF" : "#111214"}
          />
        </svg>
      )}

      <div className="min-w-0 leading-none">
        <div
          className={`font-heading ${nameSize} font-extrabold tracking-[-0.03em] truncate ${
            dark ? "text-white" : "text-[#0F1115]"
          }`}
        >
          {displayName}
        </div>
        <div
          className={`${subSize} font-bold uppercase tracking-[0.34em] mt-1 text-right truncate ${
            dark ? "text-white/75" : "text-[#111214]"
          }`}
        >
          {displaySub}
        </div>
      </div>
    </div>
  );
}

function InstagramSquareIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function OfficialStudioTemplate({
  invoice,
  items,
  profile,
  upiQrAmount,
  pdfMode = false,
}: InvoiceTemplateProps) {
  const accent = profile.accent_color || "#1D63ED";
  const currency = getInvoiceCurrency(invoice);
  const paymentTerms = getInvoicePaymentTerms(invoice);
  const taxLabel = getInvoiceTaxLabel(invoice);

  const docLabel =
    invoice.doc_type === "ESTIMATE"
      ? "Estimate"
      : invoice.doc_type === "RECEIPT"
      ? "Receipt"
      : "Invoice";

  const pillars =
    profile.cover_pillars && profile.cover_pillars.length > 0
      ? profile.cover_pillars.slice(0, 3)
      : ["DIGITAL", "DESIGN", "CREATIVE"];

  const activePayAmount =
    upiQrAmount !== undefined ? upiQrAmount : invoice.balance_due;

  const upiUri = buildUpiPaymentUri({
    upiId: profile.upi_id,
    payeeName: profile.account_name?.trim() || profile.brand_name,
    amount: activePayAmount,
    invoiceNumber: invoice.invoice_number,
  });

  const displayBrand = profile.brand_name.trim() || "Your Studio";
  const displaySubtitle = profile.studio_subtitle?.trim() || "STUDIO";
  const displayTagline =
    profile.tagline.trim() || "Creative Studio for Digital, Design & Media.";
  const displayProjectSubtitle =
    invoice.project_title.trim() || "Project Billing & Summary";
  const displayAccountName =
    profile.account_name?.trim() || profile.brand_name.trim() || "—";
  const displaySocial =
    profile.social_handle?.trim() || profile.website?.trim() || "";

  const visibleItems = items.length > 0 ? items : [];

  return (
    <div
      id={pdfMode ? undefined : "invoice-print-sheet"}
      className={
        pdfMode
          ? "w-[794px] bg-white block"
          : "w-full lg:min-w-[960px] grid grid-cols-1 lg:grid-cols-3 gap-5 print:block print:w-full print:min-w-0"
      }
    >
      {/* PAGE 1: MINIMAL WHITE A4 COVER */}
      <section
        className={`invoice-print-page bg-white text-[#111214] flex flex-col justify-between ${
          pdfMode
            ? "w-[794px] min-h-[1123px] p-16"
            : "min-h-[420px] lg:aspect-[794/1123] p-7 sm:p-8 rounded-lg border border-[#E5E7EB]/90 shadow-[0_14px_38px_-14px_rgba(15,23,42,0.12)] print:min-h-0 print:aspect-auto print:rounded-none print:border-0 print:shadow-none print:p-16"
        }`}
      >
        <div>
          <OfficialBrandLockup
            brandName={displayBrand}
            subtitle={displaySubtitle}
            logoUrl={profile.logo_url}
            pdfMode={pdfMode}
          />
        </div>

        <div className={pdfMode ? "my-auto space-y-5" : "my-auto space-y-3 print:space-y-5"}>
          <h1
            className={`font-heading font-extrabold tracking-[-0.035em] leading-[1.02] text-[#0F1115] ${
              pdfMode ? "text-[68px]" : "text-[36px] sm:text-[42px] print:text-[68px]"
            }`}
          >
            {docLabel}
          </h1>
          <div
            className={`${pdfMode ? "w-14 h-[4px]" : "w-9 h-[3px] print:w-14 print:h-[4px]"}`}
            style={{ backgroundColor: accent }}
          />
          <p
            className={`text-[#6B7280] font-normal ${
              pdfMode ? "text-[20px] pt-1" : "text-[12.5px] sm:text-[13px] print:text-[20px]"
            }`}
          >
            {displayProjectSubtitle}
          </p>
        </div>

        <div
          className={`border-t border-[#E5E7EB] flex items-end justify-between gap-4 ${
            pdfMode ? "pt-8" : "pt-4 print:pt-8"
          }`}
        >
          <div className="min-w-0">
            <p
              className={`font-bold text-[#0F1115] ${
                pdfMode ? "text-[15px]" : "text-[10.5px] print:text-[15px]"
              }`}
            >
              {displayBrand}
            </p>
            <p
              className={`text-[#6B7280] leading-[1.5] mt-1 ${
                pdfMode ? "text-[13px] max-w-[260px]" : "text-[9.5px] max-w-[165px] print:text-[13px] print:max-w-[260px]"
              }`}
            >
              {displayTagline}
            </p>
          </div>

          <div
            className={`text-right uppercase font-medium tracking-[0.18em] text-[#52525B] shrink-0 ${
              pdfMode
                ? "text-[12px] leading-[1.8]"
                : "text-[8.5px] leading-[1.65] print:text-[12px] print:leading-[1.8]"
            }`}
          >
            {pillars.map((pillar, idx) => (
              <div key={idx}>{pillar}</div>
            ))}
          </div>
        </div>
      </section>

      {/* PAGE 2: ITEMIZED WHITE INVOICE SHEET */}
      <section
        className={`invoice-print-page bg-white text-[#111214] flex flex-col justify-between ${
          pdfMode
            ? "w-[794px] min-h-[1123px] p-14"
            : "min-h-[440px] lg:aspect-[794/1123] p-6 sm:p-7 rounded-lg border border-[#E5E7EB]/90 shadow-[0_14px_38px_-14px_rgba(15,23,42,0.12)] print:min-h-0 print:aspect-auto print:rounded-none print:border-0 print:shadow-none print:p-14"
        }`}
      >
        <div className="flex flex-col flex-1">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <OfficialBrandLockup
              brandName={displayBrand}
              subtitle={displaySubtitle}
              logoUrl={profile.logo_url}
              compact
              pdfMode={pdfMode}
            />
            <div className="text-right shrink-0">
              <div
                className={`font-heading font-bold tracking-[-0.02em] text-[#0F1115] leading-none ${
                  pdfMode ? "text-[26px]" : "text-[16px] sm:text-[18px] print:text-[26px]"
                }`}
              >
                {docLabel}
              </div>
              <div
                className={`text-[#6B7280] font-normal tabular-nums mt-1 ${
                  pdfMode ? "text-[13px]" : "text-[9.5px] print:text-[13px]"
                }`}
              >
                {invoice.invoice_number}
              </div>
            </div>
          </div>

          {/* Billed To & Invoice Meta 2-Column Split */}
          <div
            className={`grid grid-cols-[0.95fr_1.15fr] items-start ${
              pdfMode ? "mt-10 gap-6" : "mt-6 gap-3 print:mt-10 print:gap-6"
            }`}
          >
            <div className="min-w-0 pr-2">
              <div
                className={`text-[#6B7280] ${
                  pdfMode ? "text-[12px] mb-1.5" : "text-[8.5px] mb-1 print:text-[12px] print:mb-1.5"
                }`}
              >
                Billed To
              </div>
              <div
                className={`font-bold text-[#0F1115] leading-snug ${
                  pdfMode ? "text-[17px]" : "text-[11.5px] print:text-[17px]"
                }`}
              >
                {invoice.client_name.trim() || "Client Name"}
              </div>
              {invoice.client_email.trim() && (
                <div
                  className={`text-[#6B7280] mt-0.5 truncate ${
                    pdfMode ? "text-[12.5px]" : "text-[8.5px] print:text-[12.5px]"
                  }`}
                >
                  {invoice.client_email}
                </div>
              )}
              {invoice.client_phone.trim() && (
                <div
                  className={`text-[#6B7280] mt-0.5 ${
                    pdfMode ? "text-[12.5px]" : "text-[8.5px] print:text-[12.5px]"
                  }`}
                >
                  {invoice.client_phone}
                </div>
              )}
              {invoice.client_address.trim() && (
                <div
                  className={`text-[#6B7280] mt-0.5 ${
                    pdfMode ? "text-[11.5px]" : "text-[8px] print:text-[11.5px]"
                  }`}
                >
                  {invoice.client_address}
                </div>
              )}
              {invoice.client_gstin.trim() && (
                <div
                  className={`text-[#6B7280] mt-0.5 font-mono ${
                    pdfMode ? "text-[11px]" : "text-[7.5px] print:text-[11px]"
                  }`}
                >
                  Tax ID: {invoice.client_gstin}
                </div>
              )}
            </div>

            <div
              className={`border-l border-[#E5E7EB] ${
                pdfMode
                  ? "pl-6 space-y-2 text-[13px]"
                  : "pl-3 space-y-1 text-[8.5px] print:pl-6 print:space-y-2 print:text-[13px]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280] whitespace-nowrap">Invoice Date</span>
                <span className="text-[#111827] font-medium tabular-nums whitespace-nowrap">
                  {formatInvoiceDate(invoice.issue_date)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280] whitespace-nowrap">Due Date</span>
                <span className="text-[#111827] font-medium tabular-nums whitespace-nowrap">
                  {invoice.due_date ? formatInvoiceDate(invoice.due_date) : "On Receipt"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280] whitespace-nowrap">Payment Terms</span>
                <span className="text-[#111827] font-medium text-right whitespace-nowrap">
                  {paymentTerms}
                </span>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className={pdfMode ? "mt-8" : "mt-5 print:mt-8"}>
            <div
              className={`bg-[#F4F4F5] rounded-[4px] grid font-semibold text-[#111827] ${
                pdfMode
                  ? "grid-cols-[1fr_54px_124px_130px] px-4 py-2.5 text-[13px]"
                  : "grid-cols-[1fr_28px_64px_68px] px-2.5 py-1.5 text-[8.5px] print:grid-cols-[1fr_54px_124px_130px] print:px-4 print:py-2.5 print:text-[13px]"
              }`}
            >
              <div>Description</div>
              <div className="text-center">Qty</div>
              <div className="text-right">Rate</div>
              <div className="text-right">Amount</div>
            </div>

            <div className="divide-y divide-[#F1F5F9]">
              {visibleItems.map((item, idx) => {
                const subDesc = item.metadata_json?.sub_description?.trim() || "";
                return (
                  <div
                    key={idx}
                    className={`grid items-start ${
                      pdfMode
                        ? "grid-cols-[1fr_54px_124px_130px] px-4 py-4 gap-2"
                        : "grid-cols-[1fr_28px_64px_68px] px-2.5 py-2.5 gap-1 print:grid-cols-[1fr_54px_124px_130px] print:px-4 print:py-4 print:gap-2"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div
                        className={`font-semibold text-[#111827] leading-snug ${
                          pdfMode ? "text-[13.5px]" : "text-[9px] print:text-[13.5px]"
                        }`}
                      >
                        {item.description.trim() || "Service item"}
                      </div>
                      {subDesc && (
                        <div
                          className={`text-[#6B7280] leading-[1.45] mt-0.5 ${
                            pdfMode ? "text-[11.5px]" : "text-[7.5px] print:text-[11.5px]"
                          }`}
                        >
                          {subDesc}
                        </div>
                      )}
                    </div>
                    <div
                      className={`text-center text-[#374151] tabular-nums ${
                        pdfMode ? "text-[13px]" : "text-[8.5px] print:text-[13px]"
                      }`}
                    >
                      {item.quantity}
                    </div>
                    <div
                      className={`text-right text-[#374151] tabular-nums ${
                        pdfMode ? "text-[13px]" : "text-[8.5px] print:text-[13px]"
                      }`}
                    >
                      {formatInvoiceMoney(item.unit_rate, currency)}
                    </div>
                    <div
                      className={`text-right font-medium text-[#111827] tabular-nums ${
                        pdfMode ? "text-[13px]" : "text-[8.5px] print:text-[13px]"
                      }`}
                    >
                      {formatInvoiceMoney(item.line_total, currency)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-[#E5E7EB]" />
          </div>

          {/* Right-Aligned Totals */}
          <div
            className={`ml-auto ${
              pdfMode
                ? "mt-6 w-[310px] space-y-2.5 text-[13.5px]"
                : "mt-4 w-[58%] space-y-1.5 text-[8.5px] print:mt-6 print:w-[310px] print:space-y-2.5 print:text-[13.5px]"
            }`}
          >
            <div className="flex items-center justify-between px-2">
              <span className="text-[#4B5563]">Subtotal</span>
              <span className="font-semibold text-[#111827] tabular-nums">
                {formatInvoiceMoney(invoice.subtotal, currency)}
              </span>
            </div>

            {invoice.discount_amount > 0 && (
              <div className="flex items-center justify-between px-2 text-rose-600">
                <span>Discount</span>
                <span className="tabular-nums font-medium">
                  - {formatInvoiceMoney(invoice.discount_amount, currency)}
                </span>
              </div>
            )}

            {invoice.gst_enabled && (
              <div className="flex items-center justify-between px-2">
                <span className="text-[#4B5563]">
                  {taxLabel} ({invoice.gst_rate}%)
                </span>
                <span className="font-semibold text-[#111827] tabular-nums">
                  {formatInvoiceMoney(invoice.tax_amount, currency)}
                </span>
              </div>
            )}

            <div
              className={`bg-[#111214] text-white rounded-[4px] flex items-center justify-between font-bold ${
                pdfMode
                  ? "px-4 py-2.5 text-[16px]"
                  : "px-2.5 py-1.5 text-[10px] print:px-4 print:py-2.5 print:text-[16px]"
              }`}
            >
              <span className={pdfMode ? "text-[14px]" : "text-[9px] print:text-[14px]"}>
                Total
              </span>
              <span className="tabular-nums">
                {formatInvoiceMoney(invoice.total_amount, currency)}
              </span>
            </div>

            {invoice.advance_amount > 0 && invoice.balance_due > 0 && (
              <div
                className={`space-y-1 px-2 pt-1 text-[#6B7280] ${
                  pdfMode ? "text-[12px]" : "text-[8px] print:text-[12px]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>Advance / Paid</span>
                  <span className="tabular-nums">
                    {formatInvoiceMoney(invoice.advance_amount, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between font-semibold text-[#111827]">
                  <span>Balance Due</span>
                  <span className="tabular-nums">
                    {formatInvoiceMoney(invoice.balance_due, currency)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {invoice.notes.trim() && (
            <p
              className={`text-[#6B7280] mt-3 ${
                pdfMode ? "text-[11.5px]" : "text-[7.5px] print:text-[11.5px]"
              }`}
            >
              {invoice.notes}
            </p>
          )}
        </div>

        {/* Bottom Payment Footer */}
        <div
          className={`mt-auto border-t border-[#E5E7EB] grid grid-cols-[1.2fr_1fr] items-start ${
            pdfMode
              ? "pt-6 gap-6"
              : "pt-3.5 gap-3 print:pt-6 print:gap-6"
          }`}
        >
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div
              className={`leading-[1.55] min-w-0 ${
                pdfMode ? "text-[11.5px]" : "text-[7.5px] print:text-[11.5px]"
              }`}
            >
              <div
                className={`font-bold text-[#111827] ${
                  pdfMode ? "text-[12.5px] mb-1" : "text-[8.5px] mb-0.5 print:text-[12.5px] print:mb-1"
                }`}
              >
                Payment Information
              </div>
              <div className="text-[#4B5563]">
                Bank: <span className="text-[#111827]">{profile.bank_name || "—"}</span>
              </div>
              <div className="text-[#4B5563]">
                Account Name: <span className="text-[#111827]">{displayAccountName}</span>
              </div>
              <div className="text-[#4B5563]">
                Account No: <span className="text-[#111827] tabular-nums">{profile.account_number || "—"}</span>
              </div>
              {profile.ifsc && (
                <div className="text-[#4B5563]">
                  IFSC: <span className="text-[#111827] font-mono">{profile.ifsc}</span>
                </div>
              )}
              {profile.upi_id && (
                <div className="text-[#4B5563] truncate">
                  UPI: <span className="text-[#111827] font-mono">{profile.upi_id}</span>
                </div>
              )}
            </div>

            {upiUri && invoice.balance_due > 0 && (
              <div className="shrink-0 p-1 rounded border border-[#E5E7EB] bg-white">
                <QrCodePreview
                  url={upiUri}
                  color="#111214"
                  dotStyle="square"
                  cornerStyle="square"
                  size={pdfMode ? 60 : 42}
                  showLogo={false}
                />
              </div>
            )}
          </div>

          <div
            className={`border-l border-[#E5E7EB] text-[#4B5563] leading-[1.55] ${
              pdfMode
                ? "pl-6 text-[11.5px]"
                : "pl-3 text-[7.5px] print:pl-6 print:text-[11.5px]"
            }`}
          >
            If you have any questions about this {docLabel.toLowerCase()}, feel free
            to contact us at{" "}
            <span className="text-[#111827] font-medium [overflow-wrap:anywhere] inline-block">
              {profile.contact_email.trim() || "hello@yourstudio.com"}
            </span>
            .
          </div>
        </div>
      </section>

      {/* PAGE 3: MATTE OBSIDIAN THANK YOU BACK COVER */}
      <section
        className={`invoice-print-page invoice-print-page-last bg-[#141517] text-white flex flex-col justify-between ${
          pdfMode
            ? "w-[794px] min-h-[1123px] p-16"
            : "min-h-[420px] lg:aspect-[794/1123] p-7 sm:p-8 rounded-lg shadow-[0_14px_38px_-14px_rgba(15,23,42,0.28)] print:min-h-0 print:aspect-auto print:rounded-none print:shadow-none print:p-16"
        }`}
      >
        <div>
          <OfficialBrandLockup
            brandName={displayBrand}
            subtitle={displaySubtitle}
            logoUrl={profile.logo_url}
            dark
            pdfMode={pdfMode}
          />
        </div>

        <div className={pdfMode ? "my-auto space-y-6" : "my-auto space-y-3.5 print:space-y-6"}>
          <div className="space-y-1">
            <h2
              className={`font-heading font-extrabold tracking-[-0.035em] leading-[0.98] text-white ${
                pdfMode ? "text-[76px]" : "text-[42px] sm:text-[46px] print:text-[76px]"
              }`}
            >
              Thank
              <span className="block" style={{ color: accent }}>
                You.
              </span>
            </h2>
          </div>

          <div
            className={`${pdfMode ? "w-14 h-[4px]" : "w-9 h-[3px] print:w-14 print:h-[4px]"}`}
            style={{ backgroundColor: accent }}
          />

          <div
            className={`text-white/75 leading-[1.6] ${
              pdfMode
                ? "space-y-4 text-[18px] max-w-[460px]"
                : "space-y-2.5 text-[10.5px] sm:text-[11px] max-w-[270px] print:space-y-4 print:text-[18px] print:max-w-[460px]"
            }`}
          >
            <p>We truly appreciate the opportunity to work with you.</p>
            <p>
              If you need any further support or have a new idea in mind,
              we&apos;re here.
            </p>
          </div>
        </div>

        <div
          className={`border-t border-white/10 flex items-end justify-between gap-4 ${
            pdfMode ? "pt-8" : "pt-4 print:pt-8"
          }`}
        >
          <div
            className={`font-semibold text-white leading-[1.35] ${
              pdfMode ? "text-[16px]" : "text-[10.5px] print:text-[16px]"
            }`}
          >
            Let&apos;s keep
            <br />
            creating together.
          </div>

          <div
            className={`text-white/75 ${
              pdfMode
                ? "space-y-2 text-[13px]"
                : "space-y-1 text-[8.5px] print:space-y-2 print:text-[13px]"
            }`}
          >
            <div className="flex items-center gap-2">
              <Mail
                className={
                  pdfMode
                    ? "w-4 h-4 text-white/60 shrink-0"
                    : "w-3 h-3 text-white/60 shrink-0 print:w-4 print:h-4"
                }
              />
              <span className="truncate">
                {profile.contact_email.trim() || "hello@yourstudio.com"}
              </span>
            </div>
            {(profile.phone.trim() || !profile.contact_email.trim()) && (
              <div className="flex items-center gap-2">
                <Phone
                  className={
                    pdfMode
                      ? "w-4 h-4 text-white/60 shrink-0"
                      : "w-3 h-3 text-white/60 shrink-0 print:w-4 print:h-4"
                  }
                />
                <span>{profile.phone.trim() || "+91 98765 43210"}</span>
              </div>
            )}
            {displaySocial && (
              <div className="flex items-center gap-2">
                <InstagramSquareIcon
                  className={
                    pdfMode
                      ? "w-4 h-4 text-white/60 shrink-0"
                      : "w-3 h-3 text-white/60 shrink-0 print:w-4 print:h-4"
                  }
                />
                <span className="truncate">{displaySocial}</span>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
