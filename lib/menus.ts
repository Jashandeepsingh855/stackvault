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
  | "bistro_lounge";

export type MenuThemeId =
  | "espresso_roast"
  | "tandoor_ember"
  | "botanical_slate"
  | "midnight_bistro";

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
};

export const MENU_THEME_LIST: MenuThemeConfig[] = [
  MENU_THEMES.espresso_roast,
  MENU_THEMES.tandoor_ember,
  MENU_THEMES.botanical_slate,
  MENU_THEMES.midnight_bistro,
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
      "sushi",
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

type DishArtCategory =
  | "coffee"
  | "bakery"
  | "grill"
  | "pizza"
  | "burger"
  | "bowl"
  | "asian"
  | "plate";

function inferDishArtCategory(
  dishName: string,
  sectionTitle = ""
): DishArtCategory {
  const corpus = `${dishName} ${sectionTitle}`.toLowerCase();
  if (
    /\b(espresso|latte|cappuccino|americano|mocha|coffee|brew|chai|matcha|tea|frappe|macchiato|milkshake|cooler)\b/.test(
      corpus
    )
  ) {
    return "coffee";
  }
  if (
    /\b(croissant|cake|brownie|pastry|tiramisu|waffle|pancake|muffin|cookie|dessert|cheesecake|sweet|gulab|halwa|ice cream)\b/.test(
      corpus
    )
  ) {
    return "bakery";
  }
  if (
    /\b(tikka|kebab|kabab|tandoor|tandoori|biryani|curry|masala|paneer|naan|roti|kulcha|dal|seekh|skewer|bbq|grill|butter chicken|korma|chaap)\b/.test(
      corpus
    )
  ) {
    return "grill";
  }
  if (
    /\b(pizza|flatbread|pasta|lasagna|risotto|sourdough|bruschetta|garlic bread|spaghetti|penne|margherita)\b/.test(
      corpus
    )
  ) {
    return "pizza";
  }
  if (
    /\b(burger|sandwich|slider|wrap|taco|roll|frankie|fries|sub|toast|panini)\b/.test(
      corpus
    )
  ) {
    return "burger";
  }
  if (
    /\b(bowl|salad|smoothie|juice|acai|poke|quinoa|avocado|detox|sprout|fruit)\b/.test(
      corpus
    )
  ) {
    return "bowl";
  }
  if (
    /\b(momos|momo|dimsum|dim sum|ramen|sushi|noodle|noodles|manchurian|dumpling|wok|hakka|chowmein|rice)\b/.test(
      corpus
    )
  ) {
    return "asian";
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

/**
 * Generates a deterministic, lightweight SVG dish thumbnail data URI so every
 * menu item has crisp artwork immediately with zero external network failures.
 */
export function buildAutoDishImageUrl(
  dishName: string,
  dietType: MenuDietType = "veg",
  sectionTitle = ""
): string {
  const category = inferDishArtCategory(dishName, sectionTitle);
  const seed = hashStringDeterministic(`${dishName}:${sectionTitle}:${category}`);
  const accents = ["#F5E0C0", "#F59E0B", "#6EE7B7", "#D6E2FA"];
  const accent = accents[seed % accents.length];
  const dietDot =
    dietType === "non_veg"
      ? "#EF4444"
      : dietType === "egg"
      ? "#F59E0B"
      : "#22C55E";

  let glyph = "";
  switch (category) {
    case "coffee":
      glyph = `<path d="M24 30h24v12a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10V30Z" fill="none" stroke="${accent}" stroke-width="2.5"/><path d="M48 33h4a4 4 0 0 1 0 8h-4" fill="none" stroke="${accent}" stroke-width="2.5"/><path d="M31 20c0 3 2 4 2 6m7-6c0 3 2 4 2 6" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case "bakery":
      glyph = `<path d="M21 44h30l-3 9H24l-3-9Z" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/><path d="M23 44c0-8 6-14 13-14s13 6 13 14" fill="none" stroke="${accent}" stroke-width="2.5"/><circle cx="36" cy="24" r="3.5" fill="${accent}"/>`;
      break;
    case "grill":
      glyph = `<path d="M23 48L49 22" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/><rect x="27" y="34" width="9" height="7" rx="2" transform="rotate(-45 27 34)" fill="${accent}" opacity="0.9"/><rect x="35" y="26" width="9" height="7" rx="2" transform="rotate(-45 35 26)" fill="${accent}" opacity="0.65"/><path d="M24 52h24" stroke="${accent}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>`;
      break;
    case "pizza":
      glyph = `<circle cx="36" cy="37" r="15" fill="none" stroke="${accent}" stroke-width="2.5"/><circle cx="36" cy="37" r="10" fill="none" stroke="${accent}" stroke-width="1.5" opacity="0.6"/><circle cx="32" cy="34" r="2" fill="${accent}"/><circle cx="40" cy="35" r="2" fill="${accent}"/><circle cx="35" cy="41" r="2" fill="${accent}"/>`;
      break;
    case "burger":
      glyph = `<path d="M22 33c0-7 6-11 14-11s14 4 14 11H22Z" fill="none" stroke="${accent}" stroke-width="2.5"/><path d="M21 38h30M22 44h28" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/><path d="M23 44h26v4a4 4 0 0 1-4 4H27a4 4 0 0 1-4-4v-4Z" fill="none" stroke="${accent}" stroke-width="2.5"/>`;
      break;
    case "bowl":
      glyph = `<path d="M20 35h32a16 16 0 0 1-32 0Z" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/><path d="M27 35c1-5 5-8 9-8s8 3 9 8" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="32" cy="31" r="2" fill="${accent}"/><circle cx="40" cy="31" r="2" fill="${accent}"/>`;
      break;
    case "asian":
      glyph = `<path d="M21 37h30a15 15 0 0 1-30 0Z" fill="none" stroke="${accent}" stroke-width="2.5"/><path d="M25 27l22-5M25 32l24-3" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`;
      break;
    default:
      glyph = `<circle cx="36" cy="37" r="15" fill="none" stroke="${accent}" stroke-width="2.5"/><circle cx="36" cy="37" r="8" fill="none" stroke="${accent}" stroke-width="1.8" opacity="0.65"/><path d="M36 29v16M28 37h16" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" opacity="0.5"/>`;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><defs><radialGradient id="g" cx="35%" cy="25%" r="75%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/><stop offset="100%" stop-color="#17181A" stop-opacity="1"/></radialGradient></defs><rect width="72" height="72" rx="16" fill="#17181A"/><rect width="72" height="72" rx="16" fill="url(#g)"/><rect x="1.5" y="1.5" width="69" height="69" rx="14.5" fill="none" stroke="${accent}" stroke-opacity="0.24" stroke-width="1.2"/>${glyph}<circle cx="58" cy="14" r="3.5" fill="${dietDot}"/></svg>`;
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
      const imageUrl =
        sanitizeDishImageUrl(item.imageUrl ?? item.image_url ?? item.image) ??
        buildAutoDishImageUrl(name, dietType, title || "Chef's Selection");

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
    whatsapp_number: "+91 ",
    theme_id: detected.themeId,
    detected_vibe: detected.vibe,
    sections: defaultSections,
    is_active: true,
    scan_count: 0,
  };
}
