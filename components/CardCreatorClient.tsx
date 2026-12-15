"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AtSign,
  CheckCircle2,
  ChevronRight,
  Contact2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  IndianRupee,
  Layers,
  Loader2,
  MessageSquare,
  QrCode,
  RotateCcw,
  Star,
  Wand2,
  Wifi,
} from "lucide-react";
import {
  QR_COLOR_SWATCHES,
  QR_CORNER_STYLES,
  QR_DOT_STYLES,
  QR_GRADIENT_PRESETS,
  type QrColorMode,
  type QrCornerStyle,
  type QrDotStyle,
  type QrLogoBadgeShape,
} from "@/lib/types";
import {
  RESERVED_SLUGS,
  formatLocalDateInput,
  generateCardSlug,
  isPreviewDeploymentHost,
  isValidHexColor,
  normalizeDestinationUrl,
  sanitizeSlug,
} from "@/lib/cards";
import {
  ALL_IN_ONE_SERVICES,
  QR_MODES,
  buildStandeeUpiUri,
  buildVCardString,
  buildWhatsAppChatUrl,
  buildWifiQrString,
  normalizeInstagramProfile,
  normalizePhoneNumber,
  serializeAllInOneHubPayload,
  serializeDynamicContactPayload,
  validateAllInOneHub,
  type AllInOneServiceId,
  type QrModeId,
  type WifiSecurityType,
} from "@/lib/qr-modes";
import { createClient } from "@/lib/supabase/client";
import { purgeClientEdgeCache } from "@/lib/edge-cache";
import { toCanonicalMediaReference } from "@/lib/media";
import { exportBlobFile } from "@/lib/file-download";
import { downloadPrintReadyQrPng } from "@/lib/qr";
import { useOrigin } from "@/lib/useOrigin";
import { useEditorialReveal } from "@/lib/useEditorialReveal";
import {
  AllInOneHubBuilder,
  INITIAL_ALL_IN_ONE_STATE,
  hubFormToInput,
  type AllInOneHubFormState,
} from "./AllInOneHubBuilder";
import { AppShell } from "./AppShell";
import { GoogleReviewLinkField } from "./GoogleReviewLinkField";
import { LogoUploader } from "./LogoUploader";
import { PublicAllInOneHub } from "./PublicAllInOneHub";
import { QrCodePreview } from "./QrCodePreview";
import { QRNovaLogo } from "./QRNovaLogo";
import { SubscriptionScheduleFields } from "./SubscriptionScheduleFields";
import { useToast } from "./ToastProvider";

interface CardCreatorClientProps {
  userId: string;
  userEmail: string;
}

const MODE_ICONS: Record<QrModeId, typeof Star> = {
  google_review: Star,
  all_in_one: Layers,
  vcard: Contact2,
  instagram: AtSign,
  whatsapp: MessageSquare,
  upi: IndianRupee,
  wifi: Wifi,
};

export function CardCreatorClient({
  userId,
  userEmail,
}: CardCreatorClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { showToast } = useToast();

  // Active multi-mode QR selector
  const [activeMode, setActiveMode] = useState<QrModeId>("google_review");

  // Shared routing & style state
  const [slug, setSlug] = useState("card-101");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [qrColor, setQrColor] = useState("#151617");
  const [hexInput, setHexInput] = useState("#151617");
  const [colorMode, setColorMode] = useState<QrColorMode>("solid");
  const [gradientColor, setGradientColor] = useState("#C2410C");
  const [gradientHexInput, setGradientHexInput] = useState("#C2410C");
  const [dotStyle, setDotStyle] = useState<QrDotStyle>("rounded");
  const [cornerStyle, setCornerStyle] = useState<QrCornerStyle>("extra-rounded");
  const [logoBadgeShape, setLogoBadgeShape] = useState<QrLogoBadgeShape>("rounded");
  const [qrLabel, setQrLabel] = useState("");
  const [labelManuallyEdited, setLabelManuallyEdited] = useState(false);

  // Mode 1: Google Review (existing default)
  const [businessName, setBusinessName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [qrMode, setQrMode] = useState<"dynamic" | "direct">("dynamic");

  // Mode 2: Save Contact (vCard 3.0)
  const [vcardDelivery, setVcardDelivery] = useState<"offline" | "dynamic">("offline");
  const [contactName, setContactName] = useState("");
  const [contactRole, setContactRole] = useState("");
  const [contactPhone, setContactPhone] = useState("+91 ");
  const [sameWhatsappAsPhone, setSameWhatsappAsPhone] = useState(true);
  const [contactWhatsapp, setContactWhatsapp] = useState("+91 ");
  const [contactEmail, setContactEmail] = useState("");
  const [contactWebsiteOrSocial, setContactWebsiteOrSocial] = useState("");
  const [contactCity, setContactCity] = useState("");

  // Mode 3: Instagram Profile
  const [instagramInput, setInstagramInput] = useState("");
  const [instagramTitle, setInstagramTitle] = useState("");
  const [instagramDelivery, setInstagramDelivery] = useState<"dynamic" | "direct">("dynamic");

  // Mode 4: WhatsApp Direct Chat
  const [waPhone, setWaPhone] = useState("+91 ");
  const [waMessage, setWaMessage] = useState(
    "Hi! I'd like to book an appointment / view your menu."
  );
  const [waTitle, setWaTitle] = useState("");
  const [waDelivery, setWaDelivery] = useState<"dynamic" | "direct">("dynamic");

  // Mode 5: UPI Payment QR
  const [upiId, setUpiId] = useState("");
  const [upiPayeeName, setUpiPayeeName] = useState("");
  const [upiAmount, setUpiAmount] = useState("");
  const [upiNote, setUpiNote] = useState("");

  // Mode 6: Wi-Fi Auto-Connect
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [wifiSecurity, setWifiSecurity] = useState<WifiSecurityType>("WPA");
  const [showWifiPassword, setShowWifiPassword] = useState(false);

  // Mode 7: All-in-One Multi-Service Smart Hub
  const [hubForm, setHubForm] = useState<AllInOneHubFormState>(
    INITIAL_ALL_IN_ONE_STATE
  );
  const [hubPreviewTab, setHubPreviewTab] = useState<"qr" | "dashboard">("qr");
  const [customOriginInput, setCustomOriginInput] = useState("");
  const [editingOrigin, setEditingOrigin] = useState(false);

  // Subscription validity dates
  const [startDate, setStartDate] = useState(() => formatLocalDateInput());
  const [endDate, setEndDate] = useState("");

  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEditorialReveal(
    containerRef,
    `${activeMode}-${qrMode}-${vcardDelivery}-${instagramDelivery}-${waDelivery}-${colorMode}`
  );

  const detectedOrigin = useOrigin();
  const normalizedCustomOrigin = customOriginInput.trim()
    ? normalizeDestinationUrl(customOriginInput)
    : null;
  const origin = (normalizedCustomOrigin || detectedOrigin).replace(/\/+$/, "");
  const isPreviewHost = isPreviewDeploymentHost(origin);
  const displayHost = origin.replace(/^https?:\/\//, "");
  const cleanSlug = sanitizeSlug(slug) || "your-slug";
  const liveCardUrl = `${origin}/${cleanSlug}`;
  const creationQrModes = useMemo(
    () => QR_MODES.filter((m) => m.id !== "upi" && m.id !== "wifi"),
    []
  );
  const modeMeta = QR_MODES.find((m) => m.id === activeMode) ?? QR_MODES[0];

  // Mode-specific encoded payload & validation computation
  const resolvedModeState = useMemo(() => {
    switch (activeMode) {
      case "google_review": {
        const normalizedDest = normalizeDestinationUrl(destinationUrl);
        const isDynamic = qrMode === "dynamic";
        const isReady = Boolean(normalizedDest) && Boolean(businessName.trim());
        const encodedPayload = isDynamic
          ? liveCardUrl
          : normalizedDest || liveCardUrl;
        return {
          isReady,
          isDynamic,
          validationMessage: !normalizedDest
            ? "Enter a valid Google Review URL to preview & save."
            : !businessName.trim()
            ? "Enter the client Business Name to save this standee."
            : null,
          encodedPayload,
          storageDestination: normalizedDest ?? "",
          recordTitle: businessName.trim() || "Google Review Standee",
          recordPhone: clientPhone.trim() || null,
          defaultBottomLabel: businessName.trim()
            ? `Review ${businessName.trim()}`
            : "Review Our Business",
          previewFooterText: isDynamic
            ? `${displayHost}/${cleanSlug}`
            : normalizedDest?.replace(/^https?:\/\//, "") || `${displayHost}/${cleanSlug}`,
        };
      }

      case "vcard": {
        const vcardInput = {
          fullName: contactName,
          role: contactRole,
          phone: contactPhone,
          sameAsPhoneForWhatsapp: sameWhatsappAsPhone,
          whatsapp: contactWhatsapp,
          email: contactEmail,
          websiteOrSocial: contactWebsiteOrSocial,
          cityAddress: contactCity,
          logoUrl,
        };
        const offlineVcard = buildVCardString(vcardInput);
        const isDynamic = vcardDelivery === "dynamic";
        const isReady = Boolean(offlineVcard);
        const encodedPayload = isDynamic
          ? liveCardUrl
          : offlineVcard || "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:QRNova Contact\r\nEND:VCARD";
        const serializedContact = serializeDynamicContactPayload(vcardInput);
        return {
          isReady,
          isDynamic,
          offlineVcard,
          validationMessage: !contactName.trim()
            ? "Enter a Business or Person Name for the contact card."
            : normalizePhoneNumber(contactPhone).replace(/[^\d]/g, "").length < 7
            ? "Enter a valid phone number (7+ digits with country code)."
            : null,
          encodedPayload,
          storageDestination: isDynamic ? serializedContact : offlineVcard || "",
          recordTitle: contactName.trim() || "Contact Standee",
          recordPhone: normalizePhoneNumber(contactPhone) || null,
          defaultBottomLabel: contactName.trim()
            ? `Save ${contactName.trim()}`
            : "Scan to Save Contact",
          previewFooterText: isDynamic
            ? `${displayHost}/${cleanSlug}`
            : "Offline vCard 3.0 · iOS & Android",
        };
      }

      case "instagram": {
        const parsed = normalizeInstagramProfile(instagramInput);
        const isDynamic = instagramDelivery === "dynamic";
        const isReady = Boolean(parsed);
        const encodedPayload = isDynamic
          ? liveCardUrl
          : parsed?.url || "https://instagram.com";
        const title =
          instagramTitle.trim() || (parsed ? `@${parsed.username}` : "Instagram Profile");
        return {
          isReady,
          isDynamic,
          parsedInstagram: parsed,
          validationMessage: !parsed
            ? "Enter an Instagram @username or instagram.com profile URL."
            : null,
          encodedPayload,
          storageDestination: parsed?.url ?? "",
          recordTitle: title,
          recordPhone: null,
          defaultBottomLabel: instagramTitle.trim()
            ? instagramTitle.trim()
            : parsed
            ? `Follow @${parsed.username}`
            : "Follow Us on Instagram",
          previewFooterText: isDynamic
            ? `${displayHost}/${cleanSlug}`
            : parsed?.url.replace(/^https?:\/\//, "") || "instagram.com",
        };
      }

      case "whatsapp": {
        const waUrl = buildWhatsAppChatUrl(waPhone, waMessage);
        const isDynamic = waDelivery === "dynamic";
        const isReady = Boolean(waUrl);
        const encodedPayload = isDynamic
          ? liveCardUrl
          : waUrl || "https://wa.me/919876543210";
        const cleanPhone = normalizePhoneNumber(waPhone);
        return {
          isReady,
          isDynamic,
          waUrl,
          validationMessage: !waUrl
            ? "Enter a valid WhatsApp phone number (with country code)."
            : null,
          encodedPayload,
          storageDestination: waUrl ?? "",
          recordTitle: waTitle.trim() || cleanPhone || "WhatsApp Chat Standee",
          recordPhone: cleanPhone || null,
          defaultBottomLabel: waTitle.trim()
            ? `WhatsApp ${waTitle.trim()}`
            : "Chat on WhatsApp",
          previewFooterText: isDynamic
            ? `${displayHost}/${cleanSlug}`
            : waUrl?.replace(/^https?:\/\//, "") || "wa.me",
        };
      }

      case "upi": {
        const fixedNum = upiAmount.trim() ? Number(upiAmount.trim()) : undefined;
        const invalidAmount =
          upiAmount.trim().length > 0 &&
          (!Number.isFinite(fixedNum) || (fixedNum ?? 0) <= 0);
        const upiUri = buildStandeeUpiUri({
          upiId,
          payeeName: upiPayeeName,
          fixedAmount: upiAmount,
          note: upiNote,
        });
        const isReady = Boolean(upiUri) && !invalidAmount;
        return {
          isReady,
          isDynamic: false,
          upiUri,
          validationMessage: !upiId.trim().includes("@")
            ? "Enter a valid Payee UPI ID (e.g. name@upi)."
            : !upiPayeeName.trim()
            ? "Enter Payee / Business Name for UPI apps."
            : invalidAmount
            ? "Fixed amount must be greater than ₹0 (or leave blank)."
            : null,
          encodedPayload: upiUri || "upi://pay?pa=studio@upi&pn=QRNova&cu=INR",
          storageDestination: upiUri ?? "",
          recordTitle: upiPayeeName.trim() || upiId.trim() || "UPI Payment Standee",
          recordPhone: upiId.trim() || null,
          defaultBottomLabel: upiPayeeName.trim()
            ? upiAmount.trim()
              ? `Pay ₹${upiAmount.trim()} · ${upiPayeeName.trim()}`
              : `Pay ${upiPayeeName.trim()}`
            : "Scan & Pay via UPI",
          previewFooterText: upiId.trim() || "NPCI UPI Payment",
        };
      }

      case "wifi": {
        const wifiPayload = buildWifiQrString({
          ssid: wifiSsid,
          password: wifiPassword,
          security: wifiSecurity,
        });
        const isReady = Boolean(wifiPayload);
        return {
          isReady,
          isDynamic: false,
          wifiPayload,
          validationMessage: !wifiSsid.trim()
            ? "Enter your Wi-Fi Network Name (SSID)."
            : wifiSecurity !== "nopass" && !wifiPassword
            ? "Enter Wi-Fi password or select None security."
            : null,
          encodedPayload: wifiPayload || "WIFI:T:WPA;S:GuestWiFi;P:password;;",
          storageDestination: wifiPayload ?? "",
          recordTitle: wifiSsid.trim() ? `Wi-Fi · ${wifiSsid.trim()}` : "Guest Wi-Fi Standee",
          recordPhone: null,
          defaultBottomLabel: wifiSsid.trim()
            ? `Join ${wifiSsid.trim()}`
            : "Scan to Join Wi-Fi",
          previewFooterText: wifiSsid.trim()
            ? `${wifiSsid.trim()} · ${wifiSecurity === "nopass" ? "Open" : wifiSecurity}`
            : "Wi-Fi Auto-Connect",
        };
      }

      case "all_in_one": {
        const hubInput = hubFormToInput(hubForm, logoUrl);
        const effectiveWhatsappPhone = hubInput.whatsappPhone ?? "";
        const validation = validateAllInOneHub(hubInput);
        const serializedHub = serializeAllInOneHubPayload(hubInput);
        const previewHub = validation.sanitized ?? {
          businessName: hubForm.businessName.trim() || "Client Smart Hub",
          tagline: hubForm.tagline.trim() || "Interactive All-in-One Dashboard",
          logoUrl,
          enabledServices: hubForm.enabledServices,
          ...(hubForm.enabledServices.includes("google_review")
            ? {
                googleReviewUrl:
                  normalizeDestinationUrl(hubForm.googleReviewUrl) ||
                  "https://g.page/r/example/review",
              }
            : {}),
          ...(hubForm.enabledServices.includes("contact")
            ? {
                contact: {
                  fullName: hubForm.businessName.trim() || "Client Smart Hub",
                  phone: normalizePhoneNumber(hubForm.contactPhone) || "+919876543210",
                  role: hubForm.contactRole.trim() || undefined,
                  email: hubForm.contactEmail.trim() || undefined,
                  cityAddress: hubForm.contactCity.trim() || undefined,
                },
              }
            : {}),
          ...(hubForm.enabledServices.includes("whatsapp")
            ? {
                whatsapp: {
                  phone: normalizePhoneNumber(effectiveWhatsappPhone) || "+919876543210",
                  message: hubForm.whatsappMessage.trim() || undefined,
                  url:
                    buildWhatsAppChatUrl(
                      effectiveWhatsappPhone || "+919876543210",
                      hubForm.whatsappMessage
                    ) || "https://wa.me/919876543210",
                },
              }
            : {}),
          ...(hubForm.enabledServices.includes("instagram")
            ? {
                instagram: normalizeInstagramProfile(hubForm.instagramHandleOrUrl) || {
                  username: "yourbrand",
                  url: "https://instagram.com/yourbrand",
                },
              }
            : {}),
          ...(hubForm.enabledServices.includes("upi")
            ? {
                upi: {
                  upiId: hubForm.upiId.trim() || "business@okaxis",
                  payeeName:
                    hubForm.upiPayeeName.trim() ||
                    hubForm.businessName.trim() ||
                    "Client Smart Hub",
                  fixedAmount: hubForm.upiAmount.trim() || undefined,
                  note: hubForm.upiNote.trim() || undefined,
                  uri:
                    buildStandeeUpiUri({
                      upiId: hubForm.upiId.trim() || "business@okaxis",
                      payeeName:
                        hubForm.upiPayeeName.trim() ||
                        hubForm.businessName.trim() ||
                        "Client Smart Hub",
                      fixedAmount: hubForm.upiAmount,
                      note: hubForm.upiNote,
                    }) || "upi://pay?pa=business%40okaxis&pn=Client%20Smart%20Hub&cu=INR",
                },
              }
            : {}),
          ...(hubForm.enabledServices.includes("website")
            ? {
                website: {
                  label: hubForm.websiteLabel.trim() || "Visit Website / Menu",
                  url:
                    normalizeDestinationUrl(hubForm.websiteUrl) ||
                    "https://qrnova.app",
                },
              }
            : {}),
        };
        const serviceSummary = hubForm.enabledServices
          .map(
            (id) => ALL_IN_ONE_SERVICES.find((s) => s.id === id)?.shortLabel ?? id
          )
          .join(" · ");
        return {
          isReady: validation.isValid && Boolean(serializedHub),
          isDynamic: true,
          previewHub,
          validationMessage: validation.validationMessage,
          encodedPayload: liveCardUrl,
          storageDestination: serializedHub ?? "",
          recordTitle: hubForm.businessName.trim() || "All-in-One Smart Hub",
          recordPhone:
            normalizePhoneNumber(hubForm.contactPhone) ||
            normalizePhoneNumber(effectiveWhatsappPhone) ||
            hubForm.upiId.trim() ||
            null,
          defaultBottomLabel: hubForm.businessName.trim()
            ? `${hubForm.businessName.trim()} · Hub`
            : "Scan for All Links",
          previewFooterText: serviceSummary
            ? `${displayHost}/${cleanSlug} · ${serviceSummary}`
            : `${displayHost}/${cleanSlug}`,
        };
      }
    }
  }, [
    activeMode,
    destinationUrl,
    qrMode,
    businessName,
    clientPhone,
    liveCardUrl,
    displayHost,
    cleanSlug,
    contactName,
    contactRole,
    contactPhone,
    sameWhatsappAsPhone,
    contactWhatsapp,
    contactEmail,
    contactWebsiteOrSocial,
    contactCity,
    logoUrl,
    vcardDelivery,
    instagramInput,
    instagramTitle,
    instagramDelivery,
    waPhone,
    waMessage,
    waTitle,
    waDelivery,
    upiId,
    upiPayeeName,
    upiAmount,
    upiNote,
    wifiSsid,
    wifiPassword,
    wifiSecurity,
    hubForm,
  ]);

  const effectiveLabel = qrLabel.trim() || resolvedModeState.defaultBottomLabel;

  function handleBusinessNameChange(value: string) {
    setBusinessName(value);
    if (!labelManuallyEdited) {
      setQrLabel(value.trim() ? `Review ${value.trim()}` : "");
    }
  }

  function handleColorSelect(hex: string) {
    setQrColor(hex);
    setHexInput(hex.toUpperCase());
  }

  function handleAutoGenerateSlug() {
    const seed =
      activeMode === "google_review"
        ? businessName
        : activeMode === "all_in_one"
        ? hubForm.businessName || "hub"
        : activeMode === "vcard"
        ? contactName
        : activeMode === "instagram"
        ? instagramTitle || instagramInput.replace(/^@/, "")
        : activeMode === "whatsapp"
        ? waTitle || "whatsapp"
        : activeMode === "upi"
        ? upiPayeeName || "upi"
        : wifiSsid || "wifi";
    setSlug(generateCardSlug(seed));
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

  function handleTestLink() {
    if (activeMode === "google_review") {
      const safeUrl = normalizeDestinationUrl(destinationUrl);
      if (!safeUrl) {
        showToast("Enter a valid destination URL to test.", "error");
        return;
      }
      window.open(safeUrl, "_blank", "noopener,noreferrer");
      return;
    }

    if (activeMode === "instagram") {
      const parsed = normalizeInstagramProfile(instagramInput);
      if (!parsed) {
        showToast("Enter a valid Instagram handle or URL first.", "error");
        return;
      }
      window.open(parsed.url, "_blank", "noopener,noreferrer");
      return;
    }

    if (activeMode === "whatsapp") {
      const waUrl = buildWhatsAppChatUrl(waPhone, waMessage);
      if (!waUrl) {
        showToast("Enter a valid WhatsApp phone number first.", "error");
        return;
      }
      window.open(waUrl, "_blank", "noopener,noreferrer");
      return;
    }

    if (activeMode === "vcard") {
      handleDownloadVcfTest();
      return;
    }

    document
      .getElementById("qr-preview-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    showToast("Live QR preview is active on the right.");
  }

  async function handleDownloadVcfTest() {
    const vcard = buildVCardString({
      fullName: contactName,
      role: contactRole,
      phone: contactPhone,
      sameAsPhoneForWhatsapp: sameWhatsappAsPhone,
      whatsapp: contactWhatsapp,
      email: contactEmail,
      websiteOrSocial: contactWebsiteOrSocial,
      cityAddress: contactCity,
    });
    if (!vcard) {
      showToast("Enter Name and Phone Number to generate .vcf.", "error");
      return;
    }

    const blob = new Blob([vcard], { type: "text/vcard;charset=utf-8" });
    const outcome = await exportBlobFile({
      blob,
      filename: `${cleanSlug || "contact"}.vcf`,
      title: contactName.trim() || "Digital Contact (.vcf)",
    });
    if (outcome === "downloaded") {
      showToast("Downloaded .vcf contact file.");
    } else if (outcome === "shared") {
      showToast("Contact .vcf saved / shared.");
    }
  }

  function handleReset() {
    setSlug(generateCardSlug());
    setBusinessName("");
    setClientPhone("");
    setDestinationUrl("");
    setContactName("");
    setContactRole("");
    setContactPhone("+91 ");
    setSameWhatsappAsPhone(true);
    setContactWhatsapp("+91 ");
    setContactEmail("");
    setContactWebsiteOrSocial("");
    setContactCity("");
    setInstagramInput("");
    setInstagramTitle("");
    setWaPhone("+91 ");
    setWaMessage("Hi! I'd like to book an appointment / view your menu.");
    setWaTitle("");
    setUpiId("");
    setUpiPayeeName("");
    setUpiAmount("");
    setUpiNote("");
    setWifiSsid("");
    setWifiPassword("");
    setWifiSecurity("WPA");
    setHubForm(INITIAL_ALL_IN_ONE_STATE);
    setLogoUrl(null);
    setQrColor("#151617");
    setHexInput("#151617");
    setColorMode("solid");
    setGradientColor("#C2410C");
    setGradientHexInput("#C2410C");
    setDotStyle("rounded");
    setCornerStyle("extra-rounded");
    setLogoBadgeShape("rounded");
    setQrLabel("");
    setLabelManuallyEdited(false);
  }

  function handlePreviewQr() {
    if (!resolvedModeState.isReady && resolvedModeState.validationMessage) {
      showToast(resolvedModeState.validationMessage, "error");
      return;
    }
    const el = document.getElementById("qr-preview-panel");
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    showToast(`Live ${modeMeta.label} QR preview updated.`);
  }

  async function handleSaveCard(e: FormEvent) {
    e.preventDefault();

    if (!resolvedModeState.isReady || !resolvedModeState.storageDestination) {
      showToast(
        resolvedModeState.validationMessage || "Complete required fields before saving.",
        "error"
      );
      return;
    }

    const finalSlug = sanitizeSlug(slug) || generateCardSlug(resolvedModeState.recordTitle);
    if (finalSlug.length < 2) {
      showToast("Slug must be at least 2 URL-safe characters.", "error");
      return;
    }
    if (RESERVED_SLUGS.has(finalSlug)) {
      showToast(`"${finalSlug}" is a reserved system path.`, "error");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showToast("End Date cannot be earlier than Start Date.", "error");
      return;
    }

    const finalColor = isValidHexColor(qrColor) ? qrColor : "#151617";

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("cards").insert({
        user_id: userId,
        slug: finalSlug,
        business_name: resolvedModeState.recordTitle,
        client_phone: resolvedModeState.recordPhone,
        destination_url: resolvedModeState.storageDestination,
        logo_url: toCanonicalMediaReference(logoUrl),
        qr_color: finalColor,
        qr_label: effectiveLabel,
        is_active: true,
        start_date: startDate || null,
        end_date: endDate || null,
      });

      if (error) {
        if (error.code === "PGRST204" || error.code === "42703") {
          throw new Error(
            "Database is missing start_date / end_date columns. Run supabase-subscription-migration.sql in Supabase first."
          );
        }
        if (error.code === "23505") {
          throw new Error(
            `Slug "/${finalSlug}" is already taken. Click Auto-Generate ID or choose another.`
          );
        }
        throw error;
      }

      purgeClientEdgeCache("card", [finalSlug]);
      showToast(`${modeMeta.label} saved cleanly to cloud!`);
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save card.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadPng() {
    if (!resolvedModeState.isReady && resolvedModeState.validationMessage) {
      showToast(resolvedModeState.validationMessage, "error");
      return;
    }
    setDownloading(true);
    try {
      const outcome = await downloadPrintReadyQrPng({
        url: resolvedModeState.encodedPayload,
        qrColor,
        colorMode,
        gradientColor,
        dotStyle,
        cornerStyle,
        logoUrl,
        logoBadgeShape,
        labelText: effectiveLabel,
        subtitleText: modeMeta.printFooter,
        slug: cleanSlug,
      });
      if (outcome === "downloaded") {
        showToast("Print-ready 1000×1200px PNG downloaded.");
      } else if (outcome === "shared") {
        showToast("Print-ready QR PNG saved / shared.");
      } else if (outcome === "sheet_opened") {
        showToast("Tap Save / Share Image to save your QR code.", "info");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export PNG.",
        "error"
      );
    } finally {
      setDownloading(false);
    }
  }

  const showSlugControls =
    activeMode === "google_review" ||
    activeMode === "all_in_one" ||
    (activeMode === "vcard" && vcardDelivery === "dynamic") ||
    (activeMode === "instagram" && instagramDelivery === "dynamic") ||
    (activeMode === "whatsapp" && waDelivery === "dynamic");

  return (
    <AppShell userEmail={userEmail}>
      <div ref={containerRef} className="space-y-6 pb-8">
        {/* Top Studio Context Bar */}
        <div
          data-reveal-hero
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E6E8E7]"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#6A6D6B]">
              <Link
                href="/dashboard"
                className="hover:text-[#151617] font-medium transition-colors"
              >
                Standees
              </Link>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="text-[#151617] font-bold">
                New QR &amp; Standee
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#151617] tracking-[-0.03em]">
                Standee &amp; QR Studio
              </h1>
              <span className="px-3 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
                High ECC (H)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById("qr-preview-panel")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="lg:hidden col-span-2 tr-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-xs font-bold cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Jump to Live QR Preview</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="tr-btn-press justify-center inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-full bg-white border border-[#E6E8E7] text-[#151617] hover:bg-[#EAECEB] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Form</span>
            </button>
            <button
              type="button"
              onClick={handleTestLink}
              className="tr-btn-press justify-center inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-full bg-white border border-[#E6E8E7] text-[#151617] hover:bg-[#EAECEB] text-xs font-semibold cursor-pointer"
            >
              {activeMode === "vcard" ? (
                <>
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Test .vcf</span>
                </>
              ) : (
                <>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Test Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Split-Screen Grid (7 Left / 5 Right Elevated Stone Preview Sheet) */}
        <div className="grid grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Multi-Mode Selector + Configuration Form */}
          <form
            id="create-card-form"
            onSubmit={handleSaveCard}
            className="col-span-12 lg:col-span-7 flex flex-col gap-5 min-w-0"
          >
            {/* Pill-Segmented QR Mode Selector */}
            <div
              data-reveal-hero
              className="bg-white border border-[#E6E8E7] rounded-[28px] p-3 sm:p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-bold text-[#151617]">
                  Select QR Mode
                </span>
                <span className="text-[11px] font-medium text-[#6A6D6B]">
                  {modeMeta.label}
                </span>
              </div>
              <div
                role="tablist"
                aria-label="QR Generator Mode"
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 p-1.5 rounded-[22px] bg-[#EAECEB]"
              >
                {creationQrModes.map((mode) => {
                  const Icon = MODE_ICONS[mode.id];
                  const isActive = activeMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveMode(mode.id)}
                      className={`tr-btn-press flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#212224] text-white shadow-xs"
                          : "bg-white/75 text-[#6A6D6B] hover:text-[#151617] hover:bg-white"
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? "text-[#F5E0C0]" : ""
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{mode.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 1: Mode Content & Dynamic Routing */}
            <section
              data-reveal-hero
              className="bg-white border border-[#E6E8E7] rounded-[28px] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-3 pb-3 border-b border-[#E6E8E7]">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-[#212224] text-[#F5E0C0] text-xs font-bold">
                  1
                </span>
                <div>
                  <h2 className="font-heading text-base font-bold text-[#151617]">
                    {activeMode === "google_review"
                      ? "Card Routing & Slug Identification"
                      : activeMode === "all_in_one"
                      ? "All-in-One Smart Hub & Platform Selector"
                      : activeMode === "vcard"
                      ? "Contact Details (vCard 3.0)"
                      : activeMode === "instagram"
                      ? "Instagram Profile Setup"
                      : activeMode === "whatsapp"
                      ? "WhatsApp Direct Chat Setup"
                      : activeMode === "upi"
                      ? "UPI Payment Details"
                      : "Wi-Fi Auto-Connect Setup"}
                  </h2>
                  <p className="text-xs text-[#6A6D6B]">
                    {modeMeta.helperCaption}
                  </p>
                </div>
              </div>

              {/* Dynamic / Direct Switch for vCard, Instagram, WhatsApp */}
              {activeMode === "vcard" && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[#151617]">
                    Scan Delivery Mode
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-2xl sm:rounded-full bg-[#EAECEB]">
                    <button
                      type="button"
                      onClick={() => setVcardDelivery("offline")}
                      className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        vcardDelivery === "offline"
                          ? "bg-[#212224] text-white shadow-xs"
                          : "text-[#6A6D6B] hover:text-[#151617]"
                      }`}
                    >
                      Direct Offline vCard (Instant)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVcardDelivery("dynamic")}
                      className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        vcardDelivery === "dynamic"
                          ? "bg-[#212224] text-white shadow-xs"
                          : "text-[#6A6D6B] hover:text-[#151617]"
                      }`}
                    >
                      Dynamic Contact Card (/{cleanSlug})
                    </button>
                  </div>
                </div>
              )}

              {activeMode === "instagram" && (
                <div className="grid grid-cols-2 p-1 rounded-full bg-[#EAECEB]">
                  <button
                    type="button"
                    onClick={() => setInstagramDelivery("dynamic")}
                    className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      instagramDelivery === "dynamic"
                        ? "bg-[#212224] text-white shadow-xs"
                        : "text-[#6A6D6B] hover:text-[#151617]"
                    }`}
                  >
                    Dynamic Redirect
                  </button>
                  <button
                    type="button"
                    onClick={() => setInstagramDelivery("direct")}
                    className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      instagramDelivery === "direct"
                        ? "bg-[#212224] text-white shadow-xs"
                        : "text-[#6A6D6B] hover:text-[#151617]"
                    }`}
                  >
                    Direct Profile Link
                  </button>
                </div>
              )}

              {activeMode === "whatsapp" && (
                <div className="grid grid-cols-2 p-1 rounded-full bg-[#EAECEB]">
                  <button
                    type="button"
                    onClick={() => setWaDelivery("dynamic")}
                    className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      waDelivery === "dynamic"
                        ? "bg-[#212224] text-white shadow-xs"
                        : "text-[#6A6D6B] hover:text-[#151617]"
                    }`}
                  >
                    Dynamic Redirect
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaDelivery("direct")}
                    className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      waDelivery === "direct"
                        ? "bg-[#212224] text-white shadow-xs"
                        : "text-[#6A6D6B] hover:text-[#151617]"
                    }`}
                  >
                    Direct wa.me Link
                  </button>
                </div>
              )}

              {/* Slug & Live NFC URL block (for all dynamic-routed modes) */}
              {showSlugControls && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="card-slug"
                      className="text-xs font-semibold text-[#151617]"
                    >
                      Card Slug *
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoGenerateSlug}
                      className="tr-btn-press inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-[11px] font-bold cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Auto-Generate ID</span>
                    </button>
                  </div>

                  <div className="flex rounded-2xl border border-[#E6E8E7] overflow-hidden bg-[#F4F5F4] focus-within:bg-white focus-within:border-[#151617] transition-colors">
                    <span className="inline-flex items-center px-3 py-2.5 bg-[#EAECEB] font-mono text-xs text-[#6A6D6B] select-none border-r border-[#E6E8E7] max-w-[140px] sm:max-w-none truncate shrink-0">
                      {displayHost}/
                    </span>
                    <input
                      id="card-slug"
                      type="text"
                      required={showSlugControls}
                      value={slug}
                      onChange={(e) => setSlug(sanitizeSlug(e.target.value))}
                      placeholder="card-101"
                      className="flex-1 min-w-0 px-3 py-2.5 font-mono text-sm text-[#151617] bg-transparent focus:outline-none font-semibold"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#6A6D6B] flex items-start sm:items-center gap-1.5 min-w-0">
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5 sm:mt-0"
                        aria-hidden="true"
                      />
                      <span className="break-all">
                        Live NFC / QR URL:{" "}
                        <code className="font-mono text-[#151617] font-semibold">
                          {liveCardUrl}
                        </code>
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingOrigin((p) => !p)}
                      className="text-[11px] font-semibold text-[#151617] underline decoration-[#B9BCBA] hover:decoration-[#151617] cursor-pointer shrink-0"
                    >
                      {editingOrigin ? "Hide Domain" : "Change Domain"}
                    </button>
                  </div>
                  {editingOrigin && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="url"
                        value={customOriginInput}
                        onChange={(e) => setCustomOriginInput(e.target.value)}
                        placeholder={`Custom domain override (current: ${detectedOrigin})`}
                        aria-label="Custom public QR domain"
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                      {customOriginInput && (
                        <button
                          type="button"
                          onClick={() => setCustomOriginInput("")}
                          className="px-3 py-2 rounded-full bg-[#EAECEB] text-[#151617] text-xs font-semibold cursor-pointer"
                        >
                          Use Auto
                        </button>
                      )}
                    </div>
                  )}
                  {displayHost.startsWith("localhost") && (
                    <p className="text-[11px] text-[#6A6D6B] bg-[#F5E0C0]/55 px-3 py-1.5 rounded-xl">
                      Note: localhost URLs only open on this computer. Use your
                      deployed production URL (or click &ldquo;Change Domain&rdquo;) for
                      live phone scans.
                    </p>
                  )}
                  {isPreviewHost && (
                    <p className="text-[11px] text-[#6A6D6B] bg-[#F5E0C0]/55 px-3 py-1.5 rounded-xl">
                      Preview deployment detected. Set{" "}
                      <code className="font-mono">NEXT_PUBLIC_SITE_URL</code> (or
                      click &ldquo;Change Domain&rdquo;) so QR codes point to your live
                      production site.
                    </p>
                  )}
                </div>
              )}

              {/* MODE 1B FIELDS: ALL-IN-ONE SMART HUB */}
              {activeMode === "all_in_one" && (
                <AllInOneHubBuilder
                  value={hubForm}
                  onChange={handleHubPatch}
                  onToggleService={handleToggleHubService}
                />
              )}

              {/* MODE 1 FIELDS: GOOGLE REVIEW */}
              {activeMode === "google_review" && (
                <div className="space-y-1.5 pt-1">
                  <label
                    htmlFor="dest-url"
                    className="block text-xs font-semibold text-[#151617]"
                  >
                    Destination Google Review URL *
                  </label>
                  <GoogleReviewLinkField
                    id="dest-url"
                    value={destinationUrl}
                    onChange={setDestinationUrl}
                    required
                  />
                </div>
              )}

              {/* MODE 2 FIELDS: SAVE CONTACT (vCard 3.0) */}
              {activeMode === "vcard" && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="vcard-name"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Business / Person Name *
                      </label>
                      <input
                        id="vcard-name"
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="e.g. Aarav Sharma · Studio North"
                        className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="vcard-role"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Role / Subtitle (Optional)
                      </label>
                      <input
                        id="vcard-role"
                        type="text"
                        value={contactRole}
                        onChange={(e) => setContactRole(e.target.value)}
                        placeholder="e.g. Founder & Creative Director"
                        className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="vcard-phone"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Phone Number *
                      </label>
                      <input
                        id="vcard-phone"
                        type="tel"
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3.5 py-2.5 rounded-2xl font-mono text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="vcard-wa"
                          className="block text-xs font-semibold text-[#151617]"
                        >
                          WhatsApp Number
                        </label>
                        <button
                          type="button"
                          onClick={() => setSameWhatsappAsPhone((p) => !p)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                            sameWhatsappAsPhone
                              ? "bg-[#F5E0C0] text-[#151617]"
                              : "bg-[#EAECEB] text-[#6A6D6B]"
                          }`}
                        >
                          {sameWhatsappAsPhone ? "Same as phone ✓" : "Custom WA"}
                        </button>
                      </div>
                      {sameWhatsappAsPhone ? (
                        <div className="px-3.5 py-2.5 rounded-2xl bg-[#EAECEB]/65 border border-[#E6E8E7] font-mono text-xs text-[#6A6D6B]">
                          Uses primary phone: {contactPhone || "+91"}
                        </div>
                      ) : (
                        <input
                          id="vcard-wa"
                          type="tel"
                          value={contactWhatsapp}
                          onChange={(e) => setContactWhatsapp(e.target.value)}
                          placeholder="+91 98765 00000"
                          className="w-full px-3.5 py-2.5 rounded-2xl font-mono text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                        />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="vcard-email"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Email (Optional)
                      </label>
                      <input
                        id="vcard-email"
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="hello@business.in"
                        className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="vcard-social"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Instagram Handle or Website (Optional)
                      </label>
                      <input
                        id="vcard-social"
                        type="text"
                        value={contactWebsiteOrSocial}
                        onChange={(e) => setContactWebsiteOrSocial(e.target.value)}
                        placeholder="@yourbrand or https://yourbrand.com"
                        className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <label
                        htmlFor="vcard-city"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        City / Address (Optional)
                      </label>
                      <input
                        id="vcard-city"
                        type="text"
                        value={contactCity}
                        onChange={(e) => setContactCity(e.target.value)}
                        placeholder="e.g. Sector 17, Chandigarh"
                        className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-[#6A6D6B] bg-[#F4F5F4] px-3.5 py-2 rounded-2xl">
                    Compact vCard 3.0 excludes embedded base64 photos so iPhone
                    Camera and Android Lens scan reliably even on small table standees.
                  </p>
                </div>
              )}

              {/* MODE 3 FIELDS: INSTAGRAM */}
              {activeMode === "instagram" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ig-handle"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Instagram Username or URL *
                    </label>
                    <input
                      id="ig-handle"
                      type="text"
                      required
                      value={instagramInput}
                      onChange={(e) => setInstagramInput(e.target.value)}
                      placeholder="@royalspicekitchen"
                      className="w-full px-3.5 py-2.5 rounded-2xl font-mono text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                    {normalizeInstagramProfile(instagramInput) && (
                      <p className="text-[11px] font-mono text-[#0F766E]">
                        → {normalizeInstagramProfile(instagramInput)?.url}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="ig-title"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Display Title (Optional)
                    </label>
                    <input
                      id="ig-title"
                      type="text"
                      value={instagramTitle}
                      onChange={(e) => setInstagramTitle(e.target.value)}
                      placeholder="e.g. Royal Spice Kitchen"
                      className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* MODE 4 FIELDS: WHATSAPP DIRECT CHAT */}
              {activeMode === "whatsapp" && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="wa-phone"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        WhatsApp Phone Number *
                      </label>
                      <input
                        id="wa-phone"
                        type="tel"
                        required
                        value={waPhone}
                        onChange={(e) => setWaPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full px-3.5 py-2.5 rounded-2xl font-mono text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="wa-title"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Business / Contact Label (Optional)
                      </label>
                      <input
                        id="wa-title"
                        type="text"
                        value={waTitle}
                        onChange={(e) => setWaTitle(e.target.value)}
                        placeholder="e.g. Velvet Crust Bakery"
                        className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="wa-message"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Pre-filled Customer Message
                    </label>
                    <textarea
                      id="wa-message"
                      rows={2}
                      value={waMessage}
                      onChange={(e) => setWaMessage(e.target.value)}
                      placeholder="Hi! I'd like to book an appointment / view your menu."
                      className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* MODE 5 FIELDS: UPI PAYMENT QR */}
              {activeMode === "upi" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="upi-id"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Payee UPI ID (pa) *
                    </label>
                    <input
                      id="upi-id"
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="business@okaxis"
                      className="w-full px-3.5 py-2.5 rounded-2xl font-mono text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="upi-payee"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Payee / Business Name (pn) *
                    </label>
                    <input
                      id="upi-payee"
                      type="text"
                      required
                      value={upiPayeeName}
                      onChange={(e) => setUpiPayeeName(e.target.value)}
                      placeholder="e.g. Sharma Sweets"
                      className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="upi-amount"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Fixed Amount (₹ INR · Optional)
                    </label>
                    <input
                      id="upi-amount"
                      type="number"
                      min="1"
                      step="0.01"
                      value={upiAmount}
                      onChange={(e) => setUpiAmount(e.target.value)}
                      placeholder="Leave blank for customer-entered amount"
                      className="w-full px-3.5 py-2.5 rounded-2xl font-mono text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="upi-note"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Transaction Note (tn · Optional)
                    </label>
                    <input
                      id="upi-note"
                      type="text"
                      value={upiNote}
                      onChange={(e) => setUpiNote(e.target.value)}
                      placeholder="e.g. Counter Payment"
                      className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* MODE 6 FIELDS: WI-FI AUTO-CONNECT */}
              {activeMode === "wifi" && (
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[#151617]">
                      Security Type
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#EAECEB]">
                      {(
                        [
                          { id: "WPA", label: "WPA / WPA2" },
                          { id: "WEP", label: "WEP" },
                          { id: "nopass", label: "None" },
                        ] as const
                      ).map((sec) => (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setWifiSecurity(sec.id)}
                          className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                            wifiSecurity === sec.id
                              ? "bg-[#212224] text-white shadow-xs"
                              : "text-[#6A6D6B] hover:text-[#151617]"
                          }`}
                        >
                          {sec.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="wifi-ssid"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Network Name / SSID *
                      </label>
                      <input
                        id="wifi-ssid"
                        type="text"
                        required
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        placeholder="e.g. VelvetCrust_Guest"
                        className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                      />
                    </div>

                    {wifiSecurity !== "nopass" && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="wifi-pass"
                          className="block text-xs font-semibold text-[#151617]"
                        >
                          Wi-Fi Password *
                        </label>
                        <div className="relative">
                          <input
                            id="wifi-pass"
                            type={showWifiPassword ? "text" : "password"}
                            required
                            value={wifiPassword}
                            onChange={(e) => setWifiPassword(e.target.value)}
                            placeholder="Enter network password"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-2xl font-mono text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowWifiPassword((p) => !p)}
                            aria-label={
                              showWifiPassword ? "Hide password" : "Show password"
                            }
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6A6D6B] hover:text-[#151617] cursor-pointer"
                          >
                            {showWifiPassword ? (
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Eye className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Section 2: Client Business Profile (Kept for Google Review mode for zero change in default flow) */}
            {activeMode === "google_review" && (
              <section
                data-reveal-section
                className="bg-white border border-[#E6E8E7] rounded-[28px] p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center gap-3 pb-3 border-b border-[#E6E8E7]">
                  <span className="flex items-center justify-center w-8 h-8 rounded-full bg-[#D6E2FA] text-[#151617] text-xs font-bold">
                    2
                  </span>
                  <div>
                    <h2 className="font-heading text-base font-bold text-[#151617]">
                      Client Business Profile
                    </h2>
                    <p className="text-xs text-[#6A6D6B]">
                      Stored in Supabase for quick search and client tracking
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="business-name"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Business Name *
                    </label>
                    <input
                      id="business-name"
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => handleBusinessNameChange(e.target.value)}
                      placeholder="e.g. Royal Dental Clinic"
                      className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="client-phone"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Client Phone / Notes
                    </label>
                    <input
                      id="client-phone"
                      type="text"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="+91 98765 00000 · Counter Standee"
                      className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </section>
            )}

            {/* Subscription Plan & Validity Section */}
            <section
              data-reveal-section
              className="bg-white border border-[#E6E8E7] rounded-[28px] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-3 pb-3 border-b border-[#E6E8E7]">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-[#D6E2FA] text-[#151617] text-xs font-bold">
                  {activeMode === "google_review" ? "3" : "2"}
                </span>
                <div>
                  <h2 className="font-heading text-base font-bold text-[#151617]">
                    Plan &amp; Subscription Validity
                  </h2>
                  <p className="text-xs text-[#6A6D6B]">
                    Set yearly or custom dates so expired plans stop routing automatically
                  </p>
                </div>
              </div>

              <SubscriptionScheduleFields
                idPrefix="create-card"
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                offlineNote={!showSlugControls}
              />
            </section>

            {/* Section 3: Shared Custom QR & Print Appearance */}
            <section
              data-reveal-section
              className="bg-white border border-[#E6E8E7] rounded-[28px] p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center gap-3 pb-3 border-b border-[#E6E8E7]">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-[#F5E0C0] text-[#151617] text-xs font-bold">
                  {activeMode === "google_review" ? "4" : "3"}
                </span>
                <div>
                  <h2 className="font-heading text-base font-bold text-[#151617]">
                    Custom QR &amp; Print Appearance
                  </h2>
                  <p className="text-xs text-[#6A6D6B]">
                    High-contrast styling for PVC card &amp; table standee
                    printing
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Upload Business Logo (Centered Badge)
                  </label>
                  <div className="inline-flex rounded-full bg-[#EAECEB] p-0.5">
                    {(["rounded", "circle"] as const).map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => setLogoBadgeShape(shape)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold capitalize transition-all cursor-pointer ${
                          logoBadgeShape === shape
                            ? "bg-[#212224] text-white shadow-xs"
                            : "text-[#6A6D6B] hover:text-[#151617]"
                        }`}
                      >
                        {shape}
                      </button>
                    ))}
                  </div>
                </div>
                <LogoUploader
                  value={logoUrl}
                  onChange={setLogoUrl}
                  userId={userId}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    QR Dot Style
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {QR_DOT_STYLES.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setDotStyle(style.id)}
                        className={`px-3 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          dotStyle === style.id
                            ? "bg-[#212224] text-white"
                            : "bg-[#F4F5F4] border border-[#E6E8E7] text-[#6A6D6B] hover:text-[#151617]"
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Corner Eye Style
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QR_CORNER_STYLES.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setCornerStyle(style.id)}
                        className={`px-2 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          cornerStyle === style.id
                            ? "bg-[#212224] text-white"
                            : "bg-[#F4F5F4] border border-[#E6E8E7] text-[#6A6D6B] hover:text-[#151617]"
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#151617]">
                    QR Dot Color
                  </label>
                  <div className="inline-flex rounded-full bg-[#EAECEB] p-0.5">
                    {(["solid", "gradient"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setColorMode(mode)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold capitalize transition-all cursor-pointer ${
                          colorMode === mode
                            ? "bg-[#212224] text-white shadow-xs"
                            : "text-[#6A6D6B] hover:text-[#151617]"
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {colorMode === "solid" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {QR_COLOR_SWATCHES.map((swatch) => {
                      const selected =
                        qrColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => handleColorSelect(swatch.hex)}
                          className={`flex items-center gap-2 px-3 py-2 rounded-full bg-white text-xs font-semibold transition-colors cursor-pointer ${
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

                    <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto sm:ml-auto pt-1 sm:pt-0">
                      <span className="sm:hidden text-xs font-semibold text-[#6A6D6B]">
                        Custom hex
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Pick custom QR color"
                          value={isValidHexColor(qrColor) ? qrColor : "#151617"}
                          onChange={(e) => handleColorSelect(e.target.value)}
                          className="w-9 h-9 rounded-full border border-[#E6E8E7] cursor-pointer bg-white p-0.5"
                        />
                        <input
                          type="text"
                          maxLength={7}
                          aria-label="Custom hex color code"
                          value={hexInput}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setHexInput(val);
                            if (isValidHexColor(val)) setQrColor(val);
                          }}
                          className="w-28 sm:w-24 px-2.5 py-2 rounded-full bg-[#F4F5F4] border border-[#E6E8E7] font-mono text-xs text-[#151617] uppercase font-semibold text-center focus:bg-white focus:border-[#151617] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {QR_GRADIENT_PRESETS.map((preset) => {
                        const selected =
                          qrColor.toLowerCase() === preset.start.toLowerCase() &&
                          gradientColor.toLowerCase() === preset.end.toLowerCase();
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => {
                              handleColorSelect(preset.start);
                              setGradientColor(preset.end);
                              setGradientHexInput(preset.end);
                            }}
                            className={`flex items-center gap-2 px-3 py-2 rounded-full bg-white text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? "border-2 border-[#151617] text-[#151617]"
                                : "border border-[#E6E8E7] text-[#6A6D6B] hover:border-[#151617]/40"
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full"
                              style={{
                                background: `linear-gradient(135deg, ${preset.start}, ${preset.end})`,
                              }}
                            />
                            <span>{preset.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3 pt-1">
                      <div className="flex items-center justify-between sm:justify-start gap-2">
                        <span className="text-[11px] font-semibold text-[#6A6D6B]">
                          Start
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Gradient start color"
                            value={isValidHexColor(qrColor) ? qrColor : "#151617"}
                            onChange={(e) => handleColorSelect(e.target.value)}
                            className="w-8 h-8 rounded-full border border-[#E6E8E7] cursor-pointer bg-white p-0.5"
                          />
                          <input
                            type="text"
                            maxLength={7}
                            aria-label="Gradient start hex code"
                            value={hexInput}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setHexInput(val);
                              if (isValidHexColor(val)) setQrColor(val);
                            }}
                            className="w-28 sm:w-22 px-2 py-1.5 rounded-full bg-[#F4F5F4] border border-[#E6E8E7] font-mono text-xs text-[#151617] uppercase font-semibold text-center"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-start gap-2">
                        <span className="text-[11px] font-semibold text-[#6A6D6B]">
                          End
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Gradient end color"
                            value={
                              isValidHexColor(gradientColor)
                                ? gradientColor
                                : "#C2410C"
                            }
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setGradientColor(val);
                              setGradientHexInput(val);
                            }}
                            className="w-8 h-8 rounded-full border border-[#E6E8E7] cursor-pointer bg-white p-0.5"
                          />
                          <input
                            type="text"
                            maxLength={7}
                            aria-label="Gradient end hex code"
                            value={gradientHexInput}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setGradientHexInput(val);
                              if (isValidHexColor(val)) setGradientColor(val);
                            }}
                            className="w-28 sm:w-22 px-2 py-1.5 rounded-full bg-[#F4F5F4] border border-[#E6E8E7] font-mono text-xs text-[#151617] uppercase font-semibold text-center"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bottom-label"
                  className="block text-xs font-semibold text-[#151617]"
                >
                  Bottom Label Text
                </label>
                <input
                  id="bottom-label"
                  type="text"
                  value={qrLabel}
                  onChange={(e) => {
                    setLabelManuallyEdited(true);
                    setQrLabel(e.target.value);
                  }}
                  placeholder={resolvedModeState.defaultBottomLabel}
                  className="w-full px-3.5 py-2.5 rounded-2xl text-sm text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none transition-colors"
                />
              </div>
            </section>

            {/* Form Bottom Action Bar */}
            <div className="bg-white border border-[#E6E8E7] rounded-[26px] p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handlePreviewQr}
                className="tr-btn-press w-full sm:w-auto justify-center px-4 py-2.5 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>Generate QR Preview</span>
              </button>

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
                {activeMode === "vcard" && (
                  <button
                    type="button"
                    onClick={handleDownloadVcfTest}
                    className="tr-btn-press w-full sm:w-auto justify-center px-4 py-2.5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download .vcf</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadPng}
                  className="tr-btn-press w-full sm:w-auto justify-center px-4 py-2.5 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {downloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-[#6A6D6B]" aria-hidden="true" />
                  )}
                  <span>Download PNG</span>
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="tr-btn-press w-full sm:w-auto justify-center px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Saving Card...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                      <span>Save Card &amp; Generate Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* RIGHT COLUMN: Shared Sticky Elevated Stone Sheet Live Preview */}
          <div
            id="qr-preview-panel"
            data-reveal-hero
            className="col-span-12 lg:col-span-5 lg:sticky lg:top-6 space-y-4 min-w-0"
          >
            <div className="bg-[#EAECEB] rounded-[30px] p-5 sm:p-6 space-y-5 shadow-[0_18px_48px_-24px_rgba(21,22,23,0.16)]">
              <div className="w-10 h-1 rounded-full bg-[#B9BCBA] mx-auto" />

              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading text-lg font-bold text-[#151617]">
                    Live Print-Ready Preview
                  </h3>
                  <p className="text-xs text-[#6A6D6B]">
                    1000×1200px PNG export · ECC (H)
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                    resolvedModeState.isReady
                      ? "bg-[#F5E0C0] text-[#151617]"
                      : "bg-white text-[#6A6D6B]"
                  }`}
                >
                  {resolvedModeState.isReady ? "Ready to Export" : "Needs Input"}
                </span>
              </div>

              {/* Google Review Dynamic/Direct Mode Switch (unchanged default behavior) */}
              {activeMode === "google_review" && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 p-1 rounded-full bg-white border border-[#E6E8E7]">
                    <button
                      type="button"
                      onClick={() => setQrMode("dynamic")}
                      className={`py-1.5 px-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        qrMode === "dynamic"
                          ? "bg-[#212224] text-white shadow-xs"
                          : "text-[#6A6D6B] hover:text-[#151617]"
                      }`}
                    >
                      Dynamic Redirect
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrMode("direct")}
                      className={`py-1.5 px-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        qrMode === "direct"
                          ? "bg-[#212224] text-white shadow-xs"
                          : "text-[#6A6D6B] hover:text-[#151617]"
                      }`}
                    >
                      Direct Google Link
                    </button>
                  </div>
                </div>
              )}

              {/* All-in-One Preview Switcher: Print QR Card vs Interactive Bento Dashboard */}
              {activeMode === "all_in_one" && (
                <div className="grid grid-cols-2 p-1 rounded-full bg-white border border-[#E6E8E7]">
                  <button
                    type="button"
                    onClick={() => setHubPreviewTab("qr")}
                    className={`py-1.5 px-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      hubPreviewTab === "qr"
                        ? "bg-[#212224] text-white shadow-xs"
                        : "text-[#6A6D6B] hover:text-[#151617]"
                    }`}
                  >
                    QR Standee
                  </button>
                  <button
                    type="button"
                    onClick={() => setHubPreviewTab("dashboard")}
                    className={`py-1.5 px-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      hubPreviewTab === "dashboard"
                        ? "bg-[#212224] text-white shadow-xs"
                        : "text-[#6A6D6B] hover:text-[#151617]"
                    }`}
                  >
                    Hub Dashboard
                  </button>
                </div>
              )}

              {/* Clear Validation State Banner when required mode fields are missing */}
              {!resolvedModeState.isReady && resolvedModeState.validationMessage && (
                <div
                  role="status"
                  className="rounded-2xl bg-[#F5E0C0]/80 border border-[#ECD0A6] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#151617]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="font-medium">
                    {resolvedModeState.validationMessage}
                  </span>
                </div>
              )}

              {/* Live Bento Hub Dashboard Preview OR Physical Standee Mockup Frame */}
              {activeMode === "all_in_one" &&
              hubPreviewTab === "dashboard" &&
              "previewHub" in resolvedModeState &&
              resolvedModeState.previewHub ? (
                <div className="w-full max-w-[390px] mx-auto">
                  <PublicAllInOneHub
                    hub={resolvedModeState.previewHub}
                    slug={cleanSlug}
                    embedded
                  />
                </div>
              ) : (
                <div className="relative w-full max-w-[350px] mx-auto rounded-[26px] bg-white border border-white p-6 flex flex-col items-center text-center gap-4 shadow-sm">
                  <div className="w-full flex items-center justify-between">
                    <QRNovaLogo size="xs" />
                    <span className="px-2.5 py-0.5 rounded-full bg-[#D6E2FA] text-[#151617] text-[10px] font-bold">
                      {modeMeta.defaultBadge}
                    </span>
                  </div>

                  <p className="text-[11px] font-medium text-[#6A6D6B]">
                    {modeMeta.printFooter}
                  </p>

                  <div
                    className={`p-3 bg-[#F4F5F4] rounded-2xl border border-[#E6E8E7] transition-opacity ${
                      resolvedModeState.isReady ? "opacity-100" : "opacity-55"
                    }`}
                  >
                    <QrCodePreview
                      url={resolvedModeState.encodedPayload}
                      color={qrColor}
                      colorMode={colorMode}
                      gradientColor={gradientColor}
                      dotStyle={dotStyle}
                      cornerStyle={cornerStyle}
                      logoUrl={logoUrl}
                      logoBadgeShape={logoBadgeShape}
                      size={196}
                    />
                  </div>

                  <div className="space-y-1 w-full">
                    <h4 className="font-heading text-sm font-bold text-[#151617] truncate">
                      {effectiveLabel}
                    </h4>

                    {activeMode === "google_review" && (
                      <div className="flex items-center justify-center gap-1 text-amber-500">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className="w-3.5 h-3.5 fill-amber-400 text-amber-500"
                            aria-hidden="true"
                          />
                        ))}
                        <span className="text-[11px] font-medium text-[#6A6D6B] ml-1">
                          Google Reviews
                        </span>
                      </div>
                    )}

                    {activeMode === "all_in_one" && hubForm.enabledServices.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
                        {hubForm.enabledServices.map((serviceId) => {
                          const svc = ALL_IN_ONE_SERVICES.find((s) => s.id === serviceId);
                          return (
                            <span
                              key={serviceId}
                              className="px-2 py-0.5 rounded-full bg-[#F4F5F4] border border-[#E6E8E7] text-[10px] font-semibold text-[#151617]"
                            >
                              {svc?.shortLabel ?? serviceId}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <p className="font-mono text-[10px] text-[#6A6D6B] truncate pt-0.5">
                      {resolvedModeState.previewFooterText}
                    </p>
                  </div>
                </div>
              )}

              {/* Helper Caption Explaining iPhone & Android Scan Behavior */}
              <p className="text-center text-xs font-medium text-[#151617] bg-white/75 px-3.5 py-2 rounded-2xl border border-white">
                {modeMeta.helperCaption}
              </p>

              {/* Action Buttons */}
              <div className="flex flex-col gap-2.5">
                <button
                  type="submit"
                  form="create-card-form"
                  disabled={saving}
                  className="tr-btn-press w-full py-3 px-5 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Saving Card &amp; Link...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                      <span>Save Card &amp; Link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadPng}
                  className="tr-btn-press w-full py-2.5 px-4 rounded-full bg-white hover:bg-[#F4F5F4] border border-[#E6E8E7] text-[#151617] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {downloading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Rendering 1000×1200px PNG...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 text-[#6A6D6B]" aria-hidden="true" />
                      <span>Download Print-Ready PNG (1000×1200px)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
