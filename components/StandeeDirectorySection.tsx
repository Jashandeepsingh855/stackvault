"use client";

import Link from "next/link";
import {
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Nfc,
  Pencil,
  PlusCircle,
  RotateCcw,
  RotateCw,
  Search,
  Trash2,
} from "lucide-react";
import { resolvePublicMediaUrl } from "@/lib/media";
import {
  formatSubscriptionRange,
  getStandeeEffectiveStatus,
  isStandeeExpiringSoon,
} from "@/lib/cards";
import { describeCardDestination } from "@/lib/qr-modes";
import type { Card, StandeeEffectiveStatus } from "@/lib/types";
import { QrCodePreview } from "./QrCodePreview";

export type StandeeStatusFilter = "all" | StandeeEffectiveStatus | "trash";

export const STANDEE_STATUS_BADGE_MAP: Record<
  StandeeEffectiveStatus,
  { label: string; badgeClass: string; darkBadgeClass: string }
> = {
  active: {
    label: "Active",
    badgeClass: "bg-[#F5E0C0] text-[#151617]",
    darkBadgeClass: "bg-[#F5E0C0] text-[#151617]",
  },
  expired: {
    label: "Expired",
    badgeClass: "bg-rose-50 text-rose-700 border border-rose-200",
    darkBadgeClass: "bg-rose-500/20 text-rose-200 border border-rose-400/30",
  },
  scheduled: {
    label: "Scheduled",
    badgeClass: "bg-[#D6E2FA] text-[#151617]",
    darkBadgeClass: "bg-[#D6E2FA]/20 text-[#D6E2FA]",
  },
  paused: {
    label: "Paused",
    badgeClass: "bg-[#EAECEB] text-[#6A6D6B]",
    darkBadgeClass: "bg-white/15 text-white/80",
  },
};

interface StandeeDirectorySectionProps {
  cards: Card[];
  filteredCards: Card[];
  totalCount: number;
  hasMoreCards: boolean;
  loadingMore: boolean;
  loadingTrash: boolean;
  stats: {
    totalCards: number;
    activeCards: number;
    expiredCards: number;
    pausedCards: number;
    scheduledCards: number;
    archivedCards: number;
  };
  search: string;
  statusFilter: StandeeStatusFilter;
  displayHost: string;
  copiedId: string | null;
  deletingId: string | null;
  downloadingId: string | null;
  renewingId: string | null;
  exportingFormat: "csv" | "json" | null;
  getCardQrPayload: (card: Card) => string;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (filter: StandeeStatusFilter) => void;
  onClearFilters: () => void;
  onCopyLink: (card: Card) => void;
  onToggleActive: (card: Card) => void;
  onPreview: (card: Card) => void;
  onEdit: (card: Card) => void;
  onDownloadQr: (card: Card) => void;
  onArchive: (card: Card) => void;
  onRestore: (card: Card) => void;
  onRenewCard: (card: Card) => void;
  onLoadMore: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
}

export function StandeeDirectorySection({
  cards,
  filteredCards,
  totalCount,
  hasMoreCards,
  loadingMore,
  loadingTrash,
  stats,
  search,
  statusFilter,
  displayHost,
  copiedId,
  deletingId,
  downloadingId,
  renewingId,
  exportingFormat,
  getCardQrPayload,
  onSearchChange,
  onStatusFilterChange,
  onClearFilters,
  onCopyLink,
  onToggleActive,
  onPreview,
  onEdit,
  onDownloadQr,
  onArchive,
  onRestore,
  onRenewCard,
  onLoadMore,
  onExportCsv,
  onExportJson,
}: StandeeDirectorySectionProps) {
  return (
    <section
      data-reveal-section
      className="xl:col-span-12 order-2 bg-white rounded-[28px] border border-[#E6E8E7] overflow-hidden shadow-[0_14px_40px_-24px_rgba(21,22,23,0.12)]"
    >
      {/* Directory Toolbar */}
      <div className="px-5 sm:px-6 py-4 border-b border-[#E6E8E7] bg-[#F4F5F4]/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3">
          <h2 className="font-heading text-lg font-bold text-[#151617]">
            Saved Standees
          </h2>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECEB] rounded-2xl sm:rounded-full w-full sm:w-fit">
            {(
              [
                { id: "all", label: `All (${stats.totalCards})` },
                { id: "active", label: `Active (${stats.activeCards})` },
                { id: "expired", label: `Expired (${stats.expiredCards})` },
                { id: "paused", label: `Paused (${stats.pausedCards})` },
                ...(stats.scheduledCards > 0
                  ? [
                      {
                        id: "scheduled" as const,
                        label: `Scheduled (${stats.scheduledCards})`,
                      },
                    ]
                  : []),
                { id: "trash", label: `Trash (${stats.archivedCards})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusFilterChange(tab.id)}
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-[#212224] text-white font-semibold shadow-xs"
                    : "text-[#6A6D6B] hover:text-[#151617] font-medium"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-60 lg:w-64">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter business, slug, or phone..."
              className="w-full pl-9 pr-3.5 py-2 bg-white rounded-full text-xs sm:text-sm text-[#151617] placeholder:text-[#6A6D6B] border border-[#E6E8E7] focus:border-[#151617] focus:outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingFormat !== null || cards.length === 0}
              onClick={onExportCsv}
              className="tr-btn-press flex-1 sm:flex-none px-3.5 py-2 rounded-full bg-white hover:bg-[#EAECEB] disabled:opacity-50 border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {exportingFormat === "csv" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null || cards.length === 0}
              onClick={onExportJson}
              className="tr-btn-press flex-1 sm:flex-none px-3.5 py-2 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {exportingFormat === "json" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>JSON</span>
            </button>
          </div>
        </div>
      </div>

      {loadingTrash && statusFilter === "trash" && filteredCards.length === 0 ? (
        <div className="py-16 px-6 text-center space-y-2">
          <Loader2
            className="w-5 h-5 animate-spin mx-auto text-[#6A6D6B]"
            aria-hidden="true"
          />
          <p className="text-xs text-[#6A6D6B]">Checking archived standees...</p>
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="py-16 px-6 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#F5E0C0] flex items-center justify-center text-[#151617]">
            <Nfc className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-heading text-base font-bold text-[#151617]">
              {cards.length === 0
                ? "No QRNova standees created yet"
                : "No matching standees found"}
            </h3>
            <p className="text-sm text-[#6A6D6B] max-w-sm mx-auto">
              {cards.length === 0
                ? "Create your first NFC & Dynamic QR card to generate a custom link and print-ready PNG."
                : "Try clearing your search query or switching the status filter."}
            </p>
          </div>
          {cards.length === 0 ? (
            <Link
              href="/cards/new"
              className="tr-btn-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>Create First Standee</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={onClearFilters}
              className="tr-btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Card View */}
          <div className="lg:hidden divide-y divide-[#E6E8E7]">
            {filteredCards.map((card) => {
              const destInfo = describeCardDestination(card.destination_url);
              const initials = card.business_name.slice(0, 2).toUpperCase();
              const effectiveStatus = getStandeeEffectiveStatus(card);
              const statusMeta = STANDEE_STATUS_BADGE_MAP[effectiveStatus];
              const expiringSoon = isStandeeExpiringSoon(card);
              const showRenew = effectiveStatus === "expired" || expiringSoon;
              const validityText = formatSubscriptionRange(
                card.start_date,
                card.end_date
              );

              return (
                <div
                  key={card.id}
                  className={`p-4 sm:p-5 space-y-3.5 ${
                    effectiveStatus !== "active" ? "opacity-80" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] flex items-center justify-center shrink-0 overflow-hidden font-bold text-[#151617] text-xs">
                        {card.logo_url ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={
                              resolvePublicMediaUrl(card.logo_url) ??
                              card.logo_url
                            }
                            alt={card.business_name}
                            className="w-full h-full object-contain p-0.5 bg-white"
                          />
                        ) : (
                          initials
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#151617] truncate">
                          {card.business_name}
                        </p>
                        <p className="text-xs text-[#6A6D6B] truncate">
                          {card.client_phone || "No phone saved"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F5E0C0] text-[#151617] font-mono text-xs font-bold">
                        {card.scan_count}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={card.is_active}
                        aria-label={`Toggle ${card.business_name} active status`}
                        onClick={() => onToggleActive(card)}
                        className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors cursor-pointer ${
                          card.is_active ? "bg-[#212224]" : "bg-[#C7CAC8]"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            card.is_active ? "translate-x-5" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2 bg-[#F4F5F4] border border-[#E6E8E7] px-3 py-2 rounded-2xl">
                      <span className="font-mono text-xs font-medium text-[#151617] truncate">
                        {displayHost}/{card.slug}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onCopyLink(card)}
                          className="text-[#151617] font-bold text-xs cursor-pointer"
                        >
                          {copiedId === card.id ? "Copied" : "Copy"}
                        </button>
                        <a
                          href={`/${card.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${card.business_name} standee link`}
                          className="text-[#6A6D6B] hover:text-[#151617]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#D6E2FA]/75 text-[#151617] text-[10px] font-bold">
                        {destInfo.modeLabel}
                      </span>
                      {destInfo.isHttpLink ? (
                        <a
                          href={card.destination_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#6A6D6B] hover:text-[#151617] inline-flex items-center gap-1 min-w-0 truncate"
                        >
                          <span className="truncate">{destInfo.displayUrl}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-xs font-mono text-[#6A6D6B] truncate">
                          {destInfo.displayUrl}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#6A6D6B]">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{validityText}</span>
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        {expiringSoon ? "Active · Expiring Soon" : statusMeta.label}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {showRenew && (
                      <button
                        type="button"
                        disabled={renewingId === card.id}
                        onClick={() => onRenewCard(card)}
                        className="col-span-2 py-2.5 px-3 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] disabled:opacity-60 text-[#151617] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {renewingId === card.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {renewingId === card.id ? "Renewing..." : "Renew +1 Yr"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onPreview(card)}
                      className="py-2.5 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold cursor-pointer"
                    >
                      QR Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(card)}
                      className="py-2.5 px-3 rounded-full bg-[#D6E2FA]/75 hover:bg-[#D6E2FA] text-[#151617] text-xs font-semibold cursor-pointer"
                    >
                      Edit Card
                    </button>
                    <button
                      type="button"
                      disabled={downloadingId === card.id}
                      onClick={() => onDownloadQr(card)}
                      className="py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold cursor-pointer"
                    >
                      {downloadingId === card.id ? "Saving..." : "Download PNG"}
                    </button>
                    {card.deleted_at ? (
                      <button
                        type="button"
                        disabled={deletingId === card.id}
                        onClick={() => onRestore(card)}
                        className="col-span-2 py-2.5 px-4 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {deletingId === card.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Restore Standee</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={deletingId === card.id}
                        onClick={() => onArchive(card)}
                        aria-label={`Archive ${card.business_name}`}
                        className="py-2.5 px-3 rounded-full bg-white hover:bg-rose-50 border border-[#E6E8E7] text-[#DC2626] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {deletingId === card.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Archive</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Structured 5-Column Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F5F4] border-b border-[#E6E8E7] text-[#6A6D6B] text-xs font-semibold select-none">
                  <th className="py-3.5 px-6">Business</th>
                  <th className="py-3.5 px-5">Standee Link &amp; Destination</th>
                  <th className="py-3.5 px-5">QR &amp; Engagement</th>
                  <th className="py-3.5 px-5">Routing Status</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E8E7] text-sm">
                {filteredCards.map((card) => {
                  const cardUrl = getCardQrPayload(card);
                  const destInfo = describeCardDestination(card.destination_url);
                  const initials = card.business_name.slice(0, 2).toUpperCase();
                  const effectiveStatus = getStandeeEffectiveStatus(card);
                  const statusMeta = STANDEE_STATUS_BADGE_MAP[effectiveStatus];
                  const expiringSoon = isStandeeExpiringSoon(card);
                  const showRenew =
                    effectiveStatus === "expired" || expiringSoon;
                  const validityText = formatSubscriptionRange(
                    card.start_date,
                    card.end_date
                  );

                  return (
                    <tr
                      key={card.id}
                      className={`hover:bg-[#F4F5F4]/60 transition-colors ${
                        effectiveStatus !== "active" ? "opacity-80" : ""
                      }`}
                    >
                      <td className="py-4 px-6 min-w-[230px]">
                        <div className="flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] flex items-center justify-center shrink-0 overflow-hidden font-bold text-[#151617] text-xs">
                            {card.logo_url ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={
                                  resolvePublicMediaUrl(card.logo_url) ??
                                  card.logo_url
                                }
                                alt={card.business_name}
                                className="w-full h-full object-contain p-1 bg-white"
                              />
                            ) : (
                              initials
                            )}
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-bold text-[#151617] truncate max-w-[200px]">
                              {card.business_name}
                            </p>
                            <p className="text-xs text-[#6A6D6B] truncate max-w-[200px]">
                              {card.client_phone || "No phone saved"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5 max-w-[340px]">
                        <div className="space-y-1.5">
                          <div className="inline-flex items-center gap-2 bg-[#F4F5F4] border border-[#E6E8E7] px-3 py-1 rounded-full max-w-full">
                            <span className="font-mono text-xs font-semibold text-[#151617] truncate">
                              /{card.slug}
                            </span>
                            <button
                              type="button"
                              onClick={() => onCopyLink(card)}
                              title="Copy NFC Link"
                              aria-label={`Copy link for ${card.business_name}`}
                              className="p-0.5 rounded text-[#6A6D6B] hover:text-[#151617] transition-colors shrink-0 cursor-pointer"
                            >
                              {copiedId === card.id ? (
                                <Check
                                  className="w-3.5 h-3.5 text-[#0F766E]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <a
                              href={`/${card.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open Standee URL"
                              aria-label={`Open ${card.business_name} standee link`}
                              className="p-0.5 rounded text-[#6A6D6B] hover:text-[#151617] transition-colors shrink-0"
                            >
                              <ExternalLink
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            </a>
                          </div>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="px-2 py-0.5 rounded-full bg-[#D6E2FA]/75 text-[#151617] text-[10px] font-bold shrink-0">
                              {destInfo.modeLabel}
                            </span>
                            {destInfo.isHttpLink ? (
                              <a
                                href={card.destination_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#6A6D6B] hover:text-[#151617] text-xs min-w-0 group"
                              >
                                <span className="truncate max-w-[220px] group-hover:underline">
                                  {destInfo.displayUrl}
                                </span>
                              </a>
                            ) : (
                              <span className="text-xs font-mono text-[#6A6D6B] truncate max-w-[220px]">
                                {destInfo.displayUrl}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onPreview(card)}
                            title="Click to preview QR code"
                            aria-label={`Preview QR for ${card.business_name}`}
                            className="inline-flex items-center justify-center p-1.5 rounded-2xl border border-[#E6E8E7] bg-white hover:border-[#151617] transition-colors cursor-pointer shrink-0"
                          >
                            <QrCodePreview
                              url={cardUrl}
                              color={card.qr_color || "#151617"}
                              size={44}
                              showLogo={false}
                            />
                          </button>
                          <div>
                            <p className="font-mono text-sm font-bold text-[#151617]">
                              {card.scan_count.toLocaleString()}
                            </p>
                            <p className="text-xs text-[#6A6D6B]">
                              total scans
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5">
                        <div className="space-y-1.5">
                          <div className="inline-flex items-center gap-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={card.is_active}
                              aria-label={`Toggle ${card.business_name} active status`}
                              onClick={() => onToggleActive(card)}
                              className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                                card.is_active ? "bg-[#212224]" : "bg-[#C7CAC8]"
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  card.is_active
                                    ? "translate-x-5"
                                    : "translate-x-1"
                                }`}
                              />
                            </button>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                            {expiringSoon && (
                              <span className="text-[11px] font-semibold text-amber-700">
                                Expiring soon
                              </span>
                            )}
                          </div>
                          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#6A6D6B] whitespace-nowrap">
                            <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{validityText}</span>
                          </p>
                        </div>
                      </td>

                      <td className="py-4 px-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {showRenew && (
                            <button
                              type="button"
                              disabled={renewingId === card.id}
                              onClick={() => onRenewCard(card)}
                              className="tr-btn-press px-3 py-1.5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] disabled:opacity-60 text-[#151617] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              {renewingId === card.id ? (
                                <Loader2
                                  className="w-3.5 h-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <RotateCw
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span>
                                {renewingId === card.id
                                  ? "Renewing..."
                                  : "Renew +1 Yr"}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(card)}
                            className="tr-btn-press px-3 py-1.5 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingId === card.id}
                            onClick={() => onDownloadQr(card)}
                            title="Download Print-Ready QR PNG"
                            className="tr-btn-press px-3 py-1.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {downloadingId === card.id ? (
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Download
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            )}
                            <span>PNG</span>
                          </button>
                          {card.deleted_at ? (
                            <button
                              type="button"
                              disabled={deletingId === card.id}
                              onClick={() => onRestore(card)}
                              className="tr-btn-press px-3.5 py-1.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {deletingId === card.id ? (
                                <Loader2
                                  className="w-3.5 h-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <RotateCcw
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span>Restore</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={deletingId === card.id}
                              onClick={() => onArchive(card)}
                              title="Move to Trash (Archive)"
                              aria-label={`Archive ${card.business_name}`}
                              className="p-2 rounded-full text-[#6A6D6B] hover:text-[#DC2626] hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              {deletingId === card.id ? (
                                <Loader2
                                  className="w-4 h-4 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Trash2
                                  className="w-4 h-4"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {hasMoreCards && (
            <div className="px-5 py-4 border-t border-[#E6E8E7] bg-[#F4F5F4]/40 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs text-[#6A6D6B]">
                Showing{" "}
                <span className="font-semibold text-[#151617]">
                  {cards.length}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-[#151617]">
                  {totalCount}
                </span>{" "}
                standees
              </p>
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="tr-btn-press px-4 py-2 rounded-full bg-white hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {loadingMore ? (
                  <>
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Loading...</span>
                  </>
                ) : (
                  <span>Load More (50/page)</span>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
