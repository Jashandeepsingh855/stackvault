function sanitizeMenuSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
}

export type MenuDietType = "veg" | "non_veg" | "egg";

export type MenuVibeId =
  | "cafe_bakery"
  | "grill_tandoor"
  | "fresh_bowls"
  | "bistro_lounge"
  | "coastal_seafood"
  | "dessert_patisserie";

export type MenuThemeId =
  | "espresso_roast"
  | "tandoor_ember"
  | "botanical_slate"
  | "midnight_bistro"
  | "coastal_ocean"
  | "velvet_patisserie";

export interface MenuCustomTheme {
  pageBg?: string;
  cardBg?: string;
  accentBg?: string;
}

export interface MenuDishItem {
  id: string;
  name: string;
  price: string;
  description: string;
  dietType: MenuDietType;
  isAvailable: boolean;
  imageUrl?: string;
}

export interface MenuSection {
  id: string;
  title: string;
  items: MenuDishItem[];
}

export interface MenuRecord {
  id: string;
  user_id?: string;
  slug: string;
  restaurant_name: string;
  tagline: string;
  logo_url: string | null;
  whatsapp_number: string;
  theme_id: MenuThemeId;
  custom_theme?: MenuCustomTheme;
  detected_vibe: MenuVibeId;
  sections: MenuSection[];
  is_active: boolean;
  scan_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface MenuThemeConfig {
  id: MenuThemeId;
  vibeId: MenuVibeId;
  label: string;
  vibeLabel: string;
  subtitle: string;
  pageBg: string;
  shellBg: string;
  cardBg: string;
  cardBorder: string;
  accentBg: string;
  accentText: string;
  accentMuted: string;
  badgeBg: string;
  badgeText: string;
  swatchHex: string;
}

export const MENU_THEMES: Record<MenuThemeId, MenuThemeConfig> = {
  espresso_roast: {
    id: "espresso_roast",
    vibeId: "cafe_bakery",
    label: "Espresso Roast",
    vibeLabel: "Café · Coffee · Bakery",
    subtitle: "Warm roasted obsidian & toasted cream-gold highlights",
    pageBg: "#0F0E0D",
    shellBg: "#161412",
    cardBg: "#1E1B18",
    cardBorder: "rgba(245, 224, 192, 0.14)",
    accentBg: "#F5E0C0",
    accentText: "#151617",
    accentMuted: "#D9C096",
    badgeBg: "rgba(245, 224, 192, 0.14)",
    badgeText: "#F5E0C0",
    swatchHex: "#D9A76A",
  },
  tandoor_ember: {
    id: "tandoor_ember",
    vibeId: "grill_tandoor",
    label: "Tandoor Ember",
    vibeLabel: "Grill · Tandoor · Desi",
    subtitle: "Charcoal ember surfaces with spiced saffron-amber contrast",
    pageBg: "#110F0E",
    shellBg: "#181412",
    cardBg: "#211B18",
    cardBorder: "rgba(245, 158, 11, 0.22)",
    accentBg: "#F59E0B",
    accentText: "#151617",
    accentMuted: "#FBBF24",
    badgeBg: "rgba(245, 158, 11, 0.16)",
    badgeText: "#FCD34D",
    swatchHex: "#F59E0B",
  },
  botanical_slate: {
    id: "botanical_slate",
    vibeId: "fresh_bowls",
    label: "Botanical Slate",
    vibeLabel: "Fresh · Bowls · Juice",
    subtitle: "Deep herb slate & crisp botanical mint accents",
    pageBg: "#0D1210",
    shellBg: "#121917",
    cardBg: "#18221F",
    cardBorder: "rgba(52, 211, 153, 0.2)",
    accentBg: "#6EE7B7",
    accentText: "#0B1411",
    accentMuted: "#34D399",
    badgeBg: "rgba(52, 211, 153, 0.14)",
    badgeText: "#6EE7B7",
    swatchHex: "#34D399",
  },
  midnight_bistro: {
    id: "midnight_bistro",
    vibeId: "bistro_lounge",
    label: "Midnight Bistro",
    vibeLabel: "Bistro · Lounge · Kitchen",
    subtitle: "Satin obsidian surfaces with champagne gold precision",
    pageBg: "#101114",
    shellBg: "#16181D",
    cardBg: "#1D2028",
    cardBorder: "rgba(214, 226, 250, 0.16)",
    accentBg: "#F5E0C0",
    accentText: "#151617",
    accentMuted: "#D6E2FA",
    badgeBg: "rgba(214, 226, 250, 0.14)",
    badgeText: "#D6E2FA",
    swatchHex: "#93C5FD",
  },
  coastal_ocean: {
    id: "coastal_ocean",
    vibeId: "coastal_seafood",
    label: "Coastal Slate",
    vibeLabel: "Coastal · Seafood · Bar",
    subtitle: "Deep abyssal navy slate with sea-glass cyan highlights",
    pageBg: "#0B1116",
    shellBg: "#101920",
    cardBg: "#16232D",
    cardBorder: "rgba(56, 189, 248, 0.2)",
    accentBg: "#7DD3FC",
    accentText: "#09131A",
    accentMuted: "#38BDF8",
    badgeBg: "rgba(56, 189, 248, 0.14)",
    badgeText: "#BAE6FD",
    swatchHex: "#38BDF8",
  },
  velvet_patisserie: {
    id: "velvet_patisserie",
    vibeId: "dessert_patisserie",
    label: "Velvet Berry",
    vibeLabel: "Patisserie · Gelato · Sweets",
    subtitle: "Dark cocoa plum velvet with rose-champagne highlights",
    pageBg: "#130E12",
    shellBg: "#1B1419",
    cardBg: "#251B22",
    cardBorder: "rgba(244, 114, 182, 0.22)",
    accentBg: "#FBCFE8",
    accentText: "#1C1018",
    accentMuted: "#F472B6",
    badgeBg: "rgba(244, 114, 182, 0.15)",
    badgeText: "#FBCFE8",
    swatchHex: "#F472B6",
  },
};

export const MENU_THEME_LIST: MenuThemeConfig[] = [
  MENU_THEMES.espresso_roast,
  MENU_THEMES.tandoor_ember,
  MENU_THEMES.botanical_slate,
  MENU_THEMES.midnight_bistro,
  MENU_THEMES.coastal_ocean,
  MENU_THEMES.velvet_patisserie,
];

const VIBE_KEYWORDS: Record<
  MenuVibeId,
  { themeId: MenuThemeId; label: string; keywords: string[] }
> = {
  cafe_bakery: {
    themeId: "espresso_roast",
    label: "Café · Coffee · Bakery",
    keywords: [
      "espresso",
      "latte",
      "cappuccino",
      "americano",
      "mocha",
      "coffee",
      "brew",
      "cold brew",
      "croissant",
      "bakery",
      "pastry",
      "cake",
      "brownie",
      "muffin",
      "waffle",
      "pancake",
      "tiramisu",
      "boba",
      "chai",
      "frappe",
      "macchiato",
      "cafe",
      "roast",
    ],
  },
  grill_tandoor: {
    themeId: "tandoor_ember",
    label: "Grill · Tandoor · Desi",
    keywords: [
      "tandoor",
      "tandoori",
      "tikka",
      "kebab",
      "kabab",
      "biryani",
      "masala",
      "paneer",
      "naan",
      "roti",
      "kulcha",
      "curry",
      "dal",
      "makhani",
      "kadai",
      "seekh",
      "chaap",
      "momos",
      "thali",
      "paratha",
      "butter chicken",
      "korma",
      "grill",
      "charcoal",
      "bbq",
      "chilli",
      "manchurian",
    ],
  },
  fresh_bowls: {
    themeId: "botanical_slate",
    label: "Fresh · Bowls · Juice",
    keywords: [
      "bowl",
      "salad",
      "smoothie",
      "juice",
      "cold-pressed",
      "detox",
      "acai",
      "poke",
      "quinoa",
      "avocado",
      "matcha",
      "protein",
      "keto",
      "vegan",
      "gluten-free",
      "fresh",
      "sprout",
      "chia",
      "kombucha",
      "granola",
      "green tea",
      "wrap",
    ],
  },
  bistro_lounge: {
    themeId: "midnight_bistro",
    label: "Bistro · Lounge · Kitchen",
    keywords: [
      "pasta",
      "risotto",
      "truffle",
      "steak",
      "burger",
      "slider",
      "mocktail",
      "cocktail",
      "dimsum",
      "dim sum",
      "ramen",
      "tapas",
      "bruschetta",
      "pizza",
      "sourdough",
      "carpaccio",
      "fondue",
      "sizzler",
      "bistro",
      "lounge",
      "mezze",
    ],
  },
  coastal_seafood: {
    themeId: "coastal_ocean",
    label: "Coastal · Seafood · Grill",
    keywords: [
      "fish",
      "salmon",
      "prawn",
      "prawns",
      "shrimp",
      "crab",
      "lobster",
      "calamari",
      "pomfret",
      "seafood",
      "coastal",
      "malabar",
      "goan",
      "sushi",
      "sashimi",
      "oyster",
      "tuna",
      "ceviche",
    ],
  },
  dessert_patisserie: {
    themeId: "velvet_patisserie",
    label: "Patisserie · Desserts · Gelato",
    keywords: [
      "gelato",
      "ice cream",
      "sorbet",
      "sundae",
      "cheesecake",
      "macaron",
      "macarons",
      "patisserie",
      "fondant",
      "kunafa",
      "baklava",
      "gulab jamun",
      "rasmalai",
      "dessert",
      "sweets",
      "mithai",
      "milkcake",
    ],
  },
};

export function createMenuLocalId(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

/**
 * Analyze restaurant name, section headers, dish titles, and descriptions to sense
 * the culinary vibe and select a cohesive dark theme automatically.
 */
export function detectMenuVibeAndTheme(
  restaurantName: string,
  sections: MenuSection[]
): {
  vibe: MenuVibeId;
  themeId: MenuThemeId;
  vibeLabel: string;
  matchedKeywords: string[];
} {
  const corpusParts = [restaurantName];
  for (const section of sections) {
    corpusParts.push(section.title);
    for (const item of section.items) {
      corpusParts.push(item.name, item.description);
    }
  }
  const haystack = corpusParts.join(" ").toLowerCase();

  let bestVibe: MenuVibeId = "bistro_lounge";
  let bestScore = -1;
  let bestMatches: string[] = [];

  (Object.keys(VIBE_KEYWORDS) as MenuVibeId[]).forEach((vibeKey) => {
    const spec = VIBE_KEYWORDS[vibeKey];
    const matches: string[] = [];
    for (const kw of spec.keywords) {
      if (haystack.includes(kw)) {
        matches.push(kw);
      }
    }
    if (matches.length > bestScore) {
      bestScore = matches.length;
      bestVibe = vibeKey;
      bestMatches = matches.slice(0, 5);
    }
  });

  if (bestScore <= 0) {
    bestVibe = "bistro_lounge";
  }

  return {
    vibe: bestVibe,
    themeId: VIBE_KEYWORDS[bestVibe].themeId,
    vibeLabel: VIBE_KEYWORDS[bestVibe].label,
    matchedKeywords: bestMatches,
  };
}

/** Generate a clean URL slug for `/menu/[slug]`. */
export function generateMenuSlug(restaurantName?: string): string {
  const base = restaurantName ? sanitizeMenuSlug(restaurantName) : "";
  const suffix = Math.floor(100 + Math.random() * 900);
  if (!base || base === "menu" || base === "menus") {
    return `kitchen-${suffix}`;
  }
  return `${base.slice(0, 26).replace(/-+$/g, "")}-${suffix}`;
}

/** Normalize dish price display without corrupting existing currency symbols or slash variants. */
export function formatDishPrice(rawPrice: string): string {
  const trimmed = rawPrice.trim();
  if (!trimmed) return "Ask";
  if (/^[₹$€£]/.test(trimmed) || /^(rs\.?|inr)\b/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\d/.test(trimmed)) {
    return `₹${trimmed}`;
  }
  return trimmed;
}

/** Normalize WhatsApp ordering link for a diner viewing a public menu. */
export function buildMenuWhatsAppOrderUrl(
  whatsappNumber: string,
  restaurantName: string,
  dishName?: string
): string | null {
  let digits = whatsappNumber.replace(/[^\d]/g, "");
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (digits.length < 7) {
    return null;
  }
  const msg = dishName
    ? `Hi ${restaurantName}, I'd like to order: ${dishName}`
    : `Hi ${restaurantName}, I'm browsing your QRNova menu and would like to place an order.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

/** Infer Veg / Non-Veg / Egg cleanly from AI output or dish text fallback. */
export function normalizeMenuDietType(
  rawDiet: unknown,
  dishName = "",
  description = ""
): MenuDietType {
  const normalized = String(rawDiet ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (
    normalized === "non_veg" ||
    normalized === "nonveg" ||
    normalized === "meat"
  ) {
    return "non_veg";
  }
  if (normalized === "egg" || normalized === "eggitarian") {
    return "egg";
  }
  if (normalized === "veg" || normalized === "vegetarian" || normalized === "vegan") {
    return "veg";
  }

  const combined = `${dishName} ${description}`.toLowerCase();
  if (
    /\b(chicken|mutton|lamb|fish|prawn|shrimp|salmon|tuna|beef|pork|bacon|ham|pepperoni|salami|keema|seekh|duck|crab)\b/.test(
      combined
    )
  ) {
    return "non_veg";
  }
  if (/\b(egg|omelette|omelet|bhurji|shakshuka|eggless)\b/.test(combined)) {
    return /\beggless\b/.test(combined) ? "veg" : "egg";
  }
  return "veg";
}

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function normalizeHex(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : undefined;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function isColorLight(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 145;
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const clamp = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  const r = a.r * (1 - ratioB) + b.r * ratioB;
  const g = a.g * (1 - ratioB) + b.g * ratioB;
  const bl = a.b * (1 - ratioB) + b.b * ratioB;
  return `#${clamp(r)}${clamp(g)}${clamp(bl)}`.toUpperCase();
}

function rgbaFromHex(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Decode stored `theme_id` (supports `"baseId"` or `"baseId|#page|#card|#accent"`). */
export function parseMenuThemeValue(
  rawTheme: unknown,
  fallbackId: MenuThemeId = "espresso_roast"
): { baseId: MenuThemeId; custom?: MenuCustomTheme } {
  const str = String(rawTheme ?? "").trim();
  if (!str) return { baseId: fallbackId };
  const [rawBase, rawPage, rawCard, rawAccent] = str.split("|");
  const baseId: MenuThemeId =
    rawBase && rawBase in MENU_THEMES
      ? (rawBase as MenuThemeId)
      : fallbackId;
  const pageBg = normalizeHex(rawPage);
  const cardBg = normalizeHex(rawCard);
  const accentBg = normalizeHex(rawAccent);
  if (pageBg || cardBg || accentBg) {
    return {
      baseId,
      custom: { pageBg, cardBg, accentBg },
    };
  }
  return { baseId };
}

/** Encode preset ID + optional custom colors into `public.menus.theme_id` text safely. */
export function encodeMenuThemeValue(
  baseId: MenuThemeId,
  custom?: MenuCustomTheme
): string {
  const pageBg = normalizeHex(custom?.pageBg);
  const cardBg = normalizeHex(custom?.cardBg);
  const accentBg = normalizeHex(custom?.accentBg);
  if (!pageBg && !cardBg && !accentBg) {
    return baseId;
  }
  const base = MENU_THEMES[baseId] ?? MENU_THEMES.espresso_roast;
  return `${baseId}|${pageBg ?? base.pageBg}|${cardBg ?? base.cardBg}|${
    accentBg ?? base.accentBg
  }`;
}

const TAILORED_ACCENT_POOL: Record<MenuThemeId, string[]> = {
  espresso_roast: ["#F5E0C0", "#E8B982", "#FCD9B6", "#DDB892"],
  tandoor_ember: ["#F59E0B", "#FB923C", "#FBBF24", "#F97316"],
  botanical_slate: ["#6EE7B7", "#A3E635", "#34D399", "#5EEAD4"],
  midnight_bistro: ["#F5E0C0", "#93C5FD", "#C4B5FD", "#E2E8F0"],
  coastal_ocean: ["#7DD3FC", "#2DD4BF", "#67E8F9", "#60A5FA"],
  velvet_patisserie: ["#FBCFE8", "#FDA4AF", "#F9A8D4", "#FDE68A"],
};

/**
 * Generates a unique brand-tailored dark culinary palette for a restaurant
 * from its cuisine base, name signature, and optional AI theme hint.
 */
export function buildTailoredCustomTheme(
  restaurantName: string,
  baseId: MenuThemeId,
  aiHint?: { primaryAccent?: unknown; surfaceBg?: unknown }
): MenuCustomTheme {
  const base = MENU_THEMES[baseId] ?? MENU_THEMES.espresso_roast;
  const accents = TAILORED_ACCENT_POOL[baseId] ?? [base.accentBg];
  const seed = hashStringDeterministic(restaurantName.trim().toLowerCase() || baseId);

  const hintAccent = normalizeHex(aiHint?.primaryAccent);
  const accentBg =
    hintAccent && isColorLight(hintAccent)
      ? hintAccent
      : accents[seed % accents.length];

  const hintSurface = normalizeHex(aiHint?.surfaceBg);
  const darkSurface =
    hintSurface && !isColorLight(hintSurface)
      ? mixHex(hintSurface, "#0D0E10", 0.35)
      : mixHex(base.pageBg, accentBg, 0.05 + (seed % 4) * 0.015);

  const cardBg = mixHex(darkSurface, accentBg, 0.11);
  return {
    pageBg: darkSurface,
    cardBg,
    accentBg,
  };
}

/** Merge base theme preset with optional per-menu tailored/manual overrides. */
export function resolveEffectiveMenuTheme(menu: {
  theme_id: MenuThemeId;
  custom_theme?: MenuCustomTheme;
}): MenuThemeConfig {
  const parsed = parseMenuThemeValue(menu.theme_id, "espresso_roast");
  const base = MENU_THEMES[parsed.baseId] ?? MENU_THEMES.espresso_roast;
  const custom = menu.custom_theme ?? parsed.custom;
  if (!custom?.pageBg && !custom?.cardBg && !custom?.accentBg) {
    return base;
  }

  const pageBg = normalizeHex(custom.pageBg) ?? base.pageBg;
  const safePageBg = isColorLight(pageBg)
    ? mixHex(pageBg, "#111214", 0.86)
    : pageBg;
  const cardBg = normalizeHex(custom.cardBg) ?? mixHex(safePageBg, "#FFFFFF", 0.07);
  const safeCardBg = isColorLight(cardBg)
    ? mixHex(safePageBg, "#FFFFFF", 0.08)
    : cardBg;
  const shellBg = mixHex(safePageBg, safeCardBg, 0.45);
  const accentBg = normalizeHex(custom.accentBg) ?? base.accentBg;
  const accentText = isColorLight(accentBg) ? "#151617" : "#FFFFFF";
  const accentMuted = isColorLight(accentBg)
    ? mixHex(accentBg, "#FFFFFF", 0.15)
    : mixHex(accentBg, "#FFFFFF", 0.55);

  return {
    ...base,
    pageBg: safePageBg,
    shellBg,
    cardBg: safeCardBg,
    cardBorder: rgbaFromHex(accentBg, 0.22),
    accentBg,
    accentText,
    accentMuted,
    badgeBg: rgbaFromHex(accentBg, 0.16),
    badgeText: accentMuted,
    swatchHex: accentBg,
  };
}

type DishArtCategory =
  | "steak_grill"
  | "chicken"
  | "seafood"
  | "rice_biryani"
  | "bread_toast"
  | "burger_wrap"
  | "pasta_noodles"
  | "pizza"
  | "dessert"
  | "coffee_drink"
  | "soup_curry"
  | "salad_bowl"
  | "plate";

function inferDishArtCategory(
  dishName: string,
  sectionTitle = ""
): DishArtCategory {
  const dishLower = dishName.toLowerCase();
  const corpus = `${dishName} ${sectionTitle}`.toLowerCase();

  if (
    /\b(steak|ribeye|sirloin|tenderloin|chops|brisket|ribs|sizzler|cutlet)\b/.test(
      dishLower
    )
  ) {
    return "steak_grill";
  }
  if (
    /\b(fish|salmon|prawn|prawns|shrimp|crab|lobster|calamari|tuna|pomfret|sushi|sashimi|oyster|seafood)\b/.test(
      corpus
    )
  ) {
    return "seafood";
  }
  if (
    /\b(espresso|latte|cappuccino|americano|mocha|coffee|brew|chai|matcha|tea|frappe|macchiato|milkshake|mojito|mocktail|cocktail|cooler|juice|lemonade|soda|shake|drink)\b/.test(
      corpus
    )
  ) {
    return "coffee_drink";
  }
  if (
    /\b(cake|brownie|pastry|tiramisu|waffle|pancake|muffin|cookie|dessert|cheesecake|gelato|ice cream|sorbet|tart|pie|kunafa|baklava|gulab|halwa|rasmalai|pudding|mousse)\b/.test(
      corpus
    )
  ) {
    return "dessert";
  }
  if (
    /\b(pizza|flatbread|margherita|pepperoni|calzone|focaccia)\b/.test(dishLower)
  ) {
    return "pizza";
  }
  if (
    /\b(pasta|spaghetti|penne|lasagna|ravioli|fettuccine|noodle|noodles|ramen|hakka|chowmein|udon|momo|momos|dumpling|dimsum|dim sum|gnocchi)\b/.test(
      corpus
    )
  ) {
    return "pasta_noodles";
  }
  if (
    /\b(biryani|pulao|fried rice|risotto|khichdi|handi|jeera rice|steamed rice|rice)\b/.test(
      dishLower
    )
  ) {
    return "rice_biryani";
  }
  if (
    /\b(burger|sandwich|slider|wrap|taco|roll|frankie|fries|sub|panini|burrito|quesadilla)\b/.test(
      corpus
    )
  ) {
    return "burger_wrap";
  }
  if (
    /\b(naan|roti|paratha|kulcha|sourdough|toast|bruschetta|garlic bread|croissant|bagel|bun|bread)\b/.test(
      dishLower
    )
  ) {
    return "bread_toast";
  }
  if (
    /\b(chicken|wings|drumstick|tikka|tandoor|tandoori|kebab|kabab|seekh|skewer|bbq|butter chicken|mutton|lamb)\b/.test(
      dishLower
    )
  ) {
    return "chicken";
  }
  if (
    /\b(salad|bowl|poke|quinoa|avocado|smoothie|acai|detox|sprout|fruit|granola)\b/.test(
      corpus
    )
  ) {
    return "salad_bowl";
  }
  if (
    /\b(soup|curry|dal|makhani|masala|korma|gravy|stew|broth|shorba|paneer|kadai|palak|chole)\b/.test(
      corpus
    )
  ) {
    return "soup_curry";
  }
  return "plate";
}

function hashStringDeterministic(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const DISH_CATEGORY_PALETTE: Record<DishArtCategory, [string, string]> = {
  steak_grill: ["#FB923C", "#241612"],
  chicken: ["#F59E0B", "#221810"],
  seafood: ["#38BDF8", "#101E28"],
  rice_biryani: ["#FBBF24", "#211B11"],
  bread_toast: ["#F5E0C0", "#1E1914"],
  burger_wrap: ["#FB7185", "#231418"],
  pasta_noodles: ["#FDBA74", "#211914"],
  pizza: ["#F97316", "#231612"],
  dessert: ["#F472B6", "#23141E"],
  coffee_drink: ["#E8B982", "#1B1612"],
  soup_curry: ["#F59E0B", "#221711"],
  salad_bowl: ["#34D399", "#101F19"],
  plate: ["#D6E2FA", "#171A21"],
};

/**
 * Generates distinct, deterministic SVG dish artwork per item category & name
 * so every menu item displays an appetizing custom illustration with zero external dependencies.
 */
export function buildAutoDishImageUrl(
  dishName: string,
  dietType: MenuDietType = "veg",
  sectionTitle = ""
): string {
  const category = inferDishArtCategory(dishName, sectionTitle);
  const seed = hashStringDeterministic(`${dishName}:${sectionTitle}:${category}`);
  const [catAccent, bgBase] = DISH_CATEGORY_PALETTE[category];
  const secondaryAccents = ["#F5E0C0", "#F59E0B", "#6EE7B7", "#D6E2FA", "#FDA4AF"];
  const accent = seed % 3 === 0 ? secondaryAccents[seed % secondaryAccents.length] : catAccent;
  const dietDot =
    dietType === "non_veg"
      ? "#EF4444"
      : dietType === "egg"
      ? "#F59E0B"
      : "#22C55E";

  let glyph = "";
  switch (category) {
    case "steak_grill":
      glyph = `<rect x="19" y="25" width="34" height="24" rx="10" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.3"/><path d="M26 30l18 14M33 28l15 11M23 36l14 11" stroke="${accent}" stroke-width="2" stroke-linecap="round"/><circle cx="29" cy="36" r="3" fill="${accent}" opacity="0.8"/>`;
      break;
    case "chicken":
      glyph = `<path d="M22 48L48 22" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/><rect x="26" y="34" width="10" height="8" rx="3" transform="rotate(-45 26 34)" fill="${accent}" opacity="0.9"/><rect x="35" y="25" width="10" height="8" rx="3" transform="rotate(-45 35 25)" fill="${accent}" opacity="0.65"/><path d="M20 53h32" stroke="${accent}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`;
      break;
    case "seafood":
      glyph = `<path d="M20 37c6-9 17-12 27-6l6-6v24l-6-6c-10 6-21 3-27-6Z" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-width="2.3" stroke-linejoin="round"/><circle cx="29" cy="35" r="2" fill="${accent}"/><path d="M36 31c2 4 2 8 0 12" stroke="${accent}" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case "rice_biryani":
      glyph = `<path d="M19 36h34c0 10-7 16-17 16s-17-6-17-16Z" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.4"/><path d="M23 36c3-6 23-6 26 0" fill="none" stroke="${accent}" stroke-width="2"/><path d="M29 22c0 3 2 4 2 7m7-8c0 3 2 5 2 8m6-6c0 2 1.5 3.5 1.5 6" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case "bread_toast":
      glyph = `<path d="M21 32c0-7 7-11 15-11s15 4 15 11l-3 18H24l-3-18Z" fill="${accent}" fill-opacity="0.15" stroke="${accent}" stroke-width="2.3" stroke-linejoin="round"/><path d="M29 31l7-3 7 3M28 40l8-2 8 2" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>`;
      break;
    case "burger_wrap":
      glyph = `<path d="M21 32c0-7 6-11 15-11s15 4 15 11H21Z" fill="${accent}" fill-opacity="0.2" stroke="${accent}" stroke-width="2.3"/><path d="M20 37c4-2 8 2 12 0s8 2 12 0 6 0 8 0" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/><path d="M21 43h30v4a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4v-4Z" fill="none" stroke="${accent}" stroke-width="2.3"/>`;
      break;
    case "pasta_noodles":
      glyph = `<path d="M20 38h32a16 16 0 0 1-32 0Z" fill="${accent}" fill-opacity="0.15" stroke="${accent}" stroke-width="2.3"/><path d="M24 38c3-7 7-9 12-9s9 2 12 9" fill="none" stroke="${accent}" stroke-width="2"/><path d="M26 24l22-5M26 29l23-3" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`;
      break;
    case "pizza":
      glyph = `<path d="M36 19L53 50c-11 4-23 4-34 0L36 19Z" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.3" stroke-linejoin="round"/><circle cx="35" cy="34" r="2.5" fill="${accent}"/><circle cx="41" cy="42" r="2.5" fill="${accent}"/><circle cx="31" cy="43" r="2.2" fill="${accent}" opacity="0.8"/>`;
      break;
    case "dessert":
      glyph = `<path d="M21 43h30l-3 9H24l-3-9Z" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.3" stroke-linejoin="round"/><path d="M23 43c0-8 6-14 13-14s13 6 13 14" fill="none" stroke="${accent}" stroke-width="2.3"/><circle cx="36" cy="23" r="3.5" fill="${accent}"/>`;
      break;
    case "coffee_drink":
      glyph = `<path d="M23 29h24v13a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10V29Z" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.3"/><path d="M47 32h4a4 4 0 0 1 0 8h-4" fill="none" stroke="${accent}" stroke-width="2.3"/><path d="M30 19c0 3 2 4 2 6m7-6c0 3 2 4 2 6" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case "soup_curry":
      glyph = `<path d="M19 36h34a17 17 0 0 1-34 0Z" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.3"/><ellipse cx="36" cy="36" rx="11" ry="3.5" fill="none" stroke="${accent}" stroke-width="1.6" opacity="0.8"/><path d="M32 23c0 2.5 2 3.5 2 6m7-7c0 2.5 2 4 2 7" stroke="${accent}" stroke-width="1.9" stroke-linecap="round"/>`;
      break;
    case "salad_bowl":
      glyph = `<path d="M20 37h32a16 16 0 0 1-32 0Z" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.3"/><path d="M25 37c1-6 6-10 11-10s10 4 11 10" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="31" cy="31" r="2.4" fill="${accent}"/><circle cx="40" cy="32" r="2.4" fill="${accent}"/>`;
      break;
    default:
      glyph = `<circle cx="36" cy="37" r="15" fill="${accent}" fill-opacity="0.12" stroke="${accent}" stroke-width="2.3"/><circle cx="36" cy="37" r="8" fill="none" stroke="${accent}" stroke-width="1.7" opacity="0.7"/><path d="M36 29v16M28 37h16" stroke="${accent}" stroke-width="1.6" stroke-linecap="round" opacity="0.45"/>`;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><defs><radialGradient id="g" cx="32%" cy="24%" r="78%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/><stop offset="100%" stop-color="${bgBase}" stop-opacity="1"/></radialGradient></defs><rect width="72" height="72" rx="16" fill="${bgBase}"/><rect width="72" height="72" rx="16" fill="url(#g)"/><rect x="1.5" y="1.5" width="69" height="69" rx="14.5" fill="none" stroke="${accent}" stroke-opacity="0.26" stroke-width="1.2"/>${glyph}<circle cx="58" cy="14" r="3.5" fill="${dietDot}"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Validate custom or stored dish image URLs safely (blocks javascript: / vbscript:). */
export function sanitizeDishImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("/")
  ) {
    return trimmed;
  }
  return undefined;
}

/**
 * Safely parse JSON from LLM output, stripping markdown code fences, prose wrappers,
 * and trailing commas without crashing on unexpected model output.
 */
export function extractMenuJsonObject(
  rawText: string
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const input = String(rawText ?? "").trim();
  if (!input) {
    return { ok: false, error: "Model returned an empty response." };
  }

  const candidates: string[] = [];
  const fenceMatch = input.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    candidates.push(fenceMatch[1].trim());
  }

  const strippedDirect = input
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (strippedDirect && !candidates.includes(strippedDirect)) {
    candidates.push(strippedDirect);
  }

  const firstObj = input.indexOf("{");
  const lastObj = input.lastIndexOf("}");
  if (firstObj >= 0 && lastObj > firstObj) {
    const slicedObj = input.slice(firstObj, lastObj + 1);
    if (!candidates.includes(slicedObj)) {
      candidates.push(slicedObj);
    }
  }

  const firstArr = input.indexOf("[");
  const lastArr = input.lastIndexOf("]");
  if (firstArr >= 0 && lastArr > firstArr && (firstObj < 0 || firstArr < firstObj)) {
    const slicedArr = input.slice(firstArr, lastArr + 1);
    if (!candidates.includes(slicedArr)) {
      candidates.push(slicedArr);
    }
  }

  for (const candidate of candidates) {
    const cleaned = candidate.replace(/,\s*([}\]])/g, "$1");
    try {
      const parsed: unknown = JSON.parse(cleaned);
      if (Array.isArray(parsed)) {
        return { ok: true, data: { sections: parsed } };
      }
      if (parsed && typeof parsed === "object") {
        return { ok: true, data: parsed as Record<string, unknown> };
      }
    } catch {
      // Try next candidate
    }
  }

  return {
    ok: false,
    error: "Model response did not contain valid menu JSON.",
  };
}

/** Normalize raw parsed AI JSON or stored DB JSONB into safe typed MenuSection[]. */
export function normalizeMenuSections(rawSections: unknown): MenuSection[] {
  if (!Array.isArray(rawSections)) return [];
  const normalized: MenuSection[] = [];

  for (const rawSection of rawSections) {
    if (!rawSection || typeof rawSection !== "object") continue;
    const sec = rawSection as Record<string, unknown>;
    const title = String(sec.title ?? sec.name ?? sec.category ?? "").trim();
    const rawItems = Array.isArray(sec.items)
      ? sec.items
      : Array.isArray(sec.dishes)
      ? sec.dishes
      : [];

    const items: MenuDishItem[] = [];
    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const name = String(item.name ?? item.title ?? "").trim();
      if (!name) continue;

      const description = String(item.description ?? item.notes ?? "").trim();
      const priceRaw = item.price ?? item.amount ?? "";
      const price =
        typeof priceRaw === "number"
          ? String(priceRaw)
          : String(priceRaw ?? "").trim();
      const dietType = normalizeMenuDietType(
        item.dietType ?? item.diet_type ?? item.diet,
        name,
        description
      );
      const rawImg = sanitizeDishImageUrl(
        item.imageUrl ?? item.image_url ?? item.image
      );
      const imageUrl =
        rawImg && !rawImg.startsWith("data:image/svg+xml")
          ? rawImg
          : buildAutoDishImageUrl(name, dietType, title || "Chef's Selection");

      items.push({
        id:
          typeof item.id === "string" && item.id.trim()
            ? item.id
            : createMenuLocalId("dish"),
        name,
        price,
        description,
        dietType,
        isAvailable:
          typeof item.isAvailable === "boolean"
            ? item.isAvailable
            : typeof item.is_available === "boolean"
            ? item.is_available
            : true,
        imageUrl,
      });
    }

    if (title || items.length > 0) {
      normalized.push({
        id:
          typeof sec.id === "string" && sec.id.trim()
            ? sec.id
            : createMenuLocalId("sec"),
        title: title || "Chef's Selection",
        items,
      });
    }
  }

  return normalized;
}

export function createStarterMenu(
  restaurantName = "",
  options?: { deterministic?: boolean }
): MenuRecord {
  const det = Boolean(options?.deterministic);
  const defaultSections: MenuSection[] = [
    {
      id: det ? "starter-sec-1" : createMenuLocalId("sec"),
      title: "Signature Plates",
      items: [
        {
          id: det ? "starter-dish-1" : createMenuLocalId("dish"),
          name: "Smoked Burrata Flatbread",
          price: "340",
          description: "Charred sourdough, heirloom tomato confit, cold-pressed basil oil.",
          dietType: "veg",
          isAvailable: true,
          imageUrl: buildAutoDishImageUrl(
            "Smoked Burrata Flatbread",
            "veg",
            "Signature Plates"
          ),
        },
        {
          id: det ? "starter-dish-2" : createMenuLocalId("dish"),
          name: "Charcoal Pepper Chicken Skewers",
          price: "420",
          description: "Slow-roasted over white ember with roasted garlic toum.",
          dietType: "non_veg",
          isAvailable: true,
          imageUrl: buildAutoDishImageUrl(
            "Charcoal Pepper Chicken Skewers",
            "non_veg",
            "Signature Plates"
          ),
        },
      ],
    },
    {
      id: det ? "starter-sec-2" : createMenuLocalId("sec"),
      title: "Craft Brews & Coolers",
      items: [
        {
          id: det ? "starter-dish-3" : createMenuLocalId("dish"),
          name: "Single-Origin Pour Over",
          price: "210",
          description: "Chikmagalur light roast with toasted hazelnut notes.",
          dietType: "veg",
          isAvailable: true,
          imageUrl: buildAutoDishImageUrl(
            "Single-Origin Pour Over",
            "veg",
            "Craft Brews & Coolers"
          ),
        },
      ],
    },
  ];

  const cleanName = restaurantName.trim() || "Noir Kitchen & Roastery";
  const detected = detectMenuVibeAndTheme(cleanName, defaultSections);
  const detSlug = sanitizeMenuSlug(cleanName) || "noir-kitchen-roastery";

  return {
    id: det ? "starter-menu" : createMenuLocalId("menu"),
    slug: det ? detSlug : generateMenuSlug(cleanName),
    restaurant_name: cleanName,
    tagline: "Wood-fired small plates & craft roasts",
    logo_url: null,
    whatsapp_number: "",
    theme_id: detected.themeId,
    custom_theme: det
      ? undefined
      : buildTailoredCustomTheme(cleanName, detected.themeId),
    detected_vibe: detected.vibe,
    sections: defaultSections,
    is_active: true,
    scan_count: 0,
  };
}
