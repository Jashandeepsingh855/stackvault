"use client";

import {
  AtSign,
  Check,
  Contact2,
  Globe,
  IndianRupee,
  Link2,
  MessageSquare,
  Play,
  Share2,
  Star,
} from "lucide-react";
import {
  ALL_IN_ONE_SERVICES,
  normalizeFacebookProfile,
  normalizeInstagramProfile,
  normalizeTwitterProfile,
  normalizeYouTubeProfile,
  type AllInOneHubInput,
  type AllInOneServiceId,
  type ResolvedAllInOneHub,
} from "@/lib/qr-modes";
import { GoogleReviewLinkField } from "./GoogleReviewLinkField";

export interface AllInOneHubFormState {
  businessName: string;
  tagline: string;
  enabledServices: AllInOneServiceId[];
  googleReviewUrl: string;
  contactName: string;
  contactPhone: string;
  contactRole: string;
  contactEmail: string;
  contactCity: string;
  whatsappSameAsContact: boolean;
  whatsappPhone: string;
  whatsappMessage: string;
  instagramHandleOrUrl: string;
  facebookInput: string;
  youtubeInput: string;
  twitterInput: string;
  socialLabel: string;
  socialUrl: string;
  upiId: string;
  upiPayeeName: string;
  upiAmount: string;
  upiNote: string;
  websiteLabel: string;
  websiteUrl: string;
}

export const INITIAL_ALL_IN_ONE_STATE: AllInOneHubFormState = {
  businessName: "",
  tagline: "",
  enabledServices: ["google_review", "contact", "whatsapp", "instagram"],
  googleReviewUrl: "",
  contactName: "",
  contactPhone: "+91 ",
  contactRole: "",
  contactEmail: "",
  contactCity: "",
  whatsappSameAsContact: true,
  whatsappPhone: "+91 ",
  whatsappMessage: "Hi! I scanned your QR standee and would like to connect.",
  instagramHandleOrUrl: "",
  facebookInput: "",
  youtubeInput: "",
  twitterInput: "",
  socialLabel: "",
  socialUrl: "",
  upiId: "",
  upiPayeeName: "",
  upiAmount: "",
  upiNote: "",
  websiteLabel: "View Menu / Website",
  websiteUrl: "",
};

export function hubPayloadToFormState(
  parsed: ResolvedAllInOneHub | null,
  fallbackName = ""
): AllInOneHubFormState {
  if (!parsed) {
    return {
      ...INITIAL_ALL_IN_ONE_STATE,
      businessName: fallbackName,
    };
  }

  const sameWa = Boolean(
    parsed.contact?.phone &&
      parsed.whatsapp?.phone &&
      parsed.contact.phone === parsed.whatsapp.phone
  );

  return {
    businessName: parsed.businessName || fallbackName,
    tagline: parsed.tagline ?? "",
    enabledServices: [...parsed.enabledServices],
    googleReviewUrl: parsed.googleReviewUrl ?? "",
    contactName:
      parsed.contact?.fullName && parsed.contact.fullName !== parsed.businessName
        ? parsed.contact.fullName
        : "",
    contactPhone: parsed.contact?.phone ?? "+91 ",
    contactRole: parsed.contact?.role ?? "",
    contactEmail: parsed.contact?.email ?? "",
    contactCity: parsed.contact?.cityAddress ?? "",
    whatsappSameAsContact: sameWa,
    whatsappPhone: parsed.whatsapp?.phone ?? "+91 ",
    whatsappMessage:
      parsed.whatsapp?.message ?? INITIAL_ALL_IN_ONE_STATE.whatsappMessage,
    instagramHandleOrUrl: parsed.instagram ? `@${parsed.instagram.username}` : "",
    facebookInput: parsed.facebook?.url ?? "",
    youtubeInput: parsed.youtube?.url ?? "",
    twitterInput: parsed.xTwitter?.url ?? "",
    socialLabel: parsed.customSocial?.label ?? "",
    socialUrl: parsed.customSocial?.url ?? "",
    upiId: parsed.upi?.upiId ?? "",
    upiPayeeName: parsed.upi?.payeeName ?? "",
    upiAmount: parsed.upi?.fixedAmount ?? "",
    upiNote: parsed.upi?.note ?? "",
    websiteLabel: parsed.website?.label ?? "View Menu / Website",
    websiteUrl: parsed.website?.url ?? "",
  };
}

export function hubFormToInput(
  form: AllInOneHubFormState,
  logoUrl?: string | null,
  overrideBusinessName?: string
): AllInOneHubInput {
  const effectiveWhatsappPhone =
    form.enabledServices.includes("contact") && form.whatsappSameAsContact
      ? form.contactPhone
      : form.whatsappPhone;

  return {
    businessName: overrideBusinessName ?? form.businessName,
    tagline: form.tagline,
    logoUrl,
    enabledServices: form.enabledServices,
    googleReviewUrl: form.googleReviewUrl,
    contactName: form.contactName,
    contactPhone: form.contactPhone,
    contactRole: form.contactRole,
    contactEmail: form.contactEmail,
    contactCity: form.contactCity,
    whatsappPhone: effectiveWhatsappPhone,
    whatsappMessage: form.whatsappMessage,
    instagramHandleOrUrl: form.instagramHandleOrUrl,
    facebookInput: form.facebookInput,
    youtubeInput: form.youtubeInput,
    twitterInput: form.twitterInput,
    socialLabel: form.socialLabel,
    socialUrl: form.socialUrl,
    upiId: form.upiId,
    upiPayeeName: form.upiPayeeName,
    upiAmount: form.upiAmount,
    upiNote: form.upiNote,
    websiteLabel: form.websiteLabel,
    websiteUrl: form.websiteUrl,
  };
}

const SERVICE_ICONS: Record<AllInOneServiceId, typeof Star> = {
  google_review: Star,
  contact: Contact2,
  whatsapp: MessageSquare,
  instagram: AtSign,
  facebook: Share2,
  youtube: Play,
  x_twitter: AtSign,
  social_link: Link2,
  upi: IndianRupee,
  website: Globe,
};

const SERVICE_ICON_ACCENTS: Record<AllInOneServiceId, string> = {
  google_review: "text-amber-500",
  contact: "text-[#0F766E]",
  whatsapp: "text-[#0F766E]",
  instagram: "text-[#BE185D]",
  facebook: "text-[#1D4ED8]",
  youtube: "text-[#DC2626]",
  x_twitter: "text-[#151617]",
  social_link: "text-[#151617]",
  upi: "text-[#151617]",
  website: "text-[#151617]",
};

interface AllInOneHubBuilderProps {
  value: AllInOneHubFormState;
  onChange: (patch: Partial<AllInOneHubFormState>) => void;
  onToggleService: (serviceId: AllInOneServiceId) => void;
  hideBusinessName?: boolean;
  variant?: "chips" | "rows";
}

export function AllInOneHubBuilder({
  value,
  onChange,
  onToggleService,
  hideBusinessName = false,
  variant = "chips",
}: AllInOneHubBuilderProps) {
  const enabledSet = new Set(value.enabledServices);
  const visibleServices = ALL_IN_ONE_SERVICES.filter(
    (s) => s.id !== "upi" || enabledSet.has("upi")
  );
  const igPreview = normalizeInstagramProfile(value.instagramHandleOrUrl);
  const fbPreview = normalizeFacebookProfile(value.facebookInput);
  const ytPreview = normalizeYouTubeProfile(value.youtubeInput);
  const twPreview = normalizeTwitterProfile(value.twitterInput);

  function renderServiceBody(serviceId: AllInOneServiceId) {
    switch (serviceId) {
      case "google_review":
        return (
          <GoogleReviewLinkField
            id="hub-google-review-url"
            value={value.googleReviewUrl}
            onChange={(nextUrl) => onChange({ googleReviewUrl: nextUrl })}
            required
            compact
          />
        );

      case "contact":
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              aria-label="Contact Phone Number"
              value={value.contactPhone}
              onChange={(e) => onChange({ contactPhone: e.target.value })}
              placeholder="Phone: +91 98765 43210 *"
              className="w-full px-3 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="text"
              aria-label="Contact Person Name"
              value={value.contactName}
              onChange={(e) => onChange({ contactName: e.target.value })}
              placeholder={
                value.businessName.trim()
                  ? `Contact Name (default: ${value.businessName.trim()})`
                  : "Contact Name (optional)"
              }
              className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="text"
              aria-label="Contact Role or Title"
              value={value.contactRole}
              onChange={(e) => onChange({ contactRole: e.target.value })}
              placeholder="Role / Title (optional)"
              className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="email"
              aria-label="Contact Email"
              value={value.contactEmail}
              onChange={(e) => onChange({ contactEmail: e.target.value })}
              placeholder="Email (optional)"
              className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="text"
              aria-label="City or Address"
              value={value.contactCity}
              onChange={(e) => onChange({ contactCity: e.target.value })}
              placeholder="City / Address (optional)"
              className="w-full sm:col-span-2 px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
          </div>
        );

      case "whatsapp":
        return (
          <div className="space-y-2">
            {enabledSet.has("contact") && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onChange({ whatsappSameAsContact: !value.whatsappSameAsContact })
                  }
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                    value.whatsappSameAsContact
                      ? "bg-[#F5E0C0] text-[#151617]"
                      : "bg-[#EAECEB] text-[#6A6D6B]"
                  }`}
                >
                  {value.whatsappSameAsContact ? "Same as Contact ✓" : "Custom Number"}
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {enabledSet.has("contact") && value.whatsappSameAsContact ? (
                <div className="px-3 py-2 rounded-xl bg-[#EAECEB]/65 border border-[#E6E8E7] font-mono text-xs text-[#6A6D6B] flex items-center">
                  Uses Contact: {value.contactPhone || "+91"}
                </div>
              ) : (
                <input
                  type="tel"
                  required
                  aria-label="WhatsApp Phone Number"
                  value={value.whatsappPhone}
                  onChange={(e) => onChange({ whatsappPhone: e.target.value })}
                  placeholder="WhatsApp: +91 98765 43210 *"
                  className="w-full px-3 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                />
              )}
              <input
                type="text"
                aria-label="Pre-filled WhatsApp Message"
                value={value.whatsappMessage}
                onChange={(e) => onChange({ whatsappMessage: e.target.value })}
                placeholder="Pre-filled greeting message"
                className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
              />
            </div>
          </div>
        );

      case "instagram":
        return (
          <div className="space-y-1.5">
            <input
              type="text"
              required
              aria-label="Instagram Handle or URL"
              value={value.instagramHandleOrUrl}
              onChange={(e) => onChange({ instagramHandleOrUrl: e.target.value })}
              placeholder="@royalspicekitchen or https://instagram.com/royalspicekitchen"
              className="w-full px-3.5 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            {igPreview && (
              <p className="text-[11px] font-mono text-[#0F766E]">
                → {igPreview.url}
              </p>
            )}
          </div>
        );

      case "facebook":
        return (
          <div className="space-y-1.5">
            <input
              type="text"
              required
              aria-label="Facebook Page Handle or URL"
              value={value.facebookInput}
              onChange={(e) => onChange({ facebookInput: e.target.value })}
              placeholder="royalspicekitchen or https://facebook.com/royalspicekitchen"
              className="w-full px-3.5 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            {fbPreview && (
              <p className="text-[11px] font-mono text-[#0F766E]">
                → {fbPreview.url}
              </p>
            )}
          </div>
        );

      case "youtube":
        return (
          <div className="space-y-1.5">
            <input
              type="text"
              required
              aria-label="YouTube Handle or URL"
              value={value.youtubeInput}
              onChange={(e) => onChange({ youtubeInput: e.target.value })}
              placeholder="@royalspicekitchen or https://youtube.com/@royalspicekitchen"
              className="w-full px-3.5 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            {ytPreview && (
              <p className="text-[11px] font-mono text-[#0F766E]">
                → {ytPreview.url}
              </p>
            )}
          </div>
        );

      case "x_twitter":
        return (
          <div className="space-y-1.5">
            <input
              type="text"
              required
              aria-label="X or Twitter Handle or URL"
              value={value.twitterInput}
              onChange={(e) => onChange({ twitterInput: e.target.value })}
              placeholder="@royalspice or https://x.com/royalspice"
              className="w-full px-3.5 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            {twPreview && (
              <p className="text-[11px] font-mono text-[#0F766E]">
                → {twPreview.url}
              </p>
            )}
          </div>
        );

      case "social_link":
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              aria-label="Custom Social Label"
              value={value.socialLabel}
              onChange={(e) => onChange({ socialLabel: e.target.value })}
              placeholder="Label (e.g. LinkedIn, TikTok)"
              className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="url"
              required
              aria-label="Custom Social URL"
              value={value.socialUrl}
              onChange={(e) => onChange({ socialUrl: e.target.value })}
              placeholder="https://linkedin.com/company/... *"
              className="w-full px-3 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
          </div>
        );

      case "upi":
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              aria-label="Payee UPI ID"
              value={value.upiId}
              onChange={(e) => onChange({ upiId: e.target.value })}
              placeholder="UPI ID: business@okaxis *"
              className="w-full px-3 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="text"
              aria-label="UPI Payee Name"
              value={value.upiPayeeName}
              onChange={(e) => onChange({ upiPayeeName: e.target.value })}
              placeholder={
                value.businessName.trim()
                  ? `Payee Name (default: ${value.businessName.trim()})`
                  : "Payee Name (optional)"
              }
              className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="number"
              min="1"
              step="0.01"
              aria-label="Fixed UPI Amount"
              value={value.upiAmount}
              onChange={(e) => onChange({ upiAmount: e.target.value })}
              placeholder="Fixed Amount ₹ (optional)"
              className="w-full px-3 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="text"
              aria-label="UPI Note"
              value={value.upiNote}
              onChange={(e) => onChange({ upiNote: e.target.value })}
              placeholder="Transaction note (optional)"
              className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
          </div>
        );

      case "website":
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              aria-label="Website Button Label"
              value={value.websiteLabel}
              onChange={(e) => onChange({ websiteLabel: e.target.value })}
              placeholder="Button label (e.g. View Menu)"
              className="w-full px-3 py-2 rounded-xl text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
            <input
              type="url"
              required
              aria-label="Website URL"
              value={value.websiteUrl}
              onChange={(e) => onChange({ websiteUrl: e.target.value })}
              placeholder="https://yourbusiness.com/menu *"
              className="w-full px-3 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
          </div>
        );
    }
  }

  return (
    <div className="space-y-4">
      {/* Client Identity */}
      <div
        className={`grid grid-cols-1 ${
          hideBusinessName ? "" : "md:grid-cols-2"
        } gap-3.5`}
      >
        {!hideBusinessName && (
          <div className="space-y-1.5">
            <label
              htmlFor="hub-business-name"
              className="block text-xs font-semibold text-[#151617]"
            >
              Client / Business Name *
            </label>
            <input
              id="hub-business-name"
              type="text"
              required
              value={value.businessName}
              onChange={(e) => onChange({ businessName: e.target.value })}
              placeholder="e.g. Royal Spice Kitchen"
              className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="hub-tagline"
            className="block text-xs font-semibold text-[#151617]"
          >
            Subtitle / Category (Optional)
          </label>
          <input
            id="hub-tagline"
            type="text"
            value={value.tagline}
            onChange={(e) => onChange({ tagline: e.target.value })}
            placeholder="e.g. Fine Dining · Sector 17, Chandigarh"
            className={`w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none ${
              variant === "rows" ? "bg-white" : "bg-[#F4F5F4]"
            }`}
          />
        </div>
      </div>

      {variant === "rows" ? (
        /* Modular Individual Service Rows with Instant On/Off Toggle Switches */
        <div className="space-y-2.5">
          {visibleServices.map((service) => {
            const Icon = SERVICE_ICONS[service.id];
            const enabled = enabledSet.has(service.id);
            return (
              <div
                key={service.id}
                className={`rounded-2xl border transition-colors p-3.5 space-y-3 ${
                  enabled
                    ? "bg-white border-[#E6E8E7]"
                    : "bg-white/60 border-[#E6E8E7]/75 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-[#F4F5F4] border border-[#E6E8E7] flex items-center justify-center shrink-0">
                      <Icon
                        className={`w-4 h-4 ${SERVICE_ICON_ACCENTS[service.id]} ${
                          service.id === "google_review" ? "fill-amber-400" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#151617] truncate">
                        {service.label}
                      </p>
                      <p className="text-[11px] text-[#6A6D6B] truncate">
                        {enabled ? "Active on customer hub" : "Off — hidden from hub"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${service.label}`}
                    onClick={() => onToggleService(service.id)}
                    className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                      enabled ? "bg-[#212224]" : "bg-[#C7CAC8]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        enabled ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {enabled && renderServiceBody(service.id)}
              </div>
            );
          })}
        </div>
      ) : (
        /* Studio Create Flow: Multi-Select Chips + Active Cards */
        <>
          <div className="space-y-2 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#151617]">
                  Select Client Services &amp; Platforms
                </p>
                <p className="text-[11px] text-[#6A6D6B]">
                  Toggle only what this client needs — selected platforms appear on one QR hub.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
                {value.enabledServices.length} selected
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {visibleServices.map((service) => {
                const Icon = SERVICE_ICONS[service.id];
                const checked = enabledSet.has(service.id);
                return (
                  <button
                    key={service.id}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => onToggleService(service.id)}
                    className={`tr-btn-press flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      checked
                        ? "bg-[#212224] border-[#212224] text-white shadow-xs"
                        : "bg-white border-[#E6E8E7] text-[#6A6D6B] hover:border-[#151617]/35 hover:text-[#151617]"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          checked ? "text-[#F5E0C0]" : ""
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold truncate">
                        {service.shortLabel}
                      </span>
                    </span>
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                        checked
                          ? "bg-[#F5E0C0] text-[#151617]"
                          : "bg-[#EAECEB] text-transparent"
                      }`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            {ALL_IN_ONE_SERVICES.filter((svc) => enabledSet.has(svc.id)).map(
              (service) => {
                const Icon = SERVICE_ICONS[service.id];
                return (
                  <div
                    key={service.id}
                    className="rounded-2xl border border-[#E6E8E7] bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#151617]">
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            SERVICE_ICON_ACCENTS[service.id]
                          } ${service.id === "google_review" ? "fill-amber-400" : ""}`}
                          aria-hidden="true"
                        />
                        <span>{service.label} *</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleService(service.id)}
                        className="text-[11px] font-semibold text-[#6A6D6B] hover:text-[#151617] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    {renderServiceBody(service.id)}
                  </div>
                );
              }
            )}
          </div>
        </>
      )}
    </div>
  );
}
