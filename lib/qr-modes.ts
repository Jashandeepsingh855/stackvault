/** Validate strict http:// or https:// destination URLs cleanly. */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Reject dangerous URI schemes for logo URLs; allow http/https URLs or relative single-slash paths. */
export function sanitizeSafeLogoUrl(rawLogo?: string | null): string | null {
  if (typeof rawLogo !== "string") return null;
  const trimmed = rawLogo.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}

/** Sanitize email strings to prevent CRLF / mailto parameter injection. */
export function sanitizeSafeEmail(rawEmail?: string | null): string | undefined {
  if (typeof rawEmail !== "string") return undefined;
  const trimmed = rawEmail.trim();
  if (!trimmed || /[\r\n\t\0<>?&]/.test(trimmed)) {
    return undefined;
  }
  if (!/^[^\s@<>?&]+@[^\s@<>?&]+\.[^\s@<>?&]{2,}$/.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/** Build a safe `mailto:` href or return null when the email fails validation. */
export function buildSafeMailtoHref(rawEmail?: string | null): string | null {
  const safe = sanitizeSafeEmail(rawEmail);
  if (!safe) return null;
  return `mailto:${encodeURIComponent(safe).replace(/%40/gi, "@")}`;
}

function normalizeDestinationUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
}

export type QrModeId =
  | "google_review"
  | "all_in_one"
  | "vcard"
  | "instagram"
  | "whatsapp"
  | "upi"
  | "wifi";

export type AllInOneServiceId =
  | "google_review"
  | "contact"
  | "whatsapp"
  | "instagram"
  | "facebook"
  | "youtube"
  | "x_twitter"
  | "social_link"
  | "upi"
  | "website";

export interface AllInOneServiceMeta {
  id: AllInOneServiceId;
  label: string;
  shortLabel: string;
  description: string;
}

export const ALL_IN_ONE_SERVICES: AllInOneServiceMeta[] = [
  {
    id: "google_review",
    label: "Google Review",
    shortLabel: "Google Review",
    description: "Direct link to leave a Google star rating",
  },
  {
    id: "contact",
    label: "Save Contact",
    shortLabel: "Contact",
    description: "One-tap Save Contact (.vcf) & call button",
  },
  {
    id: "whatsapp",
    label: "WhatsApp Chat",
    shortLabel: "WhatsApp",
    description: "Opens pre-filled WhatsApp chat",
  },
  {
    id: "instagram",
    label: "Instagram Profile",
    shortLabel: "Instagram",
    description: "Opens client @handle profile",
  },
  {
    id: "facebook",
    label: "Facebook Page",
    shortLabel: "Facebook",
    description: "Opens client Facebook page",
  },
  {
    id: "youtube",
    label: "YouTube Channel",
    shortLabel: "YouTube",
    description: "Opens channel or featured video",
  },
  {
    id: "x_twitter",
    label: "X / Twitter",
    shortLabel: "X / Twitter",
    description: "Opens @handle or profile URL",
  },
  {
    id: "social_link",
    label: "Custom Social Link",
    shortLabel: "Social Link",
    description: "LinkedIn, TikTok, Threads, or custom link",
  },
  {
    id: "upi",
    label: "UPI Payment",
    shortLabel: "UPI Pay",
    description: "Pay via UPI app + copy UPI ID",
  },
  {
    id: "website",
    label: "Website / Menu",
    shortLabel: "Website",
    description: "Custom portfolio, catalog, or menu link",
  },
];

export interface AllInOneHubInput {
  businessName: string;
  tagline?: string;
  logoUrl?: string | null;
  enabledServices: AllInOneServiceId[];
  googleReviewUrl?: string;
  contactName?: string;
  contactPhone?: string;
  contactRole?: string;
  contactEmail?: string;
  contactCity?: string;
  whatsappPhone?: string;
  whatsappMessage?: string;
  instagramHandleOrUrl?: string;
  facebookInput?: string;
  youtubeInput?: string;
  twitterInput?: string;
  socialLabel?: string;
  socialUrl?: string;
  upiId?: string;
  upiPayeeName?: string;
  upiAmount?: string;
  upiNote?: string;
  websiteLabel?: string;
  websiteUrl?: string;
}

export type WifiSecurityType = "WPA" | "WEP" | "nopass";

export interface VCardInput {
  fullName: string;
  role?: string;
  phone: string;
  whatsapp?: string;
  sameAsPhoneForWhatsapp?: boolean;
  email?: string;
  websiteOrSocial?: string;
  cityAddress?: string;
  logoUrl?: string | null;
}

export interface QrModeMeta {
  id: QrModeId;
  label: string;
  shortLabel: string;
  helperCaption: string;
  printFooter: string;
  defaultBadge: string;
}

export const QR_MODES: QrModeMeta[] = [
  {
    id: "google_review",
    label: "Google Review",
    shortLabel: "Google Review",
    helperCaption: "Opens your Google Review destination in iPhone & Android browser",
    printFooter: "TAP NFC OR SCAN QR TO REVIEW",
    defaultBadge: "NFC + QR",
  },
  {
    id: "all_in_one",
    label: "All-in-One Smart Hub",
    shortLabel: "All-in-One",
    helperCaption: "Opens a mobile smart hub with all selected client services & links",
    printFooter: "SCAN QR FOR ALL LINKS & PAY",
    defaultBadge: "Smart Hub",
  },
  {
    id: "vcard",
    label: "Save Contact",
    shortLabel: "Save Contact",
    helperCaption: "Opens native Save Contact prompt on iOS & Android",
    printFooter: "SCAN QR TO SAVE CONTACT",
    defaultBadge: "vCard 3.0",
  },
  {
    id: "instagram",
    label: "Instagram",
    shortLabel: "Instagram",
    helperCaption: "Opens Instagram profile in app or browser on iPhone & Android",
    printFooter: "SCAN QR TO FOLLOW ON INSTAGRAM",
    defaultBadge: "Social QR",
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    shortLabel: "WhatsApp",
    helperCaption: "Opens pre-filled WhatsApp chat immediately on scan",
    printFooter: "SCAN QR TO CHAT ON WHATSAPP",
    defaultBadge: "WhatsApp",
  },
  {
    id: "upi",
    label: "UPI Payment",
    shortLabel: "UPI Pay",
    helperCaption: "Opens GPay, PhonePe, Paytm, or BHIM ready to pay in INR",
    printFooter: "SCAN WITH ANY UPI APP TO PAY",
    defaultBadge: "NPCI UPI",
  },
  {
    id: "wifi",
    label: "Wi-Fi",
    shortLabel: "Wi-Fi",
    helperCaption: "Prompts iPhone & Android guests to auto-connect to Wi-Fi",
    printFooter: "SCAN QR TO JOIN WI-FI",
    defaultBadge: "Auto-Join",
  },
];

export const DYNAMIC_CONTACT_PREFIX = "tapreview:contact?";
export const DYNAMIC_HUB_PREFIX = "tapreview:hub?";

/** Check whether destination_url stores an internal/structured QR payload rather than an http(s) link. */
export function isStructuredQrPayload(destinationUrl: string): boolean {
  return (
    destinationUrl.startsWith(DYNAMIC_HUB_PREFIX) ||
    destinationUrl.startsWith(DYNAMIC_CONTACT_PREFIX) ||
    destinationUrl.startsWith("BEGIN:VCARD") ||
    destinationUrl.startsWith("upi://pay") ||
    destinationUrl.startsWith("WIFI:")
  );
}

/** Escape special characters for RFC 2426 / 6350 vCard 3.0 values. */
export function escapeVCardValue(value: string): string {
  return value
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .trim();
}

/** Keep leading '+' if provided and digits only for clean dialing compatibility. */
export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/[^\d]/g, "");
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

/** Extract clean digits for wa.me links (auto-prepend 91 for bare 10-digit Indian numbers). */
export function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

/** Normalize @handle, username, or URL to a canonical https://instagram.com/<username> link. */
export function normalizeInstagramProfile(raw: string): {
  username: string;
  url: string;
} | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/instagram\.com/i.test(candidate)) {
    const safe = normalizeDestinationUrl(candidate);
    if (!safe) return null;
    try {
      const parsed = new URL(safe);
      if (!/(^|\.)instagram\.com$/i.test(parsed.hostname)) return null;
      const seg = parsed.pathname
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean)[0];
      candidate = seg ?? "";
    } catch {
      return null;
    }
  }

  const username = candidate.replace(/^@+/, "").split(/[/?#]/)[0]?.trim() ?? "";
  if (!username || !/^[a-zA-Z0-9._]{1,30}$/.test(username)) {
    return null;
  }

  return {
    username,
    url: `https://instagram.com/${username}`,
  };
}

interface SocialPlatformNormalizeOptions {
  allowedHostSuffixes: string[];
  baseUrlPrefix: string;
  handlePattern: RegExp;
  displayPrefix: string;
}

function normalizeSocialPlatformProfile(
  raw: string,
  options: SocialPlatformNormalizeOptions
): { displayHandle: string; url: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(trimmed) ||
    trimmed.includes("/");

  if (looksLikeUrl) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
      return null;
    }
    const safe = normalizeDestinationUrl(trimmed);
    if (!safe) return null;
    try {
      const parsed = new URL(safe);
      const host = parsed.hostname.toLowerCase();
      const allowed = options.allowedHostSuffixes.some(
        (suffix) => host === suffix || host.endsWith(`.${suffix}`)
      );
      if (!allowed) return null;
      const firstSegment =
        parsed.pathname
          .split("/")
          .map((s) => s.trim())
          .filter(Boolean)[0] ?? host;
      return {
        displayHandle: firstSegment,
        url: safe,
      };
    } catch {
      return null;
    }
  }

  const handle = trimmed.replace(/^@+/, "");
  if (!options.handlePattern.test(handle)) {
    return null;
  }

  return {
    displayHandle: `${options.displayPrefix}${handle}`,
    url: `${options.baseUrlPrefix}${encodeURIComponent(handle)}`,
  };
}

/** Normalize @handle, page name, or facebook.com URL safely. */
export function normalizeFacebookProfile(
  raw: string
): { displayHandle: string; url: string } | null {
  return normalizeSocialPlatformProfile(raw, {
    allowedHostSuffixes: ["facebook.com", "fb.com", "fb.me"],
    baseUrlPrefix: "https://www.facebook.com/",
    handlePattern: /^[a-zA-Z0-9._-]{1,80}$/,
    displayPrefix: "",
  });
}

/** Normalize @handle or youtube.com / youtu.be URL safely. */
export function normalizeYouTubeProfile(
  raw: string
): { displayHandle: string; url: string } | null {
  return normalizeSocialPlatformProfile(raw, {
    allowedHostSuffixes: ["youtube.com", "youtu.be"],
    baseUrlPrefix: "https://www.youtube.com/@",
    handlePattern: /^[a-zA-Z0-9._-]{2,60}$/,
    displayPrefix: "@",
  });
}

/** Normalize @handle or x.com / twitter.com URL safely. */
export function normalizeTwitterProfile(
  raw: string
): { displayHandle: string; url: string } | null {
  return normalizeSocialPlatformProfile(raw, {
    allowedHostSuffixes: ["x.com", "twitter.com"],
    baseUrlPrefix: "https://x.com/",
    handlePattern: /^[a-zA-Z0-9_]{1,30}$/,
    displayPrefix: "@",
  });
}

/** Normalize website URL or @instagram handle cleanly for vCard URL field. */
export function normalizeContactWebsiteOrSocial(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("@") || (!trimmed.includes(".") && !trimmed.includes("://"))) {
    return normalizeInstagramProfile(trimmed)?.url ?? null;
  }
  return normalizeDestinationUrl(trimmed);
}

/** Split full name cleanly into [lastName, firstName] for vCard N property (required by iOS Contacts). */
function splitVCardName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { first: parts[0] || "", last: "" };
  }
  return {
    first: parts.slice(0, -1).join(" "),
    last: parts[parts.length - 1] || "",
  };
}

/**
 * Generates a compact, base64-free vCard 3.0 string so iOS Camera and Android
 * Camera/Lens immediately prompt "Add to Contacts" offline.
 */
export function buildVCardString(input: VCardInput): string | null {
  const name = input.fullName.trim();
  const phone = normalizePhoneNumber(input.phone);
  if (!name || phone.replace(/[^\d]/g, "").length < 7) {
    return null;
  }

  const { first, last } = splitVCardName(name);
  const role = input.role?.trim() ?? "";
  const rawWhatsapp = input.sameAsPhoneForWhatsapp ? phone : input.whatsapp ?? "";
  const whatsapp = normalizePhoneNumber(rawWhatsapp);
  const email = input.email?.trim() ?? "";
  const url = input.websiteOrSocial ? normalizeContactWebsiteOrSocial(input.websiteOrSocial) : null;
  const city = input.cityAddress?.trim() ?? "";

  const lines: string[] = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCardValue(last)};${escapeVCardValue(first)};;;`,
    `FN:${escapeVCardValue(name)}`,
    `ORG:${escapeVCardValue(name)}`,
  ];

  if (role) {
    lines.push(`TITLE:${escapeVCardValue(role)}`);
  }

  lines.push(`TEL;TYPE=CELL,VOICE:${phone}`);

  if (whatsapp && whatsapp.replace(/[^\d]/g, "") !== phone.replace(/[^\d]/g, "")) {
    lines.push(`TEL;TYPE=WORK,MSG:${whatsapp}`);
  }

  if (email) {
    lines.push(`EMAIL;TYPE=INTERNET:${escapeVCardValue(email)}`);
  }

  if (url) {
    lines.push(`URL:${url}`);
  }

  if (city) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCardValue(city)};;;;`);
  }

  lines.push("END:VCARD");
  return lines.join("\r\n");
}

/** Serialize contact card fields cleanly into `cards.destination_url` without DB schema changes. */
export function serializeDynamicContactPayload(input: VCardInput): string {
  const params = new URLSearchParams();
  params.set("n", input.fullName.trim());
  if (input.role?.trim()) params.set("r", input.role.trim());
  const phone = normalizePhoneNumber(input.phone);
  if (phone) params.set("p", phone);
  const wa = input.sameAsPhoneForWhatsapp
    ? phone
    : normalizePhoneNumber(input.whatsapp ?? "");
  if (wa) params.set("w", wa);
  if (input.email?.trim()) params.set("e", input.email.trim());
  if (input.websiteOrSocial?.trim()) {
    const resolved = normalizeContactWebsiteOrSocial(input.websiteOrSocial);
    if (resolved) params.set("u", resolved);
  }
  if (input.cityAddress?.trim()) params.set("c", input.cityAddress.trim());
  if (input.logoUrl?.trim()) params.set("l", input.logoUrl.trim());
  return `${DYNAMIC_CONTACT_PREFIX}${params.toString()}`;
}

/** Parse dynamic contact card fields from `cards.destination_url`. */
export function parseDynamicContactPayload(raw: string): VCardInput | null {
  if (!raw || !raw.startsWith(DYNAMIC_CONTACT_PREFIX)) return null;
  try {
    const params = new URLSearchParams(raw.slice(DYNAMIC_CONTACT_PREFIX.length));
    const fullName = params.get("n")?.trim() ?? "";
    const phone = params.get("p")?.trim() ?? "";
    if (!fullName || !phone) return null;
    return {
      fullName,
      role: params.get("r")?.trim() || undefined,
      phone,
      whatsapp: params.get("w")?.trim() || undefined,
      email: sanitizeSafeEmail(params.get("e")),
      websiteOrSocial: params.get("u")?.trim() || undefined,
      cityAddress: params.get("c")?.trim() || undefined,
      logoUrl: sanitizeSafeLogoUrl(params.get("l")),
    };
  } catch {
    return null;
  }
}

/** Build WhatsApp direct chat URL (`https://wa.me/<digits>?text=...`). */
export function buildWhatsAppChatUrl(
  rawPhone: string,
  message?: string
): string | null {
  const digits = normalizeWhatsAppDigits(rawPhone);
  if (digits.length < 7) return null;
  const trimmedMsg = message?.trim() ?? "";
  if (!trimmedMsg) return `https://wa.me/${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(trimmedMsg)}`;
}

export type UpiAppId = "gpay" | "phonepe" | "paytm" | "bhim";

export interface UpiAppOption {
  id: UpiAppId;
  name: string;
  iosUri: string;
  androidIntentUri: string;
  playStoreUrl: string;
  appStoreUrl: string;
}

export interface UpiAppLinks {
  gpay: string;
  phonepe: string;
  paytm: string;
  bhim: string;
  generic: string;
  apps: UpiAppOption[];
}

const UPI_APP_PACKAGES: Record<
  UpiAppId,
  { name: string; iosScheme: string; androidPackage: string; appStoreUrl: string }
> = {
  gpay: {
    name: "Google Pay",
    iosScheme: "gpay://upi/pay",
    androidPackage: "com.google.android.apps.nbu.paisa.user",
    appStoreUrl:
      "https://apps.apple.com/in/app/google-pay-upi-cards-loans/id1193357041",
  },
  phonepe: {
    name: "PhonePe",
    iosScheme: "phonepe://upi/pay",
    androidPackage: "com.phonepe.app",
    appStoreUrl:
      "https://apps.apple.com/in/app/phonepe-upi-payment-app/id1170000821",
  },
  paytm: {
    name: "Paytm",
    iosScheme: "paytmmp://pay",
    androidPackage: "net.one97.paytm",
    appStoreUrl:
      "https://apps.apple.com/in/app/paytm-secure-upi-payments/id473941650",
  },
  bhim: {
    name: "BHIM",
    iosScheme: "bhim://upi/pay",
    androidPackage: "in.org.npci.upiapp",
    appStoreUrl:
      "https://apps.apple.com/in/app/bhim-bharats-own-payments-app/id1200393811",
  },
};

function buildStandeeUpiQuery(params: {
  upiId: string;
  payeeName: string;
  fixedAmount?: string | number;
  note?: string;
}): string | null {
  const pa = params.upiId.trim();
  const pn = params.payeeName.trim();
  if (!pa || !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(pa) || !pn) {
    return null;
  }

  const parts: string[] = [
    `pa=${encodeURIComponent(pa)}`,
    `pn=${encodeURIComponent(pn)}`,
  ];

  const amountStr =
    typeof params.fixedAmount === "number"
      ? String(params.fixedAmount)
      : (params.fixedAmount ?? "").trim();
  if (amountStr) {
    const num = Number(amountStr);
    if (!Number.isFinite(num) || num <= 0) return null;
    parts.push(`am=${num.toFixed(2)}`);
  }

  parts.push("cu=INR");

  const tn = params.note?.trim() ?? "";
  if (tn) {
    parts.push(`tn=${encodeURIComponent(tn)}`);
  }

  return parts.join("&");
}

/** Build NPCI standard UPI URI (`upi://pay?pa=...&pn=...&cu=INR`), with optional fixed `am` and `tn`. */
export function buildStandeeUpiUri(params: {
  upiId: string;
  payeeName: string;
  fixedAmount?: string | number;
  note?: string;
}): string | null {
  const query = buildStandeeUpiQuery(params);
  return query ? `upi://pay?${query}` : null;
}

/**
 * Build app-specific UPI deep links for iOS (`gpay://`, `phonepe://`, `paytmmp://`, `bhim://`),
 * Android `intent://` URLs with automatic Google Play Store fallback (`S.browser_fallback_url`),
 * and official Apple App Store / Google Play Store URLs when the app is not installed.
 */
export function buildUpiAppLinks(params: {
  upiId: string;
  payeeName: string;
  fixedAmount?: string | number;
  note?: string;
}): UpiAppLinks | null {
  const query = buildStandeeUpiQuery(params);
  if (!query) return null;

  const apps: UpiAppOption[] = (["gpay", "phonepe", "paytm", "bhim"] as const).map(
    (id) => {
      const meta = UPI_APP_PACKAGES[id];
      const playStoreUrl = `https://play.google.com/store/apps/details?id=${meta.androidPackage}`;
      const androidIntentUri = `intent://pay?${query}#Intent;scheme=upi;package=${
        meta.androidPackage
      };S.browser_fallback_url=${encodeURIComponent(playStoreUrl)};end`;

      return {
        id,
        name: meta.name,
        iosUri: `${meta.iosScheme}?${query}`,
        androidIntentUri,
        playStoreUrl,
        appStoreUrl: meta.appStoreUrl,
      };
    }
  );

  return {
    gpay: apps[0].iosUri,
    phonepe: apps[1].iosUri,
    paytm: apps[2].iosUri,
    bhim: apps[3].iosUri,
    generic: `upi://pay?${query}`,
    apps,
  };
}

function escapeWifiField(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

/** Build standard Wi-Fi Auto-Connect QR string (`WIFI:T:WPA;S:<SSID>;P:<Password>;;`). */
export function buildWifiQrString(params: {
  ssid: string;
  password: string;
  security: WifiSecurityType;
}): string | null {
  const ssid = params.ssid.trim();
  if (!ssid) return null;

  if (params.security === "nopass") {
    return `WIFI:T:nopass;S:${escapeWifiField(ssid)};;`;
  }

  if (!params.password) return null;

  return `WIFI:T:${params.security};S:${escapeWifiField(ssid)};P:${escapeWifiField(
    params.password
  )};;`;
}

export interface ResolvedAllInOneHub {
  businessName: string;
  tagline?: string;
  logoUrl?: string | null;
  enabledServices: AllInOneServiceId[];
  googleReviewUrl?: string;
  contact?: {
    fullName: string;
    phone: string;
    role?: string;
    email?: string;
    cityAddress?: string;
    whatsappPhone?: string;
    instagramUrl?: string;
    websiteUrl?: string;
  };
  whatsapp?: {
    phone: string;
    message?: string;
    url: string;
  };
  instagram?: {
    username: string;
    url: string;
  };
  facebook?: {
    displayHandle: string;
    url: string;
  };
  youtube?: {
    displayHandle: string;
    url: string;
  };
  xTwitter?: {
    displayHandle: string;
    url: string;
  };
  customSocial?: {
    label: string;
    url: string;
  };
  upi?: {
    upiId: string;
    payeeName: string;
    fixedAmount?: string;
    note?: string;
    uri: string;
  };
  website?: {
    label: string;
    url: string;
  };
}

export interface AllInOneValidationResult {
  isValid: boolean;
  validationMessage: string | null;
  sanitized: ResolvedAllInOneHub | null;
}

const ALL_SERVICE_ORDER = ALL_IN_ONE_SERVICES.map((s) => s.id);

/** Validate an All-in-One Hub configuration and produce canonical action payloads. */
export function validateAllInOneHub(input: AllInOneHubInput): AllInOneValidationResult {
  const businessName = input.businessName.trim();
  const enabledSet = new Set(input.enabledServices);
  const enabledServices = ALL_SERVICE_ORDER.filter((id) => enabledSet.has(id));

  if (!businessName) {
    return {
      isValid: false,
      validationMessage: "Enter Business / Client Name for the All-in-One Hub.",
      sanitized: null,
    };
  }

  if (enabledServices.length === 0) {
    return {
      isValid: false,
      validationMessage: "Select at least one service or platform for this client.",
      sanitized: null,
    };
  }

  const resolved: ResolvedAllInOneHub = {
    businessName,
    tagline: input.tagline?.trim() || undefined,
    logoUrl: sanitizeSafeLogoUrl(input.logoUrl),
    enabledServices,
  };

  if (enabledSet.has("google_review")) {
    const gr = normalizeDestinationUrl(input.googleReviewUrl ?? "");
    if (!gr) {
      return {
        isValid: false,
        validationMessage: "Enter a valid Google Review URL.",
        sanitized: null,
      };
    }
    resolved.googleReviewUrl = gr;
  }

  if (enabledSet.has("instagram")) {
    const ig = normalizeInstagramProfile(input.instagramHandleOrUrl ?? "");
    if (!ig) {
      return {
        isValid: false,
        validationMessage: "Enter a valid Instagram @username or profile URL.",
        sanitized: null,
      };
    }
    resolved.instagram = ig;
  }

  if (enabledSet.has("facebook")) {
    const fb = normalizeFacebookProfile(input.facebookInput ?? "");
    if (!fb) {
      return {
        isValid: false,
        validationMessage: "Enter a valid Facebook page handle or facebook.com URL.",
        sanitized: null,
      };
    }
    resolved.facebook = fb;
  }

  if (enabledSet.has("youtube")) {
    const yt = normalizeYouTubeProfile(input.youtubeInput ?? "");
    if (!yt) {
      return {
        isValid: false,
        validationMessage: "Enter a valid YouTube @handle or youtube.com URL.",
        sanitized: null,
      };
    }
    resolved.youtube = yt;
  }

  if (enabledSet.has("x_twitter")) {
    const tw = normalizeTwitterProfile(input.twitterInput ?? "");
    if (!tw) {
      return {
        isValid: false,
        validationMessage: "Enter a valid X / Twitter @handle or x.com URL.",
        sanitized: null,
      };
    }
    resolved.xTwitter = tw;
  }

  if (enabledSet.has("social_link")) {
    const su = normalizeDestinationUrl(input.socialUrl ?? "");
    if (!su) {
      return {
        isValid: false,
        validationMessage: "Enter a valid Custom Social URL.",
        sanitized: null,
      };
    }
    resolved.customSocial = {
      label: input.socialLabel?.trim() || "Follow Us",
      url: su,
    };
  }

  if (enabledSet.has("whatsapp")) {
    const waUrl = buildWhatsAppChatUrl(input.whatsappPhone ?? "", input.whatsappMessage);
    const waPhone = normalizePhoneNumber(input.whatsappPhone ?? "");
    if (!waUrl || !waPhone) {
      return {
        isValid: false,
        validationMessage: "Enter a valid WhatsApp phone number (7+ digits).",
        sanitized: null,
      };
    }
    resolved.whatsapp = {
      phone: waPhone,
      message: input.whatsappMessage?.trim() || undefined,
      url: waUrl,
    };
  }

  if (enabledSet.has("upi")) {
    const payeeName = input.upiPayeeName?.trim() || businessName;
    const rawAmount = input.upiAmount?.trim() ?? "";
    const upiUri = buildStandeeUpiUri({
      upiId: input.upiId ?? "",
      payeeName,
      fixedAmount: rawAmount,
      note: input.upiNote,
    });
    if (!upiUri) {
      return {
        isValid: false,
        validationMessage: "Enter a valid Payee UPI ID (e.g. business@okaxis) and positive amount.",
        sanitized: null,
      };
    }
    resolved.upi = {
      upiId: (input.upiId ?? "").trim(),
      payeeName,
      fixedAmount: rawAmount || undefined,
      note: input.upiNote?.trim() || undefined,
      uri: upiUri,
    };
  }

  if (enabledSet.has("website")) {
    const webUrl = normalizeDestinationUrl(input.websiteUrl ?? "");
    if (!webUrl) {
      return {
        isValid: false,
        validationMessage: "Enter a valid Website / Menu URL.",
        sanitized: null,
      };
    }
    resolved.website = {
      label: input.websiteLabel?.trim() || "Visit Website / Menu",
      url: webUrl,
    };
  }

  if (enabledSet.has("contact")) {
    const phone = normalizePhoneNumber(input.contactPhone ?? "");
    if (phone.replace(/[^\d]/g, "").length < 7) {
      return {
        isValid: false,
        validationMessage: "Enter a valid Phone Number (7+ digits) for Save Contact.",
        sanitized: null,
      };
    }
    resolved.contact = {
      fullName: input.contactName?.trim() || businessName,
      phone,
      role: input.contactRole?.trim() || resolved.tagline || undefined,
      email: sanitizeSafeEmail(input.contactEmail),
      cityAddress: input.contactCity?.trim() || undefined,
      whatsappPhone: resolved.whatsapp?.phone,
      instagramUrl: resolved.instagram?.url,
      websiteUrl: resolved.website?.url,
    };
  }

  return {
    isValid: true,
    validationMessage: null,
    sanitized: resolved,
  };
}

/** Serialize an All-in-One Hub into `cards.destination_url` without DB schema changes. */
export function serializeAllInOneHubPayload(input: AllInOneHubInput): string | null {
  const { sanitized } = validateAllInOneHub(input);
  if (!sanitized) return null;

  const params = new URLSearchParams();
  params.set("v", "1");
  params.set("s", sanitized.enabledServices.join(","));
  params.set("n", sanitized.businessName);
  if (sanitized.tagline) params.set("t", sanitized.tagline);
  if (sanitized.logoUrl) params.set("l", sanitized.logoUrl);

  if (sanitized.googleReviewUrl) params.set("gr", sanitized.googleReviewUrl);

  if (sanitized.contact) {
    if (sanitized.contact.fullName !== sanitized.businessName) {
      params.set("cn", sanitized.contact.fullName);
    }
    params.set("cp", sanitized.contact.phone);
    if (sanitized.contact.role) params.set("cr", sanitized.contact.role);
    if (sanitized.contact.email) params.set("ce", sanitized.contact.email);
    if (sanitized.contact.cityAddress) params.set("cc", sanitized.contact.cityAddress);
  }

  if (sanitized.whatsapp) {
    params.set("wp", sanitized.whatsapp.phone);
    if (sanitized.whatsapp.message) params.set("wm", sanitized.whatsapp.message);
  }

  if (sanitized.instagram) {
    params.set("ig", sanitized.instagram.username);
  }

  if (sanitized.facebook) {
    params.set("fb", sanitized.facebook.url);
  }

  if (sanitized.youtube) {
    params.set("yt", sanitized.youtube.url);
  }

  if (sanitized.xTwitter) {
    params.set("tw", sanitized.xTwitter.url);
  }

  if (sanitized.customSocial) {
    params.set("sl", sanitized.customSocial.label);
    params.set("su", sanitized.customSocial.url);
  }

  if (sanitized.upi) {
    params.set("ui", sanitized.upi.upiId);
    params.set("un", sanitized.upi.payeeName);
    if (sanitized.upi.fixedAmount) params.set("ua", sanitized.upi.fixedAmount);
    if (sanitized.upi.note) params.set("ut", sanitized.upi.note);
  }

  if (sanitized.website) {
    params.set("wl", sanitized.website.label);
    params.set("wu", sanitized.website.url);
  }

  return `${DYNAMIC_HUB_PREFIX}${params.toString()}`;
}

/** Parse and validate an All-in-One Hub from `cards.destination_url`. */
export function parseAllInOneHubPayload(raw: string): ResolvedAllInOneHub | null {
  if (!raw || !raw.startsWith(DYNAMIC_HUB_PREFIX)) return null;
  try {
    const params = new URLSearchParams(raw.slice(DYNAMIC_HUB_PREFIX.length));
    const serviceTokens = (params.get("s") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s): s is AllInOneServiceId =>
        ALL_SERVICE_ORDER.includes(s as AllInOneServiceId)
      );

    const result = validateAllInOneHub({
      businessName: params.get("n") ?? "",
      tagline: params.get("t") ?? undefined,
      logoUrl: params.get("l") ?? null,
      enabledServices: serviceTokens,
      googleReviewUrl: params.get("gr") ?? undefined,
      contactName: params.get("cn") ?? undefined,
      contactPhone: params.get("cp") ?? undefined,
      contactRole: params.get("cr") ?? undefined,
      contactEmail: params.get("ce") ?? undefined,
      contactCity: params.get("cc") ?? undefined,
      whatsappPhone: params.get("wp") ?? undefined,
      whatsappMessage: params.get("wm") ?? undefined,
      instagramHandleOrUrl: params.get("ig") ?? undefined,
      facebookInput: params.get("fb") ?? undefined,
      youtubeInput: params.get("yt") ?? undefined,
      twitterInput: params.get("tw") ?? undefined,
      socialLabel: params.get("sl") ?? undefined,
      socialUrl: params.get("su") ?? undefined,
      upiId: params.get("ui") ?? undefined,
      upiPayeeName: params.get("un") ?? undefined,
      upiAmount: params.get("ua") ?? undefined,
      upiNote: params.get("ut") ?? undefined,
      websiteLabel: params.get("wl") ?? undefined,
      websiteUrl: params.get("wu") ?? undefined,
    });

    return result.sanitized;
  } catch {
    return null;
  }
}

export interface CardDestinationSummary {
  mode: QrModeId;
  modeLabel: string;
  displayUrl: string;
  isOfflinePayload: boolean;
  isHttpLink: boolean;
}

/** Summarize any saved `cards.destination_url` cleanly for dashboard tables & modals. */
export function describeCardDestination(destinationUrl: string): CardDestinationSummary {
  if (destinationUrl.startsWith(DYNAMIC_HUB_PREFIX)) {
    const parsed = parseAllInOneHubPayload(destinationUrl);
    if (parsed) {
      const serviceNames = parsed.enabledServices
        .map((id) => ALL_IN_ONE_SERVICES.find((s) => s.id === id)?.shortLabel ?? id)
        .join(", ");
      return {
        mode: "all_in_one",
        modeLabel: "All-in-One Hub",
        displayUrl: `${parsed.enabledServices.length} services · ${serviceNames}`,
        isOfflinePayload: false,
        isHttpLink: false,
      };
    }
    return {
      mode: "all_in_one",
      modeLabel: "All-in-One Hub",
      displayUrl: "Multi-Service Client Hub",
      isOfflinePayload: false,
      isHttpLink: false,
    };
  }
  if (destinationUrl.startsWith(DYNAMIC_CONTACT_PREFIX)) {
    const parsed = parseDynamicContactPayload(destinationUrl);
    return {
      mode: "vcard",
      modeLabel: "Contact Card",
      displayUrl: parsed
        ? `${parsed.fullName} · ${parsed.phone}`
        : "Dynamic Contact Card",
      isOfflinePayload: false,
      isHttpLink: false,
    };
  }

  if (destinationUrl.startsWith("BEGIN:VCARD")) {
    return {
      mode: "vcard",
      modeLabel: "Offline vCard",
      displayUrl: "Direct vCard 3.0 payload",
      isOfflinePayload: true,
      isHttpLink: false,
    };
  }

  if (destinationUrl.startsWith("upi://pay")) {
    return {
      mode: "upi",
      modeLabel: "UPI Payment",
      displayUrl: destinationUrl,
      isOfflinePayload: true,
      isHttpLink: false,
    };
  }

  if (destinationUrl.startsWith("WIFI:")) {
    const match = destinationUrl.match(/(?:^|;)S:([^;]+)/);
    return {
      mode: "wifi",
      modeLabel: "Wi-Fi",
      displayUrl: match?.[1] ? `SSID: ${match[1].replace(/\\([\\;,:"])/g, "$1")}` : "Wi-Fi Network",
      isOfflinePayload: true,
      isHttpLink: false,
    };
  }

  const safeHttp = isSafeHttpUrl(destinationUrl);

  if (safeHttp && /^https?:\/\/(www\.)?instagram\.com\//i.test(destinationUrl.trim())) {
    return {
      mode: "instagram",
      modeLabel: "Instagram",
      displayUrl: destinationUrl.trim().replace(/^https?:\/\//i, ""),
      isOfflinePayload: false,
      isHttpLink: true,
    };
  }

  if (safeHttp && /^https?:\/\/wa\.me\//i.test(destinationUrl.trim())) {
    return {
      mode: "whatsapp",
      modeLabel: "WhatsApp",
      displayUrl: destinationUrl.trim().replace(/^https?:\/\//i, ""),
      isOfflinePayload: false,
      isHttpLink: true,
    };
  }

  return {
    mode: "google_review",
    modeLabel: "Google Review",
    displayUrl: safeHttp
      ? destinationUrl.trim().replace(/^https?:\/\//i, "")
      : "Invalid or unsafe URL",
    isOfflinePayload: false,
    isHttpLink: safeHttp,
  };
}
