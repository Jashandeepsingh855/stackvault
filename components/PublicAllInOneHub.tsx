"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  AtSign,
  Check,
  Copy,
  Download,
  Globe,
  IndianRupee,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Play,
  Share2,
  Star,
  ChevronDown,
} from "lucide-react";
import { exportBlobFile } from "@/lib/file-download";
import { resolvePublicMediaUrl } from "@/lib/media";
import {
  buildSafeMailtoHref,
  buildUpiAppLinks,
  buildVCardString,
  type ResolvedAllInOneHub,
  type UpiAppOption,
} from "@/lib/qr-modes";
import { UpiAppLogo } from "./UpiAppLogos";

interface PublicAllInOneHubProps {
  hub: ResolvedAllInOneHub;
  slug: string;
  embedded?: boolean;
}

export function PublicAllInOneHub({
  hub,
  slug,
  embedded = false,
}: PublicAllInOneHubProps) {
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [showUpiApps, setShowUpiApps] = useState(false);
  const [fallbackApp, setFallbackApp] = useState<UpiAppOption | null>(null);

  const upiAppLinks = hub.upi
    ? buildUpiAppLinks({
        upiId: hub.upi.upiId,
        payeeName: hub.upi.payeeName,
        fixedAmount: hub.upi.fixedAmount,
        note: hub.upi.note,
      })
    : null;

  const initials =
    hub.businessName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "TR";

  function handleDownloadVcf() {
    if (!hub.contact) return;
    const vcard = buildVCardString({
      fullName: hub.contact.fullName,
      role: hub.contact.role,
      phone: hub.contact.phone,
      whatsapp: hub.contact.whatsappPhone,
      email: hub.contact.email,
      websiteOrSocial: hub.contact.instagramUrl || hub.contact.websiteUrl,
      cityAddress: hub.contact.cityAddress,
    });
    if (!vcard) return;

    const blob = new Blob([vcard], { type: "text/vcard;charset=utf-8" });
    void exportBlobFile({
      blob,
      filename: `${slug || "contact"}.vcf`,
      title: hub.contact.fullName || hub.businessName || "Contact Card",
    });
  }

  async function handleCopyUpi() {
    if (!hub.upi?.upiId) return;
    try {
      await navigator.clipboard.writeText(hub.upi.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore if clipboard API unavailable
    }
  }

  function handleOpenUpiApp(app: UpiAppOption) {
    setFallbackApp(app);

    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const isIos =
      /iPad|iPhone|iPod/i.test(ua) ||
      (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);

    if (!isIos && !isAndroid) {
      window.open(app.playStoreUrl, "_blank", "noopener,noreferrer");
      return;
    }

    if (isAndroid) {
      // Android intent:// opens the selected app directly or falls back to Play Store natively
      window.location.assign(app.androidIntentUri);
      return;
    }

    // iOS: attempt app-specific scheme and redirect to Apple App Store if app did not open
    let appOpened = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      document.removeEventListener("visibilitychange", markOpened);
      window.removeEventListener("pagehide", markOpened);
      window.removeEventListener("blur", markOpened);
    };

    const markOpened = () => {
      if (document.hidden) {
        appOpened = true;
        cleanup();
      }
    };

    document.addEventListener("visibilitychange", markOpened);
    window.addEventListener("pagehide", markOpened);
    window.addEventListener("blur", markOpened);

    timer = setTimeout(() => {
      const opened = appOpened || document.hidden;
      cleanup();
      if (!opened) {
        window.location.assign(app.appStoreUrl);
      }
    }, 1400);

    window.location.assign(app.iosUri);
  }

  const card = (
    <div
      className={`w-full bg-[#F4F5F4] rounded-[32px] border border-white/85 shadow-[0_24px_64px_-24px_rgba(21,22,23,0.16)] ${
        embedded ? "p-3.5 space-y-3" : "max-w-md p-4 sm:p-5 space-y-3.5"
      }`}
    >
      {/* Airy Business Identity Header (Directly on Alabaster Surface) */}
      <header
        data-reveal-hero
        className="flex items-center gap-3.5 px-1 pt-0.5 pb-1"
      >
        <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-[#212224] text-[#F5E0C0] flex items-center justify-center overflow-hidden font-heading text-base font-extrabold shrink-0 shadow-xs">
          {resolvePublicMediaUrl(hub.logoUrl) ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={resolvePublicMediaUrl(hub.logoUrl) ?? undefined}
              alt={hub.businessName}
              className="w-full h-full object-contain bg-white p-1"
            />
          ) : (
            initials
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-lg sm:text-xl font-bold text-[#151617] tracking-tight truncate">
            {hub.businessName}
          </h1>
          {(hub.tagline || hub.contact?.cityAddress) && (
            <p className="text-xs text-[#6A6D6B] truncate flex items-center gap-1 mt-0.5">
              {hub.contact?.cityAddress && !hub.tagline && (
                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">
                {hub.tagline || hub.contact?.cityAddress}
              </span>
            </p>
          )}
        </div>

        <span className="px-3 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold shrink-0">
          {hub.enabledServices.length} Links
        </span>
      </header>

      {/* Primary Action: Google Review */}
      {hub.googleReviewUrl && (
        <a
          data-reveal-hero
          href={hub.googleReviewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tr-btn-press rounded-[22px] bg-[#212224] hover:bg-[#151617] text-white px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#F5E0C0] text-[#151617] flex items-center justify-center shrink-0">
              <Star
                className="w-4 h-4 fill-amber-500 text-amber-600"
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold leading-snug">
                Rate Us on Google Reviews
              </p>
              <p className="text-[11px] text-white/65 truncate mt-0.5">
                Tap to leave a 5-star review
              </p>
            </div>
          </div>
          <ArrowUpRight
            className="w-4 h-4 text-[#F5E0C0] shrink-0"
            aria-hidden="true"
          />
        </a>
      )}

      {/* WhatsApp & Instagram Strip */}
      {(hub.whatsapp || hub.instagram) && (
        <div
          data-reveal-hero
          className={`grid gap-2.5 ${
            hub.whatsapp && hub.instagram ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          {hub.whatsapp && (
            <a
              href={hub.whatsapp.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`tr-card-lift rounded-[22px] bg-[#F5E0C0] py-3 flex items-center justify-between gap-2 min-w-0 ${
                embedded ? "px-2.5" : "px-3.5"
              }`}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#212224] text-[#F5E0C0] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-bold text-[#151617] leading-tight truncate">
                    WhatsApp
                  </p>
                  <p className="font-mono text-[10px] text-[#151617]/75 truncate">
                    {hub.whatsapp.phone}
                  </p>
                </div>
              </div>
              {!embedded && (
                <ArrowUpRight
                  className="w-3.5 h-3.5 text-[#151617]/65 shrink-0"
                  aria-hidden="true"
                />
              )}
            </a>
          )}

          {hub.instagram && (
            <a
              href={hub.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`tr-card-lift rounded-[22px] bg-[#D6E2FA] py-3 flex items-center justify-between gap-2 min-w-0 ${
                embedded ? "px-2.5" : "px-3.5"
              }`}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white text-[#151617] flex items-center justify-center shrink-0">
                  <AtSign className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-bold text-[#151617] leading-tight truncate">
                    Instagram
                  </p>
                  <p className="font-mono text-[10px] text-[#151617]/75 truncate">
                    @{hub.instagram.username}
                  </p>
                </div>
              </div>
              {!embedded && (
                <ArrowUpRight
                  className="w-3.5 h-3.5 text-[#151617]/65 shrink-0"
                  aria-hidden="true"
                />
              )}
            </a>
          )}
        </div>
      )}

      {/* Save Contact & Call Block */}
      {hub.contact && (
        <div
          data-reveal-hero
          className="bg-white rounded-[22px] border border-[#E6E8E7] px-4 py-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#151617]">Contact</span>
            <span className="font-mono text-[11px] text-[#6A6D6B] truncate">
              {hub.contact.phone}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadVcf}
              className="tr-btn-press flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Download
                className="w-3.5 h-3.5 text-[#F5E0C0] shrink-0"
                aria-hidden="true"
              />
              <span>Save Contact</span>
            </button>
            <a
              href={`tel:${hub.contact.phone}`}
              className="tr-btn-press flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Call Now</span>
            </a>
          </div>

          {buildSafeMailtoHref(hub.contact.email) && (
            <a
              href={buildSafeMailtoHref(hub.contact.email) ?? undefined}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F4F5F4] hover:bg-[#EAECEB] text-[11px] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-[#6A6D6B] font-medium">
                <Mail className="w-3 h-3" aria-hidden="true" />
                <span>Email</span>
              </span>
              <span className="font-semibold text-[#151617] truncate">
                {hub.contact.email}
              </span>
            </a>
          )}
        </div>
      )}

      {/* UPI Payment Block */}
      {hub.upi && (
        <div
          data-reveal-hero
          className="bg-white rounded-[22px] border border-[#E6E8E7] px-4 py-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[#F5E0C0] text-[#151617] flex items-center justify-center shrink-0">
                <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <span className="text-xs font-bold text-[#151617] whitespace-nowrap">
                UPI Pay{hub.upi.fixedAmount ? ` · ₹${hub.upi.fixedAmount}` : ""}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#6A6D6B] truncate">
              {hub.upi.upiId}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              aria-expanded={showUpiApps}
              onClick={() => setShowUpiApps((prev) => !prev)}
              className="tr-btn-press flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <IndianRupee
                className="w-3.5 h-3.5 text-[#F5E0C0] shrink-0"
                aria-hidden="true"
              />
              <span>Pay via App</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#F5E0C0] transition-transform shrink-0 ${
                  showUpiApps ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="tr-btn-press flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {copiedUpi ? (
                <>
                  <Check
                    className="w-3.5 h-3.5 text-[#0F766E] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Copied ✓</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy UPI ID</span>
                </>
              )}
            </button>
          </div>

          {showUpiApps && upiAppLinks && hub.upi && (
            <div className="rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-[#151617]">
                  Choose your UPI app
                </p>
                <span className="text-[10px] font-medium text-[#6A6D6B]">
                  Redirects to store if not installed
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {upiAppLinks.apps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    aria-label={`Pay with ${app.name}`}
                    onClick={() => handleOpenUpiApp(app)}
                    className="tr-btn-press flex items-center justify-center px-3 py-2.5 rounded-xl bg-white hover:bg-[#EAECEB]/75 border border-[#E6E8E7] cursor-pointer"
                  >
                    <UpiAppLogo appId={app.id} />
                  </button>
                ))}
              </div>

              {fallbackApp && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#E6E8E7] text-[11px]">
                  <span className="font-medium text-[#6A6D6B]">
                    Need {fallbackApp.name}?
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={fallbackApp.appStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#151617] underline decoration-[#B9BCBA] hover:decoration-[#151617]"
                    >
                      App Store
                    </a>
                    <span className="text-[#B9BCBA]">·</span>
                    <a
                      href={fallbackApp.playStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#151617] underline decoration-[#B9BCBA] hover:decoration-[#151617]"
                    >
                      Play Store
                    </a>
                  </div>
                </div>
              )}

              <a
                href={upiAppLinks.generic}
                className="tr-btn-press flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white hover:bg-[#EAECEB]/75 border border-[#E6E8E7] text-[11px] font-semibold text-[#6A6D6B] hover:text-[#151617]"
              >
                <span>Other UPI App (Android Chooser)</span>
                <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Extended Social Channels */}
      {(() => {
        const extraSocialLinks = [
          hub.facebook && {
            key: "facebook",
            label: "Facebook",
            sub: hub.facebook.displayHandle,
            url: hub.facebook.url,
            icon: Share2,
            badgeClass: "bg-[#E7F0FF] text-[#1D4ED8]",
          },
          hub.youtube && {
            key: "youtube",
            label: "YouTube",
            sub: hub.youtube.displayHandle,
            url: hub.youtube.url,
            icon: Play,
            badgeClass: "bg-[#FEE2E2] text-[#DC2626]",
          },
          hub.xTwitter && {
            key: "x_twitter",
            label: "X / Twitter",
            sub: hub.xTwitter.displayHandle,
            url: hub.xTwitter.url,
            icon: AtSign,
            badgeClass: "bg-[#EAECEB] text-[#151617]",
          },
          hub.customSocial && {
            key: "social_link",
            label: hub.customSocial.label,
            sub: hub.customSocial.url.replace(/^https?:\/\//, ""),
            url: hub.customSocial.url,
            icon: Link2,
            badgeClass: "bg-[#F5E0C0] text-[#151617]",
          },
        ].filter(Boolean) as Array<{
          key: string;
          label: string;
          sub: string;
          url: string;
          icon: typeof Share2;
          badgeClass: string;
        }>;

        if (extraSocialLinks.length === 0) return null;

        return (
          <div
            data-reveal-hero
            className={`grid gap-2.5 ${
              extraSocialLinks.length > 1 && !embedded
                ? "grid-cols-2"
                : "grid-cols-1"
            }`}
          >
            {extraSocialLinks.map((social, idx) => {
              const Icon = social.icon;
              const spanFull =
                extraSocialLinks.length > 1 &&
                !embedded &&
                extraSocialLinks.length % 2 === 1 &&
                idx === extraSocialLinks.length - 1;
              return (
                <a
                  key={social.key}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`tr-card-lift bg-white rounded-[22px] border border-[#E6E8E7] px-3.5 py-3 flex items-center justify-between gap-2 min-w-0 ${
                    spanFull ? "col-span-2" : ""
                  }`}
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${social.badgeClass}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#151617] truncate">
                        {social.label}
                      </p>
                      <p className="text-[10px] text-[#6A6D6B] truncate font-mono">
                        {social.sub}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 text-[#6A6D6B] shrink-0"
                    aria-hidden="true"
                  />
                </a>
              );
            })}
          </div>
        );
      })()}

      {/* Website / Menu Row */}
      {hub.website && (
        <a
          data-reveal-hero
          href={hub.website.url}
          target="_blank"
          rel="noopener noreferrer"
          className="tr-card-lift bg-white rounded-[22px] border border-[#E6E8E7] px-4 py-3 flex items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#D6E2FA] text-[#151617] flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#151617] truncate">
                {hub.website.label}
              </p>
              <p className="text-[10px] text-[#6A6D6B] truncate font-mono">
                {hub.website.url.replace(/^https?:\/\//, "")}
              </p>
            </div>
          </div>
          <ArrowUpRight
            className="w-3.5 h-3.5 text-[#6A6D6B] shrink-0"
            aria-hidden="true"
          />
        </a>
      )}

      <p className="text-center text-[11px] font-medium text-[#6A6D6B] pt-0.5">
        Tap any option · Powered by <span className="font-semibold text-[#151617]">QRNova</span>
      </p>
    </div>
  );

  if (embedded) {
    return card;
  }

  return (
    <main className="min-h-dvh bg-[#E4E6E5] text-[#151617] flex items-center justify-center p-3.5 sm:p-6">
      {card}
    </main>
  );
}
