"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  X,
  ExternalLink,
  Save,
  Download,
  Loader2,
  Bolt,
  Store,
  Phone,
  Globe,
  ChevronDown,
  Code2,
} from "lucide-react";
import { Card, QR_COLOR_SWATCHES } from "@/lib/types";
import {
  RESERVED_SLUGS,
  isValidHexColor,
  normalizeDestinationUrl,
  sanitizeSlug,
  toDateInputString,
} from "@/lib/cards";
import { toCanonicalMediaReference } from "@/lib/media";
import { purgeClientEdgeCache } from "@/lib/edge-cache";
import {
  QR_MODES,
  describeCardDestination,
  isStructuredQrPayload,
  parseAllInOneHubPayload,
  serializeAllInOneHubPayload,
  validateAllInOneHub,
  type AllInOneServiceId,
} from "@/lib/qr-modes";
import { createClient } from "@/lib/supabase/client";
import { downloadPrintReadyQrPng } from "@/lib/qr";
import {
  AllInOneHubBuilder,
  hubFormToInput,
  hubPayloadToFormState,
  type AllInOneHubFormState,
} from "./AllInOneHubBuilder";
import { GoogleReviewLinkField } from "./GoogleReviewLinkField";
import { LogoUploader } from "./LogoUploader";
import { QrCodePreview } from "./QrCodePreview";
import { SubscriptionScheduleFields } from "./SubscriptionScheduleFields";
import { useToast } from "./ToastProvider";

interface EditCardModalProps {
  card: Card;
  userId: string;
  origin: string;
  onClose: () => void;
  onSaved: (updated: Card) => void;
}

export function EditCardModal({
  card,
  userId,
  origin,
  onClose,
  onSaved,
}: EditCardModalProps) {
  const { showToast } = useToast();
  const parsedInitialHub = parseAllInOneHubPayload(card.destination_url);
  const isAllInOneHub = Boolean(parsedInitialHub);

  const [businessName, setBusinessName] = useState(card.business_name);
  const [clientPhone, setClientPhone] = useState(card.client_phone ?? "");
  const [destinationUrl, setDestinationUrl] = useState(card.destination_url);
  const [hubForm, setHubForm] = useState<AllInOneHubFormState>(() =>
    hubPayloadToFormState(parsedInitialHub, card.business_name)
  );
  const [qrColor, setQrColor] = useState(card.qr_color || "#151617");
  const [hexInput, setHexInput] = useState(
    (card.qr_color || "#151617").toUpperCase()
  );
  const [qrLabel, setQrLabel] = useState(
    card.qr_label ?? `Review ${card.business_name}`
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(card.logo_url);
  const [isActive, setIsActive] = useState(card.is_active);
  const [startDate, setStartDate] = useState(() =>
    toDateInputString(card.start_date)
  );
  const [endDate, setEndDate] = useState(() => toDateInputString(card.end_date));
  const [renameUnlocked, setRenameUnlocked] = useState(false);
  const [editedSlug, setEditedSlug] = useState(card.slug);
  const [confirmAliasRedirect, setConfirmAliasRedirect] = useState(false);
  const [showRawPayload, setShowRawPayload] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const cardUrl = `${origin}/${card.slug}`;

  const destSummary = describeCardDestination(destinationUrl);
  const qrPayload = destSummary.isOfflinePayload ? card.destination_url : cardUrl;

  const liveHubInput = isAllInOneHub
    ? hubFormToInput(hubForm, logoUrl, businessName.trim() || card.business_name)
    : null;
  const liveHubValidation = liveHubInput ? validateAllInOneHub(liveHubInput) : null;
  const liveSerializedHub = liveHubInput
    ? serializeAllInOneHubPayload(liveHubInput)
    : null;

  function handleColorSelect(hex: string) {
    setQrColor(hex);
    setHexInput(hex.toUpperCase());
  }

  function handleHubPatch(patch: Partial<AllInOneHubFormState>) {
    setHubForm((prev) => ({ ...prev, ...patch }));
  }

  function handleToggleHubService(serviceId: AllInOneServiceId) {
    setHubForm((prev) => {
      const exists = prev.enabledServices.includes(serviceId);
      const next = exists
        ? prev.enabledServices.filter((s) => s !== serviceId)
        : [...prev.enabledServices, serviceId];
      return { ...prev, enabledServices: next };
    });
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const cleanName = businessName.trim();
    if (!cleanName) {
      showToast("Business name is required.", "error");
      return;
    }

    let safeUrl: string | null = null;
    if (isAllInOneHub) {
      const hubInput = hubFormToInput(hubForm, logoUrl, cleanName);
      const validation = validateAllInOneHub(hubInput);
      const serialized = serializeAllInOneHubPayload(hubInput);
      if (!validation.isValid || !serialized) {
        showToast(
          validation.validationMessage ||
            "Complete required fields for selected All-in-One services.",
          "error"
        );
        return;
      }
      safeUrl = serialized;
    } else {
      safeUrl = isStructuredQrPayload(destinationUrl)
        ? destinationUrl
        : normalizeDestinationUrl(destinationUrl);
      if (!safeUrl) {
        showToast("Enter a valid http:// or https:// destination URL.", "error");
        return;
      }
    }

    if (startDate && endDate && endDate < startDate) {
      showToast("End Date cannot be earlier than Start Date.", "error");
      return;
    }

    const finalColor = isValidHexColor(qrColor) ? qrColor : "#151617";
    const nextSlug = renameUnlocked ? sanitizeSlug(editedSlug) : card.slug;
    const isRenamingSlug =
      renameUnlocked && nextSlug !== card.slug;

    if (isRenamingSlug) {
      if (nextSlug.length < 2) {
        showToast("New slug must be at least 2 URL-safe characters.", "error");
        return;
      }
      if (RESERVED_SLUGS.has(nextSlug)) {
        showToast(`"/${nextSlug}" is a reserved system path.`, "error");
        return;
      }
      if (!confirmAliasRedirect) {
        showToast(
          "Confirm the permanent 308 redirect checkbox before renaming this slug.",
          "error"
        );
        return;
      }
    }

    const canonicalLogo = toCanonicalMediaReference(logoUrl);

    setSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("cards")
        .update({
          ...(isRenamingSlug ? { slug: nextSlug } : {}),
          business_name: cleanName,
          client_phone: clientPhone.trim() || null,
          destination_url: safeUrl,
          logo_url: canonicalLogo,
          qr_color: finalColor,
          qr_label: qrLabel.trim() || `Review ${cleanName}`,
          is_active: isActive,
          start_date: startDate || null,
          end_date: endDate || null,
        })
        .eq("id", card.id)
        .eq("user_id", userId)
        .select()
        .single();

      if (error) {
        if (error.code === "23505") {
          throw new Error(
            `Slug "/${nextSlug}" is already taken. Choose another slug.`
          );
        }
        if (error.code === "PGRST204" || error.code === "42703") {
          throw new Error(
            "Database is missing start_date / end_date columns. Run supabase-subscription-migration.sql in Supabase first."
          );
        }
        throw error;
      }

      if (isRenamingSlug) {
        await supabase
          .from("slug_aliases")
          .upsert(
            {
              old_slug: card.slug.toLowerCase(),
              target_type: "card",
              target_id: card.id,
              created_by: userId,
            },
            { onConflict: "old_slug" }
          )
          .then(() => undefined, () => undefined);
      }

      showToast(
        isRenamingSlug
          ? `Slug renamed to /${nextSlug} with 308 redirect from /${card.slug}.`
          : "Card updated and synced to cloud."
      );
      purgeClientEdgeCache(
        "card",
        isRenamingSlug ? [card.slug, nextSlug] : [card.slug]
      );
      onSaved(data as Card);
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update card.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadQr() {
    setDownloading(true);
    try {
      const modeMeta = QR_MODES.find((m) => m.id === destSummary.mode);
      const outcome = await downloadPrintReadyQrPng({
        url: qrPayload,
        qrColor,
        logoUrl,
        labelText: qrLabel.trim() || `Review ${businessName}`,
        subtitleText: modeMeta?.printFooter,
        slug: card.slug,
      });
      if (outcome === "downloaded") {
        showToast("Downloaded updated 1000×1200px print QR.");
      } else if (outcome === "shared") {
        showToast("Updated QR PNG saved / shared.");
      } else if (outcome === "sheet_opened") {
        showToast("Tap Save / Share Image to save your QR code.", "info");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not export PNG.",
        "error"
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#151617]/45 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-lenis-prevent
        className="relative w-full max-w-2xl bg-white rounded-[30px] border border-white shadow-[0_24px_60px_-20px_rgba(21,22,23,0.3)] overflow-hidden flex flex-col max-h-[calc(100vh-3rem)]"
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#E6E8E7] space-y-3 bg-[#F4F5F4]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#151617] tracking-tight">
                Edit Standee — {card.business_name}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="font-mono text-[11px] font-semibold bg-white text-[#151617] px-2.5 py-0.5 rounded-full border border-[#E6E8E7]">
                  /{card.slug}
                </span>
                <span className="text-[#B9BCBA]">·</span>
                <span className="font-mono text-[11px] text-[#6A6D6B]">
                  {card.scan_count} total scans
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-9 h-9 rounded-full bg-white hover:bg-[#EAECEB] text-[#151617] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="bg-[#F5E0C0]/65 border border-[#ECD0A6] p-3 rounded-2xl space-y-2 text-xs text-[#151617]">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <Bolt className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  <strong className="font-bold">Changes update immediately.</strong>{" "}
                  Printed acrylic standees and NFC tags keep the exact{" "}
                  <code className="font-mono">/{card.slug}</code> link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRenameUnlocked((p) => !p);
                  setEditedSlug(card.slug);
                  setConfirmAliasRedirect(false);
                }}
                className="shrink-0 text-[11px] font-bold text-[#0F766E] hover:underline cursor-pointer"
              >
                {renameUnlocked ? "Cancel Rename" : "Rename Slug"}
              </button>
            </div>

            {renameUnlocked && (
              <div className="pt-2 border-t border-[#ECD0A6] space-y-2">
                <div className="flex rounded-xl bg-white border border-[#ECD0A6] overflow-hidden">
                  <span className="inline-flex items-center px-2.5 py-1.5 bg-[#F4F5F4] font-mono text-xs text-[#6A6D6B] border-r border-[#ECD0A6]">
                    /
                  </span>
                  <input
                    type="text"
                    value={editedSlug}
                    onChange={(e) => setEditedSlug(sanitizeSlug(e.target.value))}
                    aria-label="New standee URL slug"
                    className="w-full px-2.5 py-1.5 font-mono text-xs text-[#151617] focus:outline-none"
                  />
                </div>
                <label className="flex items-start gap-2 text-[11px] text-[#151617] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmAliasRedirect}
                    onChange={(e) => setConfirmAliasRedirect(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Confirm rename: preserve{" "}
                    <code className="font-mono">/{card.slug}</code> via an HTTP 308
                    permanent redirect in <code className="font-mono">slug_aliases</code>.
                  </span>
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Form Body */}
        <form
          id="edit-card-form"
          onSubmit={handleSave}
          className="px-6 py-4 overflow-y-auto space-y-4 flex-1"
        >
          {/* Destination URL / All-in-One Hub Services / Mode Payload */}
          {isAllInOneHub ? (
            <div className="space-y-3 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#151617]">
                    Edit All-in-One Services &amp; Links
                  </p>
                  <p className="text-[11px] text-[#6A6D6B]">
                    Turn platforms ON/OFF or update any client link without reprinting.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#D6E2FA]/75 text-[#151617] text-[10px] font-bold shrink-0">
                  All-in-One Hub
                </span>
              </div>

              <AllInOneHubBuilder
                value={hubForm}
                onChange={handleHubPatch}
                onToggleService={handleToggleHubService}
                hideBusinessName
                variant="rows"
              />

              {/* Optional Collapsible Read-Only Raw Payload Preview */}
              <div className="pt-1 border-t border-[#E6E8E7]">
                <button
                  type="button"
                  aria-expanded={showRawPayload}
                  onClick={() => setShowRawPayload((p) => !p)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6A6D6B] hover:text-[#151617] cursor-pointer py-1"
                >
                  <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Advanced: Raw Payload</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showRawPayload ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {showRawPayload && (
                  <div className="mt-1.5 space-y-1">
                    {liveHubValidation && !liveHubValidation.isValid && (
                      <p className="text-[11px] font-medium text-[#B45309]">
                        {liveHubValidation.validationMessage}
                      </p>
                    )}
                    <input
                      type="text"
                      readOnly
                      aria-label="Read-only serialized Hub payload"
                      value={
                        liveSerializedHub ||
                        "Complete enabled service fields above to preview payload"
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E8E7] font-mono text-[11px] text-[#6A6D6B] select-all focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="edit-dest-url"
                  className="block text-xs font-semibold text-[#151617]"
                >
                  {destSummary.isHttpLink
                    ? "Destination URL *"
                    : `${destSummary.modeLabel} Payload *`}
                </label>
                <span className="px-2.5 py-0.5 rounded-full bg-[#D6E2FA]/75 text-[#151617] text-[10px] font-bold">
                  {destSummary.modeLabel}
                </span>
              </div>

              {destSummary.mode === "google_review" ? (
                <GoogleReviewLinkField
                  id="edit-dest-url"
                  value={destinationUrl}
                  onChange={setDestinationUrl}
                  required
                />
              ) : (
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Globe
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                      aria-hidden="true"
                    />
                    <input
                      id="edit-dest-url"
                      type={destSummary.isHttpLink ? "url" : "text"}
                      required
                      value={destinationUrl}
                      onChange={(e) => setDestinationUrl(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] font-mono text-xs text-[#151617] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                  </div>
                  {destSummary.isHttpLink && (
                    <a
                      href={normalizeDestinationUrl(destinationUrl) || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tr-btn-press px-3.5 py-2 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>Test</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-business-name"
                className="block text-xs font-semibold text-[#151617]"
              >
                Business Name *
              </label>
              <div className="relative">
                <Store
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                  aria-hidden="true"
                />
                <input
                  id="edit-business-name"
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-sm text-[#151617] focus:bg-white focus:border-[#151617] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-client-phone"
                className="block text-xs font-semibold text-[#151617]"
              >
                Client Phone / Notes
              </label>
              <div className="relative">
                <Phone
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                  aria-hidden="true"
                />
                <input
                  id="edit-client-phone"
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+91 98765 00000"
                  className="w-full pl-9 pr-3 py-2 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-sm text-[#151617] focus:bg-white focus:border-[#151617] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Logo Uploader */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#151617]">
              Business Logo (Center QR Badge)
            </label>
            <LogoUploader
              value={logoUrl}
              onChange={setLogoUrl}
              userId={userId}
            />
          </div>

          {/* QR Color & Label + Mini Live Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-1">
            <div className="sm:col-span-2 space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#151617]">
                  QR Dot Color
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {QR_COLOR_SWATCHES.map((swatch) => {
                    const selected =
                      qrColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => handleColorSelect(swatch.hex)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white text-xs font-semibold transition-all cursor-pointer ${
                          selected
                            ? "border-2 border-[#151617] text-[#151617]"
                            : "border border-[#E6E8E7] text-[#6A6D6B] hover:border-[#151617]/40"
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <span>{swatch.name}</span>
                      </button>
                    );
                  })}
                  <input
                    type="text"
                    maxLength={7}
                    value={hexInput}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setHexInput(val);
                      if (isValidHexColor(val)) setQrColor(val);
                    }}
                    aria-label="Custom QR hex color"
                    className="w-28 sm:w-20 px-2 py-1.5 rounded-full border border-[#E6E8E7] bg-[#F4F5F4] font-mono text-xs font-semibold text-center text-[#151617]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-qr-label"
                  className="block text-xs font-semibold text-[#151617]"
                >
                  QR Bottom Label
                </label>
                <input
                  id="edit-qr-label"
                  type="text"
                  value={qrLabel}
                  onChange={(e) => setQrLabel(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] text-sm text-[#151617] focus:bg-white focus:border-[#151617] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col items-center justify-center p-3 rounded-2xl border border-[#E6E8E7] bg-[#EAECEB]">
              <QrCodePreview
                url={qrPayload}
                color={qrColor}
                logoUrl={logoUrl}
                size={112}
              />
              <span className="mt-1.5 text-[10px] font-mono text-[#6A6D6B] truncate max-w-full">
                {qrLabel || `Review ${businessName}`}
              </span>
            </div>
          </div>

          {/* Subscription Plan & Expiry Dates */}
          <div className="space-y-1.5 pt-1">
            <span className="block text-xs font-semibold text-[#151617]">
              Plan &amp; Subscription Dates
            </span>
            <SubscriptionScheduleFields
              idPrefix="edit-card"
              startDate={startDate}
              endDate={endDate}
              isActive={isActive}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
              offlineNote={destSummary.isOfflinePayload}
            />
          </div>

          {/* Card Status Radio */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#151617]">
              Card Activation Status
            </span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsActive(true)}
                className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                  isActive
                    ? "border-[#ECD0A6] bg-[#F5E0C0]/65"
                    : "border-[#E6E8E7] bg-[#F4F5F4] hover:bg-[#EAECEB]"
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isActive ? "bg-[#0F766E]" : "bg-[#B9BCBA]"
                  }`}
                />
                <div>
                  <p className="text-xs font-bold text-[#151617]">Active</p>
                  <p className="text-[11px] text-[#6A6D6B]">
                    Standee link &amp; actions live
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsActive(false)}
                className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                  !isActive
                    ? "border-[#BDD1F6] bg-[#D6E2FA]/65"
                    : "border-[#E6E8E7] bg-[#F4F5F4] hover:bg-[#EAECEB]"
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    !isActive ? "bg-[#212224]" : "bg-[#B9BCBA]"
                  }`}
                />
                <div>
                  <p className="text-xs font-bold text-[#151617]">Paused</p>
                  <p className="text-[11px] text-[#6A6D6B]">
                    Shows fallback notice
                  </p>
                </div>
              </button>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#F4F5F4] border-t border-[#E6E8E7] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadQr}
            className="tr-btn-press px-4 py-2 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {downloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Download Updated QR PNG</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-white border border-[#E6E8E7] text-[#6A6D6B] hover:text-[#151617] hover:bg-[#EAECEB] text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-card-form"
              disabled={saving}
              className="tr-btn-press px-5 py-2 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{saving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
