import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAutoDishImageUrl,
  buildTailoredCustomTheme,
  detectMenuVibeAndTheme,
  encodeMenuThemeValue,
  extractMenuJsonObject,
  formatDishPrice,
  generateMenuSlug,
  normalizeMenuDietType,
  normalizeMenuSections,
  parseMenuThemeValue,
  resolveEffectiveMenuTheme,
  sanitizeDishImageUrl,
} from "./menus.ts";

test("detectMenuVibeAndTheme identifies cafe, tandoor, fresh bowls, and bistro menus accurately", () => {
  const cafe = detectMenuVibeAndTheme("Bean & Crumb", [
    {
      id: "s1",
      title: "Espresso Bar & Bakery",
      items: [
        {
          id: "d1",
          name: "Spanish Iced Latte",
          price: "240",
          description: "Double shot espresso with condensed milk and butter croissant",
          dietType: "veg",
          isAvailable: true,
        },
      ],
    },
  ]);
  assert.equal(cafe.vibe, "cafe_bakery");
  assert.equal(cafe.themeId, "espresso_roast");

  const grill = detectMenuVibeAndTheme("Saffron Haveli", [
    {
      id: "s2",
      title: "Tandoor & Kebabs",
      items: [
        {
          id: "d2",
          name: "Paneer Tikka",
          price: "320",
          description: "Charred cottage cheese with garlic naan and dum biryani",
          dietType: "veg",
          isAvailable: true,
        },
      ],
    },
  ]);
  assert.equal(grill.vibe, "grill_tandoor");
  assert.equal(grill.themeId, "tandoor_ember");

  const fresh = detectMenuVibeAndTheme("Greenhouse Kitchen", [
    {
      id: "s3",
      title: "Protein Bowls & Smoothies",
      items: [
        {
          id: "d3",
          name: "Matcha Avocado Smoothie Bowl",
          price: "360",
          description: "Cold-pressed greens, chia, quinoa, and vegan granola",
          dietType: "veg",
          isAvailable: true,
        },
      ],
    },
  ]);
  assert.equal(fresh.vibe, "fresh_bowls");
  assert.equal(fresh.themeId, "botanical_slate");
});

test("normalizeMenuSections and diet/price helpers handle messy AI extraction cleanly", () => {
  const normalized = normalizeMenuSections([
    {
      category: "Starters",
      dishes: [
        {
          title: "Crispy Chilli Chicken",
          amount: 310,
          notes: "Wok-tossed chicken bites",
        },
        {
          name: "Eggless Chocolate Waffle",
          price: "$9.50",
          diet: "unknown",
        },
      ],
    },
  ]);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].title, "Starters");
  assert.equal(normalized[0].items[0].dietType, "non_veg");
  assert.equal(normalized[0].items[1].dietType, "veg");
  assert.equal(formatDishPrice(normalized[0].items[0].price), "₹310");
  assert.equal(formatDishPrice(normalized[0].items[1].price), "$9.50");
  assert.equal(normalizeMenuDietType("", "Masala Omelette"), "egg");
});

test("menu slug generation, tailored themes, and distinct dish art work safely", () => {
  assert.match(generateMenuSlug("menu"), /^kitchen-\d{3}$/);
  assert.match(generateMenuSlug("Noir Roastery"), /^noir-roastery-\d{3}$/);

  const custom = buildTailoredCustomTheme("Malabar Pier", "coastal_ocean");
  const encoded = encodeMenuThemeValue("coastal_ocean", custom);
  const parsed = parseMenuThemeValue(encoded);
  assert.equal(parsed.baseId, "coastal_ocean");
  assert.equal(parsed.custom?.accentBg, custom.accentBg);
  const effective = resolveEffectiveMenuTheme({
    theme_id: parsed.baseId,
    custom_theme: parsed.custom,
  });
  assert.equal(effective.accentBg, custom.accentBg);

  const steakArt = buildAutoDishImageUrl("Ribeye Steak", "non_veg", "Grills");
  const fishArt = buildAutoDishImageUrl("Grilled Salmon", "non_veg", "Coastal");
  const dessertArt = buildAutoDishImageUrl("Tiramisu Cake", "veg", "Desserts");
  assert.notEqual(steakArt, fishArt);
  assert.notEqual(fishArt, dessertArt);
});

test("extractMenuJsonObject strips markdown fences, prose, trailing commas, and rejects invalid text safely", () => {
  const fenced = extractMenuJsonObject(
    'Here is your menu:\n```json\n{"restaurantName":"Cafe Nova","sections":[{"title":"Coffee","items":[{"name":"Latte","price":"220",}],}],}\n```'
  );
  assert.equal(fenced.ok, true);
  if (fenced.ok) {
    assert.equal(fenced.data.restaurantName, "Cafe Nova");
    const sections = normalizeMenuSections(fenced.data.sections);
    assert.equal(sections[0].items[0].imageUrl?.startsWith("data:image/svg+xml"), true);
  }

  const invalid = extractMenuJsonObject("Sorry, I cannot process this right now.");
  assert.equal(invalid.ok, false);
});

test("auto dish images and URL sanitization behave safely", () => {
  const art = buildAutoDishImageUrl("Espresso Latte", "veg", "Coffee Bar");
  assert.ok(art.startsWith("data:image/svg+xml;charset=utf-8,"));
  assert.equal(sanitizeDishImageUrl("javascript:alert(1)"), undefined);
  assert.equal(
    sanitizeDishImageUrl("https://cdn.qrnova.online/dish.jpg"),
    "https://cdn.qrnova.online/dish.jpg"
  );
});
