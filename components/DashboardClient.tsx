"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Nfc,
  Flame,
  Trophy,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  QrCode,
} from "lucide-react";
import { purgeClientEdgeCache } from "@/lib/edge-cache";
import { type Card } from "@/lib/types";
import {
  computeDashboardStats,
  formatLocalDateInput,
  formatShortSubscriptionDate,
  formatSubscriptionRange,
  getNextAnnualRenewalDate,
  getStandeeEffectiveStatus,
} from "@/lib/cards";
import { QR_MODES, describeCardDestination } from "@/lib/qr-modes";
import {
  formatCardsExportCsv,
  formatCardsExportJson,
} from "@/lib/cards-export";
import { exportBlobFile } from "@/lib/file-download";
import { createClient } from "@/lib/supabase/client";
import { downloadPrintReadyQrPng } from "@/lib/qr";
import { useOrigin } from "@/lib/useOrigin";
import { useEditorialReveal } from "@/lib/useEditorialReveal";
import { AppShell } from "./AppShell";
import { CardPreviewModal } from "./CardPreviewModal";
import { EditCardModal } from "./EditCardModal";
import {
  STANDEE_STATUS_BADGE_MAP,
  StandeeDirectorySection,
  type StandeeStatusFilter,
} from "./StandeeDirectorySection";
import { useToast } from "./ToastProvider";

const DASHBOARD_PAGE_SIZE = 50;

interface DashboardClientProps {
  initialCards: Card[];
  initialTotalCount?: number;
  initialLoadError?: string;
  userId: string;
  userEmail: string;
}

export function DashboardClient({
  initialCards,
  initialTotalCount,
  initialLoadError,
  userId,
  userEmail,
}: DashboardClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  const [cards, setCards] = useState<Card[]>(initialCards);
  const [loadedOffset, setLoadedOffset] = useState<number>(initialCards.length);
  const [totalCount, setTotalCount] = useState<number>(
    initialTotalCount ?? initialCards.length
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StandeeStatusFilter>("all");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [previewCard, setPreviewCard] = useState<Card | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"csv" | "json" | null>(
    null
  );

  useEditorialReveal(containerRef, `${statusFilter}-${cards.length}`);

  const hasMoreCards = loadedOffset < totalCount;

  useEffect(() => {
    if (!hasMoreCards) return;
    const cleaned = search.replace(/[%_,()]/g, " ").trim();
    if (cleaned.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from("cards")
          .select("*")
          .eq("user_id", userId)
          .or(
            `business_name.ilike.%${cleaned}%,slug.ilike.%${cleaned}%,client_phone.ilike.%${cleaned}%`
          )
          .order("created_at", { ascending: false })
          .limit(DASHBOARD_PAGE_SIZE);

        if (cancelled || !Array.isArray(data) || data.length === 0) return;
        setCards((prev) => {
          const map = new Map(prev.map((c) => [c.id, c]));
          for (const row of data as Card[]) {
            map.set(row.id, row);
          }
          return Array.from(map.values());
        });
      } catch {
        // Silent fallback to already-loaded cards
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, hasMoreCards, userId]);

  async function handleStatusFilterChange(nextFilter: StandeeStatusFilter) {
    setStatusFilter(nextFilter);
    if (nextFilter !== "trash" || !hasMoreCards) return;

    setLoadingTrash(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("cards")
        .select("*")
        .eq("user_id", userId)
        .not("deleted_at", "is", null)
        .order("created_at", { ascending: false })
        .limit(DASHBOARD_PAGE_SIZE);

      if (error || !Array.isArray(data) || data.length === 0) return;
      setCards((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        for (const row of data as Card[]) {
          map.set(row.id, row);
        }
        return Array.from(map.values());
      });
    } catch {
      // Ignore on pre-Phase-4 schema
    } finally {
      setLoadingTrash(false);
    }
  }

  async function handleLoadMoreCards() {
    if (loadingMore || !hasMoreCards) return;
    setLoadingMore(true);
    try {
      const supabase = createClient();
      const { data, count, error } = await supabase
        .from("cards")
        .select("*", { count: "exact" })
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .range(loadedOffset, loadedOffset + DASHBOARD_PAGE_SIZE - 1);

      if (error) throw error;
      const batch = Array.isArray(data) ? (data as Card[]) : [];
      setLoadedOffset((prev) => prev + batch.length);
      if (typeof count === "number") {
        setTotalCount(count);
      }
      if (batch.length > 0) {
        setCards((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          const merged = [...prev];
          for (const row of batch) {
            if (!seen.has(row.id)) {
              merged.push(row);
            }
          }
          return merged;
        });
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to load more standees.",
        "error"
      );
    } finally {
      setLoadingMore(false);
    }
  }

  const origin = useOrigin();
  const displayHost = origin.replace(/^https?:\/\//, "");
  const stats = useMemo(() => computeDashboardStats(cards), [cards]);

  const nonArchivedCards = useMemo(
    () => cards.filter((c) => !c.deleted_at),
    [cards]
  );

  const safeSpotlightIdx =
    nonArchivedCards.length > 0
      ? Math.min(spotlightIndex, nonArchivedCards.length - 1)
      : 0;
  const spotlightCard = nonArchivedCards[safeSpotlightIdx] ?? null;

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((card) => {
      const isArchived = Boolean(card.deleted_at);
      if (statusFilter === "trash") {
        if (!isArchived) return false;
      } else {
        if (isArchived) return false;
        const effectiveStatus = getStandeeEffectiveStatus(card);
        if (statusFilter !== "all" && effectiveStatus !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        card.business_name.toLowerCase().includes(q) ||
        card.slug.toLowerCase().includes(q) ||
        (card.client_phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [cards, search, statusFilter]);

  async function handleCopyLink(card: Card) {
    const url = `${origin}/${card.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(card.id);
      showToast(`Copied NFC link: ${displayHost}/${card.slug}`);
      setTimeout(() => setCopiedId((prev) => (prev === card.id ? null : prev)), 1800);
    } catch {
      showToast("Could not copy to clipboard.", "error");
    }
  }

  async function handleToggleActive(card: Card) {
    const nextActive = !card.is_active;
    setCards((prev) =>
      prev.map((c) => (c.id === card.id ? { ...c, is_active: nextActive } : c))
    );

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("cards")
        .update({ is_active: nextActive })
        .eq("id", card.id)
        .eq("user_id", userId);
      if (error) throw error;
      purgeClientEdgeCache("card", [card.slug]);
      showToast(
        nextActive
          ? `${card.business_name} is now Active.`
          : `${card.business_name} paused.`
      );
    } catch (err) {
      setCards((prev) =>
        prev.map((c) =>
          c.id === card.id ? { ...c, is_active: card.is_active } : c
        )
      );
      showToast(
        err instanceof Error ? err.message : "Failed to update status.",
        "error"
      );
    }
  }

  function getCardQrPayload(card: Card): string {
    const info = describeCardDestination(card.destination_url);
    return info.isOfflinePayload ? card.destination_url : `${origin}/${card.slug}`;
  }

  async function handleDownloadQr(card: Card) {
    setDownloadingId(card.id);
    try {
      const info = describeCardDestination(card.destination_url);
      const modeMeta = QR_MODES.find((m) => m.id === info.mode);
      const outcome = await downloadPrintReadyQrPng({
        url: getCardQrPayload(card),
        qrColor: card.qr_color || "#151617",
        logoUrl: card.logo_url,
        labelText: card.qr_label || `Review ${card.business_name}`,
        subtitleText: modeMeta?.printFooter,
        slug: card.slug,
      });
      if (outcome === "downloaded") {
        showToast(`Downloaded 1000×1200px PNG for ${card.business_name}.`);
      } else if (outcome === "shared") {
        showToast(`QR PNG saved / shared for ${card.business_name}.`);
      } else if (outcome === "sheet_opened") {
        showToast("Tap Save / Share Image to save your QR code.", "info");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export QR PNG.",
        "error"
      );
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleExportRecords(format: "csv" | "json") {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      let sourceCards = filteredCards;
      if (statusFilter === "all" && !search.trim() && hasMoreCards) {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("cards")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        if (!error && Array.isArray(data)) {
          sourceCards = (data as Card[]).filter((c) => !c.deleted_at);
        }
      }

      if (sourceCards.length === 0) {
        showToast("No matching standee records to export.", "info");
        return;
      }

      const exportRows = sourceCards.map((card) => {
        const dest = describeCardDestination(card.destination_url);
        return {
          card,
          origin,
          modeLabel: dest.modeLabel,
          effectiveStatus: getStandeeEffectiveStatus(card),
          destinationSummary: dest.displayUrl,
        };
      });

      const dateStamp = new Date().toISOString().slice(0, 10);
      const content =
        format === "csv"
          ? formatCardsExportCsv(exportRows)
          : formatCardsExportJson(exportRows);
      const mimeType =
        format === "csv"
          ? "text/csv;charset=utf-8"
          : "application/json;charset=utf-8";
      const blob = new Blob([content], { type: mimeType });

      await exportBlobFile({
        blob,
        filename: `qrnova-standees-${dateStamp}.${format}`,
        title: `QRNova Standees Export (${format.toUpperCase()})`,
      });

      showToast(
        `Exported ${exportRows.length} standee record(s) as ${format.toUpperCase()}.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export standee records.",
        "error"
      );
    } finally {
      setExportingFormat(null);
    }
  }

  async function handleArchive(card: Card) {
    if (
      !window.confirm(
        `Move "${card.business_name}" (/${card.slug}) to Trash? Its slug remains reserved and you can restore it anytime.`
      )
    ) {
      return;
    }

    const archivedAt = new Date().toISOString();
    setDeletingId(card.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("cards")
        .update({ deleted_at: archivedAt, is_active: false })
        .eq("id", card.id)
        .eq("user_id", userId);
      if (error) {
        if (error.code === "PGRST204" || error.code === "42703") {
          throw new Error(
            "Database is missing Phase 4 deleted_at column. Run 2026121503_phase4_db_qr_reliability.sql in Supabase first."
          );
        }
        throw error;
      }
      setCards((prev) =>
        prev.map((c) =>
          c.id === card.id
            ? { ...c, deleted_at: archivedAt, is_active: false }
            : c
        )
      );
      purgeClientEdgeCache("card", [card.slug]);
      showToast(`Moved ${card.business_name} to Trash.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to archive standee.",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleRestore(card: Card) {
    setDeletingId(card.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("cards")
        .update({ deleted_at: null, is_active: true })
        .eq("id", card.id)
        .eq("user_id", userId);
      if (error) throw error;
      setCards((prev) =>
        prev.map((c) =>
          c.id === card.id ? { ...c, deleted_at: null, is_active: true } : c
        )
      );
      purgeClientEdgeCache("card", [card.slug]);
      showToast(`Restored ${card.business_name} (/${card.slug}).`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to restore standee.",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleRenewCard(card: Card) {
    const nextEndDate = getNextAnnualRenewalDate(card.end_date);
    const nextStartDate = card.start_date || formatLocalDateInput();
    setRenewingId(card.id);

    setCards((prev) =>
      prev.map((c) =>
        c.id === card.id
          ? {
              ...c,
              start_date: nextStartDate,
              end_date: nextEndDate,
              is_active: true,
            }
          : c
      )
    );

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("cards")
        .update({
          start_date: nextStartDate,
          end_date: nextEndDate,
          is_active: true,
        })
        .eq("id", card.id)
        .eq("user_id", userId)
        .select()
        .single();

      if (error) {
        if (error.code === "PGRST204" || error.code === "42703") {
          throw new Error(
            "Database is missing start_date / end_date columns. Run supabase-subscription-migration.sql first."
          );
        }
        throw error;
      }

      setCards((prev) =>
        prev.map((c) => (c.id === card.id ? (data as Card) : c))
      );
      purgeClientEdgeCache("card", [card.slug]);
      showToast(
        `Renewed ${card.business_name} until ${formatShortSubscriptionDate(
          nextEndDate
        )}.`
      );
    } catch (err) {
      setCards((prev) => prev.map((c) => (c.id === card.id ? card : c)));
      showToast(
        err instanceof Error ? err.message : "Failed to renew standee.",
        "error"
      );
    } finally {
      setRenewingId(null);
    }
  }

  function cycleSpotlight(delta: number) {
    if (nonArchivedCards.length <= 1) return;
    setSpotlightIndex(
      (prev) => (prev + delta + nonArchivedCards.length) % nonArchivedCards.length
    );
  }

  return (
    <AppShell
      userEmail={userEmail}
      searchQuery={search}
      onSearchChange={setSearch}
    >
      <div ref={containerRef} className="space-y-6 pb-8">
        {initialLoadError && (
          <div
            role="alert"
            className="rounded-2xl border border-[#ECD0A6] bg-[#F5E0C0]/75 px-4 py-3 text-xs sm:text-sm font-medium text-[#151617]"
          >
            {initialLoadError}
          </div>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Top Stage: Editorial Title + Dark Charcoal Spotlight + 3 Workflow Cards */}
          <div className="xl:col-span-12 order-1 space-y-5">
            <div
              data-reveal-hero
              className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pt-1"
            >
              {/* Left Numeric Hierarchy */}
              <div className="md:col-span-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
                    QR &amp; NFC Standees
                  </span>
                  <h1 className="font-heading text-3xl sm:text-[34px] font-bold text-[#151617] tracking-[-0.03em] leading-[1.12]">
                    Client standees &amp; review links
                  </h1>
                </div>

                <div className="space-y-1">
                  <p className="font-heading text-5xl font-bold text-[#151617] tracking-[-0.04em] leading-none">
                    {stats.totalCards}
                  </p>
                  <p className="text-xs font-medium text-[#6A6D6B]">
                    {stats.activeCards} Active
                    {stats.expiredCards > 0
                      ? ` · ${stats.expiredCards} Expired`
                      : ""}{" "}
                    · {stats.pausedCards} Paused ·{" "}
                    {stats.totalScans.toLocaleString()} Scans
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/cards/new"
                    aria-label="Create new standee"
                    className="tr-btn-press w-11 h-11 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] flex items-center justify-center shadow-xs"
                    title="Create New Standee"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* Right Matte Charcoal Spotlight Card */}
              <div className="md:col-span-7 flex flex-col items-center gap-3">
                <div
                  data-spotlight-panel
                  className="w-full rounded-[28px] bg-gradient-to-br from-[#2B2C2F] via-[#212224] to-[#17181A] text-white p-6 shadow-[0_24px_48px_-20px_rgba(21,22,23,0.45)] flex flex-col justify-between min-h-[258px] relative overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-white text-[#151617] flex items-center justify-center shadow-sm shrink-0">
                      <Nfc className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-medium text-white/65">
                        {spotlightCard ? "Standee Scans" : "Total Scans"}
                      </p>
                      <p className="font-heading text-3xl font-bold tracking-tight leading-tight">
                        {spotlightCard
                          ? spotlightCard.scan_count.toLocaleString()
                          : stats.totalScans.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {spotlightCard ? (
                    (() => {
                      const spotlightStatus =
                        getStandeeEffectiveStatus(spotlightCard);
                      const spotlightMeta =
                        STANDEE_STATUS_BADGE_MAP[spotlightStatus];
                      return (
                        <div className="space-y-1.5 my-4">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/75 font-mono">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold ${spotlightMeta.darkBadgeClass}`}
                            >
                              {spotlightMeta.label}
                            </span>
                            <span className="truncate">
                              /{spotlightCard.slug}
                            </span>
                            <span className="text-white/40">·</span>
                            <span className="text-white/70 truncate">
                              {formatSubscriptionRange(
                                spotlightCard.start_date,
                                spotlightCard.end_date
                              )}
                            </span>
                          </div>
                          <h2 className="font-heading text-xl font-bold tracking-tight truncate">
                            {spotlightCard.business_name}
                          </h2>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="space-y-1.5 my-4">
                      <p className="text-[11px] font-medium text-[#D9C096]">
                        Ready to Deploy
                      </p>
                      <h2 className="font-heading text-xl font-bold tracking-tight">
                        Create your first standee link
                      </h2>
                    </div>
                  )}

                  <div className="flex items-end justify-between gap-3 pt-1">
                    {/* Warm Champagne Overlapping Progress Rings */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] text-white/60 block">
                        Routing Signal
                      </span>
                      <div className="flex items-center" aria-hidden="true">
                        <span className="w-8 h-8 rounded-full bg-[#D9C096]" />
                        <span className="w-7 h-7 -ml-2.5 rounded-full bg-[#AE9978]" />
                        <span className="w-6 h-6 -ml-2 rounded-full bg-[#7E705A]" />
                        <span className="w-5 h-5 -ml-1.5 rounded-full bg-[#544B3E]" />
                      </div>
                    </div>

                    {spotlightCard ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewCard(spotlightCard)}
                          className="tr-btn-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCard(spotlightCard)}
                          className="tr-btn-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-xs font-semibold cursor-pointer"
                        >
                          <span>Edit</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <Link
                        href="/cards/new"
                        className="tr-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-xs font-semibold"
                      >
                        <span>New Card</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Spotlight Cycle Pill */}
                {nonArchivedCards.length > 1 && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E6E8E7] shadow-xs">
                    <button
                      type="button"
                      onClick={() => cycleSpotlight(-1)}
                      aria-label="Previous standee spotlight"
                      className="p-1 text-[#6A6D6B] hover:text-[#151617] cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="text-[11px] font-semibold text-[#151617] font-mono">
                      {safeSpotlightIdx + 1} / {nonArchivedCards.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => cycleSpotlight(1)}
                      aria-label="Next standee spotlight"
                      className="p-1 text-[#6A6D6B] hover:text-[#151617] cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 3 Lower Workflow Summary Tiles */}
            <div
              data-reveal-hero
              className="grid grid-cols-1 sm:grid-cols-3 gap-3.5"
            >
              {/* Tile 1: Active vs Paused */}
              <div className="tr-card-lift bg-white rounded-[24px] p-4 border border-[#E6E8E7] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-9 h-9 rounded-full bg-[#F4F5F4] text-[#151617] flex items-center justify-center">
                    <Nfc className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span className="text-[11px] font-medium text-[#6A6D6B]">
                    Routing Fleet
                  </span>
                </div>
                <div>
                  <p className="font-heading text-sm font-bold text-[#151617]">
                    Instant Toggle
                  </p>
                  <p className="text-xs text-[#6A6D6B] mt-0.5">
                    Pause or update without reprinting
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="px-2.5 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
                    {stats.activeCards} Active
                  </span>
                  {stats.expiredCards > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                      {stats.expiredCards} Expired
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full bg-[#D6E2FA] text-[#151617] text-[11px] font-bold">
                    {stats.pausedCards} Paused
                  </span>
                </div>
              </div>

              {/* Tile 2: Top Performing Standee */}
              <div className="tr-card-lift bg-white rounded-[24px] p-4 border border-[#E6E8E7] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-9 h-9 rounded-full bg-[#F5E0C0] text-[#151617] flex items-center justify-center">
                    <Trophy className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span className="text-[11px] font-medium text-[#6A6D6B]">
                    Top Standee
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="font-heading text-sm font-bold text-[#151617] truncate">
                    {stats.topCard ? stats.topCard.business_name : "No standees yet"}
                  </p>
                  <p className="font-mono text-xs text-[#6A6D6B] mt-0.5">
                    {stats.topCard
                      ? `${stats.topCard.scan_count.toLocaleString()} scans`
                      : "0 scans"}
                  </p>
                </div>
                {stats.topCard ? (
                  <button
                    type="button"
                    onClick={() => setPreviewCard(stats.topCard)}
                    className="w-full py-1.5 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Open QR Card
                  </button>
                ) : (
                  <Link
                    href="/cards/new"
                    className="w-full text-center py-1.5 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-[11px] font-semibold transition-colors"
                  >
                    Create First
                  </Link>
                )}
              </div>

              {/* Tile 3: Lifetime Engagement & Billing */}
              <div className="tr-card-lift bg-white rounded-[24px] p-4 border border-[#E6E8E7] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-9 h-9 rounded-full bg-[#D6E2FA] text-[#151617] flex items-center justify-center">
                    <Flame className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span className="text-[11px] font-medium text-[#6A6D6B]">
                    Redirects
                  </span>
                </div>
                <div>
                  <p className="font-heading text-xl font-bold text-[#151617] leading-tight">
                    {stats.totalScans.toLocaleString()}
                  </p>
                  <p className="text-xs text-[#6A6D6B]">
                    Lifetime NFC &amp; QR taps
                  </p>
                </div>
              </div>
            </div>
          </div>

          <StandeeDirectorySection
            cards={cards}
            filteredCards={filteredCards}
            totalCount={totalCount}
            hasMoreCards={hasMoreCards}
            loadingMore={loadingMore}
            loadingTrash={loadingTrash}
            stats={stats}
            search={search}
            statusFilter={statusFilter}
            displayHost={displayHost}
            copiedId={copiedId}
            deletingId={deletingId}
            downloadingId={downloadingId}
            renewingId={renewingId}
            exportingFormat={exportingFormat}
            getCardQrPayload={getCardQrPayload}
            onSearchChange={setSearch}
            onStatusFilterChange={(f) => void handleStatusFilterChange(f)}
            onClearFilters={() => {
              setSearch("");
              setStatusFilter("all");
            }}
            onCopyLink={(card) => void handleCopyLink(card)}
            onToggleActive={(card) => void handleToggleActive(card)}
            onPreview={setPreviewCard}
            onEdit={setEditingCard}
            onDownloadQr={(card) => void handleDownloadQr(card)}
            onArchive={(card) => void handleArchive(card)}
            onRestore={(card) => void handleRestore(card)}
            onRenewCard={(card) => void handleRenewCard(card)}
            onLoadMore={() => void handleLoadMoreCards()}
            onExportCsv={() => void handleExportRecords("csv")}
            onExportJson={() => void handleExportRecords("json")}
          />
        </div>
      </div>

      {previewCard && (
        <CardPreviewModal
          card={previewCard}
          displayHost={displayHost}
          qrPayload={getCardQrPayload(previewCard)}
          downloading={downloadingId === previewCard.id}
          onClose={() => setPreviewCard(null)}
          onCopyLink={(card) => void handleCopyLink(card)}
          onDownloadQr={(card) => void handleDownloadQr(card)}
        />
      )}

      {editingCard && (
        <EditCardModal
          card={editingCard}
          userId={userId}
          origin={origin}
          onClose={() => setEditingCard(null)}
          onSaved={(updated) => {
            setCards((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            );
          }}
        />
      )}
    </AppShell>
  );
}
