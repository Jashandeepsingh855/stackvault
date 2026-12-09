"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Nfc,
  Flame,
  Trophy,
  PlusCircle,
  Search,
  Copy,
  Check,
  ExternalLink,
  Download,
  Trash2,
  Pencil,
  Loader2,
  X,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  Receipt,
  QrCode,
  Calendar,
  RotateCw,
} from "lucide-react";
import { Card, type StandeeEffectiveStatus } from "@/lib/types";
import {
  computeDashboardStats,
  formatLocalDateInput,
  formatShortSubscriptionDate,
  formatSubscriptionRange,
  getNextAnnualRenewalDate,
  getStandeeEffectiveStatus,
  isStandeeExpiringSoon,
} from "@/lib/cards";
import { QR_MODES, describeCardDestination } from "@/lib/qr-modes";
import {
  computeMonthlySalesBreakdown,
  computeServicePendingSummary,
  formatInr,
  formatInvoiceDate,
  type InvoiceRecord,
} from "@/lib/billing";
import { loadInvoices } from "@/lib/billing-store";
import { createClient } from "@/lib/supabase/client";
import { downloadPrintReadyQrPng } from "@/lib/qr";
import { useOrigin } from "@/lib/useOrigin";
import { useEditorialReveal } from "@/lib/useEditorialReveal";
import { AppShell } from "./AppShell";
import { QrCodePreview } from "./QrCodePreview";
import { EditCardModal } from "./EditCardModal";
import { useToast } from "./ToastProvider";

interface DashboardClientProps {
  initialCards: Card[];
  initialLoadError?: string;
  userId: string;
  userEmail: string;
}

type StatusFilter = "all" | StandeeEffectiveStatus;

const STATUS_BADGE_MAP: Record<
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

const SERVICE_CATEGORIES = [
  { key: "video_editing", label: "Video Editing", tone: "sand" as const },
  { key: "web_menu", label: "Websites & Menus", tone: "blue" as const },
  { key: "qr_nfc", label: "QR & NFC Cards", tone: "sand" as const },
  { key: "mixed", label: "Mixed Services", tone: "blue" as const },
] as const;

export function DashboardClient({
  initialCards,
  initialLoadError,
  userId,
  userEmail,
}: DashboardClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  const [cards, setCards] = useState<Card[]>(initialCards);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [previewCard, setPreviewCard] = useState<Card | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);

  useEditorialReveal(containerRef, `${statusFilter}-${cards.length}`);

  useEffect(() => {
    let active = true;
    void loadInvoices(userId).then((res) => {
      if (active) setInvoices(res.invoices);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const servicePending = useMemo(
    () => computeServicePendingSummary(invoices),
    [invoices]
  );
  const latestMonth = useMemo(
    () => computeMonthlySalesBreakdown(invoices)[0] ?? null,
    [invoices]
  );
  const totalPendingBalance = useMemo(
    () =>
      Object.values(servicePending).reduce(
        (sum, row) => sum + Number(row.pendingBalance || 0),
        0
      ),
    [servicePending]
  );

  useEffect(() => {
    if (!previewCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewCard(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewCard]);

  const origin = useOrigin();
  const displayHost = origin.replace(/^https?:\/\//, "");
  const stats = useMemo(() => computeDashboardStats(cards), [cards]);

  const safeSpotlightIdx =
    cards.length > 0 ? Math.min(spotlightIndex, cards.length - 1) : 0;
  const spotlightCard = cards[safeSpotlightIdx] ?? null;

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((card) => {
      const effectiveStatus = getStandeeEffectiveStatus(card);
      if (statusFilter !== "all" && effectiveStatus !== statusFilter) {
        return false;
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

  async function handleDelete(card: Card) {
    if (
      !window.confirm(
        `Delete "${card.business_name}" (/${card.slug})? Existing physical NFC cards pointing to this slug will stop redirecting.`
      )
    ) {
      return;
    }

    setDeletingId(card.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("cards")
        .delete()
        .eq("id", card.id)
        .eq("user_id", userId);
      if (error) throw error;
      setCards((prev) => prev.filter((c) => c.id !== card.id));
      showToast(`Deleted ${card.business_name}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete card.",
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
    if (cards.length <= 1) return;
    setSpotlightIndex((prev) => (prev + delta + cards.length) % cards.length);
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
        {/* Unified Asymmetric Grid: Mobile prioritizes Spotlight -> Standees -> Billing; Desktop shows Spotlight + Billing side-by-side then Standees */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Stage: Editorial Title + Dark Charcoal Spotlight + 3 Workflow Cards */}
          <div className="xl:col-span-7 order-1 xl:order-1 space-y-5">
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
                  <Link
                    href="/bills/new"
                    className="tr-btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold"
                  >
                    <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>New 3-Page Invoice</span>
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
                      const spotlightMeta = STATUS_BADGE_MAP[spotlightStatus];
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
                {cards.length > 1 && (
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
                      {safeSpotlightIdx + 1} / {cards.length}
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
                <Link
                  href="/bills"
                  className="w-full text-center py-1.5 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-[11px] font-semibold transition-colors"
                >
                  Open All Invoices
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: Elevated Stone Sheet — Services & Pending Billing (order-3 on mobile, order-2 on desktop) */}
          <aside
            data-reveal-hero
            aria-label="Service categories and pending billing"
            className="xl:col-span-5 order-3 xl:order-2 bg-[#EAECEB] rounded-[30px] p-5 sm:p-6 space-y-4"
          >
            <div className="w-10 h-1 rounded-full bg-[#B9BCBA] mx-auto" />

            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#151617] tracking-tight">
                  Services &amp; Pending Billing
                </h2>
                <p className="text-xs text-[#6A6D6B]">
                  {latestMonth
                    ? `${latestMonth.monthLabel} studio ledger`
                    : "Agency categories & balance summary"}
                </p>
              </div>
              <Link
                href="/tracker"
                className="tr-btn-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-[#151617] text-xs font-semibold shadow-xs shrink-0"
              >
                <span>Tracker</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {/* Twin Sand & Powder Blue Financial Tiles */}
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/tracker/sales"
                className="tr-card-lift p-3.5 rounded-2xl bg-[#F5E0C0] space-y-1 block"
              >
                <p className="text-[11px] font-semibold text-[#151617]/75">
                  Latest Collected
                </p>
                <p className="font-mono text-base sm:text-lg font-bold text-[#151617]">
                  {formatInr(latestMonth?.collectedAmount ?? 0)}
                </p>
              </Link>
              <Link
                href="/tracker"
                className="tr-card-lift p-3.5 rounded-2xl bg-[#D6E2FA] space-y-1 block"
              >
                <p className="text-[11px] font-semibold text-[#151617]/75">
                  Pending Balance
                </p>
                <p className="font-mono text-base sm:text-lg font-bold text-[#151617]">
                  {formatInr(totalPendingBalance)}
                </p>
              </Link>
            </div>

            {/* Category Cards inside Stone Sheet */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SERVICE_CATEGORIES.map((cat) => {
                const row = servicePending[cat.key];
                return (
                  <Link
                    key={cat.key}
                    href={`/tracker?category=${cat.key}`}
                    className="tr-card-lift bg-white rounded-[22px] p-4 border border-white/80 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#151617] truncate">
                        {cat.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold shrink-0 ${
                          cat.tone === "sand"
                            ? "bg-[#F5E0C0] text-[#151617]"
                            : "bg-[#D6E2FA] text-[#151617]"
                        }`}
                      >
                        {row.activeCount} active
                      </span>
                    </div>
                    <div>
                      <p className="font-mono text-base font-bold text-[#151617]">
                        {formatInr(row.pendingBalance)}
                      </p>
                      <p className="text-[11px] text-[#6A6D6B] mt-0.5">
                        Next:{" "}
                        {row.nextDeliveryDate
                          ? formatInvoiceDate(row.nextDeliveryDate)
                          : "None scheduled"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </aside>

          {/* Full Standee Fleet Directory (order-2 on mobile so users manage standees immediately) */}
          <section
            data-reveal-section
            className="xl:col-span-12 order-2 xl:order-3 bg-white rounded-[28px] border border-[#E6E8E7] overflow-hidden shadow-[0_14px_40px_-24px_rgba(21,22,23,0.12)]"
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
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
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

            <div className="relative w-full lg:max-w-xs">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter business, slug, or phone..."
                className="w-full pl-9 pr-3.5 py-2 bg-white rounded-full text-xs sm:text-sm text-[#151617] placeholder:text-[#6A6D6B] border border-[#E6E8E7] focus:border-[#151617] focus:outline-none transition-colors"
              />
            </div>
          </div>

          {filteredCards.length === 0 ? (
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
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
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
                  const statusMeta = STATUS_BADGE_MAP[effectiveStatus];
                  const expiringSoon = isStandeeExpiringSoon(card);
                  const showRenew =
                    effectiveStatus === "expired" || expiringSoon;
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
                                src={card.logo_url}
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
                            onClick={() => void handleToggleActive(card)}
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
                              onClick={() => void handleCopyLink(card)}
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
                            onClick={() => void handleRenewCard(card)}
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
                          onClick={() => setPreviewCard(card)}
                          className="py-2.5 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold cursor-pointer"
                        >
                          QR Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCard(card)}
                          className="py-2.5 px-3 rounded-full bg-[#D6E2FA]/75 hover:bg-[#D6E2FA] text-[#151617] text-xs font-semibold cursor-pointer"
                        >
                          Edit Card
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === card.id}
                          onClick={() => void handleDownloadQr(card)}
                          className="py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold cursor-pointer"
                        >
                          {downloadingId === card.id ? "Saving..." : "Download PNG"}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === card.id}
                          onClick={() => void handleDelete(card)}
                          aria-label={`Delete ${card.business_name}`}
                          className="py-2.5 px-3 rounded-full bg-white hover:bg-rose-50 border border-[#E6E8E7] text-[#DC2626] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {deletingId === card.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>Delete</span>
                        </button>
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
                      const initials = card.business_name
                        .slice(0, 2)
                        .toUpperCase();
                      const effectiveStatus = getStandeeEffectiveStatus(card);
                      const statusMeta = STATUS_BADGE_MAP[effectiveStatus];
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
                                    src={card.logo_url}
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
                                  onClick={() => void handleCopyLink(card)}
                                  title="Copy NFC Link"
                                  aria-label={`Copy link for ${card.business_name}`}
                                  className="p-0.5 rounded text-[#6A6D6B] hover:text-[#151617] transition-colors shrink-0 cursor-pointer"
                                >
                                  {copiedId === card.id ? (
                                    <Check className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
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
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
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
                                onClick={() => setPreviewCard(card)}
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
                                  onClick={() => void handleToggleActive(card)}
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
                                  onClick={() => void handleRenewCard(card)}
                                  className="tr-btn-press px-3 py-1.5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] disabled:opacity-60 text-[#151617] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                                onClick={() => setEditingCard(card)}
                                className="tr-btn-press px-3 py-1.5 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={downloadingId === card.id}
                                onClick={() => void handleDownloadQr(card)}
                                title="Download Print-Ready QR PNG"
                                className="tr-btn-press px-3 py-1.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                {downloadingId === card.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>PNG</span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === card.id}
                                onClick={() => void handleDelete(card)}
                                title="Delete Card"
                                aria-label={`Delete ${card.business_name}`}
                                className="p-2 rounded-full text-[#6A6D6B] hover:text-[#DC2626] hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                {deletingId === card.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
        </div>
      </div>

      {/* QR Preview Modal */}
      {previewCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-preview-modal-title"
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#151617]/45 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewCard(null);
          }}
        >
          <div className="w-full max-w-sm bg-[#F4F5F4] rounded-[30px] border border-white shadow-[0_24px_60px_-20px_rgba(21,22,23,0.32)] overflow-hidden">
            <div className="px-5 py-4 bg-white border-b border-[#E6E8E7] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="qr-preview-modal-title"
                  className="font-heading text-base font-bold text-[#151617] truncate"
                >
                  {previewCard.business_name}
                </h2>
                <p className="font-mono text-xs text-[#6A6D6B] truncate">
                  {displayHost}/{previewCard.slug}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                aria-label="Close QR preview"
                className="w-9 h-9 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center gap-4">
              <div className="p-4 rounded-[24px] bg-white border border-[#E6E8E7] shadow-xs">
                <QrCodePreview
                  url={getCardQrPayload(previewCard)}
                  color={previewCard.qr_color || "#151617"}
                  logoUrl={previewCard.logo_url}
                  size={215}
                />
              </div>

              <div className="space-y-1 w-full">
                <p className="font-heading text-sm font-bold text-[#151617] truncate">
                  {previewCard.qr_label || `Review ${previewCard.business_name}`}
                </p>
                {(() => {
                  const info = describeCardDestination(previewCard.destination_url);
                  if (info.isHttpLink) {
                    return (
                      <a
                        href={previewCard.destination_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 font-mono text-xs text-[#6A6D6B] hover:text-[#151617] hover:underline max-w-full"
                      >
                        <span className="truncate">{info.displayUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    );
                  }
                  return (
                    <p className="font-mono text-xs text-[#6A6D6B] truncate">
                      {info.modeLabel} · {info.displayUrl}
                    </p>
                  );
                })()}
              </div>

              <div className="w-full flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyLink(previewCard)}
                  className="tr-btn-press flex-1 py-2.5 px-3 rounded-full bg-white hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingId === previewCard.id}
                  onClick={() => void handleDownloadQr(previewCard)}
                  className="tr-btn-press flex-1 py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {downloadingId === previewCard.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Download PNG</span>
                </button>
              </div>
            </div>
          </div>
        </div>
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
