import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSafeMailtoHref,
  buildStandeeUpiUri,
  buildUpiAppLinks,
  buildVCardString,
  buildWhatsAppChatUrl,
  buildWifiQrString,
  describeCardDestination,
  isStructuredQrPayload,
  normalizeFacebookProfile,
  normalizeInstagramProfile,
  normalizePhoneNumber,
  normalizeTwitterProfile,
  normalizeYouTubeProfile,
  parseAllInOneHubPayload,
  parseDynamicContactPayload,
  sanitizeSafeLogoUrl,
  serializeAllInOneHubPayload,
  serializeDynamicContactPayload,
  validateAllInOneHub,
} from "./qr-modes.ts";

test("buildVCardString builds valid RFC vCard 3.0 with proper escaping and no duplicate WA", () => {
  const vcard = buildVCardString({
    fullName: "Sharma; Cafe, Co",
    role: "Founder & Chef",
    phone: "+91 98765 43210",
    sameAsPhoneForWhatsapp: true,
    email: "hello@sharmacafe.in",
    websiteOrSocial: "@sharmacafe",
    cityAddress: "Chandigarh, India",
  });

  assert.ok(vcard);
  assert.match(vcard, /^BEGIN:VCARD\r\nVERSION:3\.0\r\n/);
  assert.match(vcard, /N:Co;Sharma\\; Cafe\\,/);
  assert.match(vcard, /FN:Sharma\\; Cafe\\, Co/);
  assert.match(vcard, /TITLE:Founder & Chef/);
  assert.match(vcard, /TEL;TYPE=CELL,VOICE:\+919876543210/);
  assert.doesNotMatch(vcard, /TEL;TYPE=WORK,MSG:/);
  assert.match(vcard, /EMAIL;TYPE=INTERNET:hello@sharmacafe\.in/);
  assert.match(vcard, /URL:https:\/\/instagram\.com\/sharmacafe/);
  assert.match(vcard, /ADR;TYPE=WORK:;;Chandigarh\\, India;;;;/);
  assert.doesNotMatch(vcard, /PHOTO;/);
  assert.match(vcard, /\r\nEND:VCARD$/);
});

test("buildVCardString includes secondary WhatsApp when distinct from primary phone", () => {
  const vcard = buildVCardString({
    fullName: "Aarav Verma",
    phone: "+91 98765 43210",
    whatsapp: "+91 99887 76655",
  });
  assert.ok(vcard);
  assert.match(vcard, /TEL;TYPE=CELL,VOICE:\+919876543210/);
  assert.match(vcard, /TEL;TYPE=WORK,MSG:\+919988776655/);
});

test("dynamic contact payload round-trips cleanly via serialize/parse", () => {
  const raw = serializeDynamicContactPayload({
    fullName: "Apex Dental Studio",
    role: "Cosmetic Dentistry",
    phone: "+91 98111 22334",
    sameAsPhoneForWhatsapp: true,
    email: "care@apexdental.in",
    websiteOrSocial: "apexdental.in",
    cityAddress: "Mohali, PB",
  });

  const parsed = parseDynamicContactPayload(raw);
  assert.ok(parsed);
  assert.equal(parsed.fullName, "Apex Dental Studio");
  assert.equal(parsed.role, "Cosmetic Dentistry");
  assert.equal(parsed.phone, "+919811122334");
  assert.equal(parsed.whatsapp, "+919811122334");
  assert.equal(parsed.websiteOrSocial, "https://apexdental.in");
  assert.equal(parsed.cityAddress, "Mohali, PB");
});

test("normalizeInstagramProfile handles @handle, bare username, and full URL", () => {
  assert.deepEqual(normalizeInstagramProfile("@tapreview.studio"), {
    username: "tapreview.studio",
    url: "https://instagram.com/tapreview.studio",
  });
  assert.deepEqual(
    normalizeInstagramProfile("https://www.instagram.com/royalspice/?igsh=xyz"),
    {
      username: "royalspice",
      url: "https://instagram.com/royalspice",
    }
  );
  assert.equal(normalizeInstagramProfile("https://twitter.com/user"), null);
});

test("buildWhatsAppChatUrl builds wa.me link with default country helper and encoded message", () => {
  assert.equal(
    buildWhatsAppChatUrl("9876543210", "Hi! Need menu"),
    "https://wa.me/919876543210?text=Hi!%20Need%20menu"
  );
  assert.equal(
    buildWhatsAppChatUrl("+91 98765-43210"),
    "https://wa.me/919876543210"
  );
  assert.equal(buildWhatsAppChatUrl("123"), null);
});

test("buildStandeeUpiUri constructs open-amount and fixed-amount NPCI URIs", () => {
  assert.equal(
    buildStandeeUpiUri({
      upiId: "studio@okaxis",
      payeeName: "Studio North",
    }),
    "upi://pay?pa=studio%40okaxis&pn=Studio%20North&cu=INR"
  );
  assert.equal(
    buildStandeeUpiUri({
      upiId: "studio@okaxis",
      payeeName: "Studio North",
      fixedAmount: "499",
      note: "Counter Standee",
    }),
    "upi://pay?pa=studio%40okaxis&pn=Studio%20North&am=499.00&cu=INR&tn=Counter%20Standee"
  );
  assert.equal(
    buildStandeeUpiUri({ upiId: "invalid-upi", payeeName: "Studio" }),
    null
  );

  const appLinks = buildUpiAppLinks({
    upiId: "studio@okaxis",
    payeeName: "Studio North",
    fixedAmount: "150",
  });
  assert.ok(appLinks);
  assert.equal(
    appLinks.gpay,
    "gpay://upi/pay?pa=studio%40okaxis&pn=Studio%20North&am=150.00&cu=INR"
  );
  assert.equal(
    appLinks.phonepe,
    "phonepe://upi/pay?pa=studio%40okaxis&pn=Studio%20North&am=150.00&cu=INR"
  );
  assert.equal(
    appLinks.paytm,
    "paytmmp://pay?pa=studio%40okaxis&pn=Studio%20North&am=150.00&cu=INR"
  );
  assert.equal(
    appLinks.bhim,
    "bhim://upi/pay?pa=studio%40okaxis&pn=Studio%20North&am=150.00&cu=INR"
  );
  assert.equal(
    appLinks.generic,
    "upi://pay?pa=studio%40okaxis&pn=Studio%20North&am=150.00&cu=INR"
  );
  assert.equal(appLinks.apps.length, 4);
  assert.match(
    appLinks.apps[1].androidIntentUri,
    /^intent:\/\/pay\?.*package=com\.phonepe\.app.*S\.browser_fallback_url=https%3A%2F%2Fplay\.google\.com/
  );
  assert.equal(
    appLinks.apps[0].appStoreUrl,
    "https://apps.apple.com/in/app/google-pay-upi-cards-loans/id1193357041"
  );
});

test("buildWifiQrString escapes reserved characters and handles nopass", () => {
  assert.equal(
    buildWifiQrString({
      ssid: "Cafe;Guest:1",
      password: "pass\\word,1",
      security: "WPA",
    }),
    "WIFI:T:WPA;S:Cafe\\;Guest\\:1;P:pass\\\\word\\,1;;"
  );
  assert.equal(
    buildWifiQrString({
      ssid: "OpenLounge",
      password: "",
      security: "nopass",
    }),
    "WIFI:T:nopass;S:OpenLounge;;"
  );
  assert.equal(
    buildWifiQrString({ ssid: "Locked", password: "", security: "WPA" }),
    null
  );
});

test("describeCardDestination categorizes all stored destination formats", () => {
  assert.equal(describeCardDestination("https://g.page/r/123").mode, "google_review");
  assert.equal(describeCardDestination("https://instagram.com/cafe").mode, "instagram");
  assert.equal(describeCardDestination("https://wa.me/919876543210").mode, "whatsapp");
  assert.equal(describeCardDestination("upi://pay?pa=a@b&pn=X&cu=INR").mode, "upi");
  assert.equal(describeCardDestination("WIFI:T:WPA;S:MyNet;P:1234;;").mode, "wifi");
  assert.equal(describeCardDestination("BEGIN:VCARD\r\nVERSION:3.0\r\nEND:VCARD").mode, "vcard");
  assert.equal(normalizePhoneNumber("+91 (98765) 43210"), "+919876543210");
});

test("All-in-One Hub validates selected platforms and round-trips cleanly", () => {
  const missingSelection = validateAllInOneHub({
    businessName: "Spice Route Cafe",
    enabledServices: [],
  });
  assert.equal(missingSelection.isValid, false);

  const invalidUpi = validateAllInOneHub({
    businessName: "Spice Route Cafe",
    enabledServices: ["google_review", "upi"],
    googleReviewUrl: "g.page/r/spiceroute/review",
    upiId: "bad-upi",
  });
  assert.equal(invalidUpi.isValid, false);

  const raw = serializeAllInOneHubPayload({
    businessName: "Spice Route Cafe",
    tagline: "Artisan Coffee · Chandigarh",
    enabledServices: ["upi", "google_review", "whatsapp", "instagram", "contact"],
    googleReviewUrl: "g.page/r/spiceroute/review",
    contactName: "Chef Vikram",
    contactPhone: "+91 98765 43210",
    contactEmail: "hello@spiceroute.in",
    contactCity: "Sector 17, Chandigarh",
    whatsappPhone: "9876543210",
    whatsappMessage: "Hi! Table booking inquiry",
    instagramHandleOrUrl: "@spiceroutecafe",
    upiId: "spiceroute@okaxis",
    upiAmount: "250",
    upiNote: "Counter Order",
  });

  assert.ok(raw);
  assert.equal(isStructuredQrPayload(raw), true);

  const parsed = parseAllInOneHubPayload(raw);
  assert.ok(parsed);
  assert.deepEqual(parsed.enabledServices, [
    "google_review",
    "contact",
    "whatsapp",
    "instagram",
    "upi",
  ]);
  assert.equal(parsed.googleReviewUrl, "https://g.page/r/spiceroute/review");
  assert.equal(parsed.contact?.fullName, "Chef Vikram");
  assert.equal(parsed.contact?.phone, "+919876543210");
  assert.equal(parsed.whatsapp?.url, "https://wa.me/919876543210?text=Hi!%20Table%20booking%20inquiry");
  assert.equal(parsed.instagram?.url, "https://instagram.com/spiceroutecafe");
  assert.equal(parsed.upi?.payeeName, "Spice Route Cafe");
  assert.equal(
    parsed.upi?.uri,
    "upi://pay?pa=spiceroute%40okaxis&pn=Spice%20Route%20Cafe&am=250.00&cu=INR&tn=Counter%20Order"
  );

  const summary = describeCardDestination(raw);
  assert.equal(summary.mode, "all_in_one");
  assert.equal(summary.modeLabel, "All-in-One Hub");
  assert.match(summary.displayUrl, /5 services/);
});

test("describeCardDestination, logo sanitization, and mailto builder block unsafe URI protocols", () => {
  const xssLink = describeCardDestination("javascript:alert(1)");
  assert.equal(xssLink.isHttpLink, false);
  assert.equal(xssLink.displayUrl, "Invalid or unsafe URL");

  const dataLink = describeCardDestination("data:text/html,<script>alert(1)</script>");
  assert.equal(dataLink.isHttpLink, false);

  assert.equal(sanitizeSafeLogoUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeSafeLogoUrl("//evil.example.com/logo.png"), null);
  assert.equal(sanitizeSafeLogoUrl("/logos/cafe.png"), "/logos/cafe.png");
  assert.equal(
    sanitizeSafeLogoUrl("https://cdn.supabase.co/storage/v1/object/logo.png"),
    "https://cdn.supabase.co/storage/v1/object/logo.png"
  );

  assert.equal(buildSafeMailtoHref("bad\r\ncc=evil@x.com"), null);
  assert.equal(buildSafeMailtoHref("hello@cafe.com?subject=hack"), null);
  assert.equal(buildSafeMailtoHref("hello@cafe.com"), "mailto:hello@cafe.com");
});

test("extended social normalizers validate handles and platform URLs safely", () => {
  assert.deepEqual(normalizeFacebookProfile("@royalspice"), {
    displayHandle: "royalspice",
    url: "https://www.facebook.com/royalspice",
  });
  assert.equal(
    normalizeFacebookProfile("https://evil.example.com/royalspice"),
    null
  );
  assert.equal(normalizeFacebookProfile("javascript:alert(1)"), null);

  assert.deepEqual(normalizeYouTubeProfile("@RoyalSpiceKitchen"), {
    displayHandle: "@RoyalSpiceKitchen",
    url: "https://www.youtube.com/@RoyalSpiceKitchen",
  });
  assert.equal(
    normalizeYouTubeProfile("https://youtube.com/@RoyalSpiceKitchen")?.url,
    "https://youtube.com/@RoyalSpiceKitchen"
  );
  assert.equal(normalizeYouTubeProfile("https://vimeo.com/123"), null);

  assert.deepEqual(normalizeTwitterProfile("@royal_spice"), {
    displayHandle: "@royal_spice",
    url: "https://x.com/royal_spice",
  });
  assert.equal(normalizeTwitterProfile("https://not-x.com/abc"), null);
});

test("All-in-One Hub supports extended social links while preserving legacy tapreview:hub payloads", () => {
  const legacyPayload =
    "tapreview:hub?v=1&s=google_review%2Ccontact%2Cwhatsapp%2Cinstagram&n=Royal+Cafe&gr=https%3A%2F%2Fg.page%2Fr%2Fabc%2Freview&cn=Chef+Raj&cp=%2B919876543210&wp=%2B919876543210&wm=Hi&ig=royalcafe";
  const legacyParsed = parseAllInOneHubPayload(legacyPayload);
  assert.ok(legacyParsed);
  assert.deepEqual(legacyParsed.enabledServices, [
    "google_review",
    "contact",
    "whatsapp",
    "instagram",
  ]);
  assert.equal(legacyParsed.facebook, undefined);
  assert.equal(legacyParsed.youtube, undefined);
  assert.equal(legacyParsed.xTwitter, undefined);
  assert.equal(legacyParsed.customSocial, undefined);

  const extendedRaw = serializeAllInOneHubPayload({
    businessName: "Spice Route",
    enabledServices: [
      "google_review",
      "facebook",
      "youtube",
      "x_twitter",
      "social_link",
    ],
    googleReviewUrl: "https://g.page/r/spiceroute/review",
    facebookInput: "spicerouteofficial",
    youtubeInput: "@spiceroutekitchen",
    twitterInput: "@spiceroute_in",
    socialLabel: "LinkedIn",
    socialUrl: "https://linkedin.com/company/spice-route",
  });

  assert.ok(extendedRaw);
  const extendedParsed = parseAllInOneHubPayload(extendedRaw);
  assert.ok(extendedParsed);
  assert.deepEqual(extendedParsed.enabledServices, [
    "google_review",
    "facebook",
    "youtube",
    "x_twitter",
    "social_link",
  ]);
  assert.equal(
    extendedParsed.facebook?.url,
    "https://www.facebook.com/spicerouteofficial"
  );
  assert.equal(
    extendedParsed.youtube?.url,
    "https://www.youtube.com/@spiceroutekitchen"
  );
  assert.equal(extendedParsed.xTwitter?.url, "https://x.com/spiceroute_in");
  assert.equal(extendedParsed.customSocial?.label, "LinkedIn");
  assert.equal(
    extendedParsed.customSocial?.url,
    "https://linkedin.com/company/spice-route"
  );
});
