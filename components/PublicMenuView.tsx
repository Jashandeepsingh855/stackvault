"use client";

import { useMemo, useState } from "react";
import {
  MessageSquare,
  Search,
  Sparkles,
  UtensilsCrossed,
  ArrowUpRight,
} from "lucide-react";
import {
  MENU_THEMES,
  buildAutoDishImageUrl,
  buildMenuWhatsAppOrderUrl,
  formatDishPrice,
  sanitizeDishImageUrl,
  type MenuDietType,
  type MenuRecord,
} from "@/lib/menus";

interface PublicMenuViewProps {
  menu: MenuRecord;
  slug: string;
  embedded?: boolean;
}

function DietIndicator({ dietType }: { dietType: MenuDietType }) {
  const color =
    dietType === "non_veg"
      ? "#EF4444"
      : dietType === "egg"
      ? "#F59E0B"
      : "#22C55E";
  const label =
    dietType === "non_veg"
      ? "Non-Veg"
      : dietType === "egg"
      ? "Contains Egg"
      : "Pure Veg";

  return (
    <span
      title={label}
      aria-label={label}
      className="inline-flex items-center justify-center w-4 h-4 rounded-[4px] border shrink-0"
      style={{ borderColor: color }}
    >
      <span
        className="w-2 h-2 rounded-full"
        style={{ backgroundColor: color }}
      />
    </span>
  );
}

export function PublicMenuView({
  menu,
  slug,
  embedded = false,
}: PublicMenuViewProps) {
  const theme = MENU_THEMES[menu.theme_id] ?? MENU_THEMES.espresso_roast;
  const [search, setSearch] = useState("");
  const [dietFilter, setDietFilter] = useState<"all" | "veg" | "non_veg">("all");
  const [activeSectionId, setActiveSectionId] = useState<string>("all");

  const initials = (menu.restaurant_name || "QR")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "QR";

  const whatsappUrl = buildMenuWhatsAppOrderUrl(
    menu.whatsapp_number,
    menu.restaurant_name
  );

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.sections
      .filter((sec) => activeSectionId === "all" || sec.id === activeSectionId)
      .map((section) => {
        const items = section.items.filter((item) => {
          if (dietFilter === "veg" && item.dietType !== "veg") return false;
          if (dietFilter === "non_veg" && item.dietType === "veg") return false;
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            section.title.toLowerCase().includes(q)
          );
        });
        return { ...section, items };
      })
      .filter((sec) => sec.items.length > 0);
  }, [menu.sections, search, dietFilter, activeSectionId]);

  const totalDishes = menu.sections.reduce(
    (sum, s) => sum + s.items.length,
    0
  );

  const shell = (
    <div
      className="w-full max-w-2xl mx-auto rounded-[30px] border p-4 sm:p-6 space-y-5 shadow-[0_28px_72px_-24px_rgba(0,0,0,0.65)]"
      style={{
        backgroundColor: theme.shellBg,
        borderColor: theme.cardBorder,
        color: "#F4F5F4",
      }}
    >
      {/* Top Branding Header (Logo/Monogram, Restaurant Name, Tagline, WhatsApp CTA) */}
      <header
        className="rounded-[24px] border p-4 sm:p-5 space-y-4"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.cardBorder,
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="w-14 h-14 rounded-2xl border flex items-center justify-center overflow-hidden shrink-0 font-heading text-lg font-extrabold tracking-tight"
              style={{
                backgroundColor: menu.logo_url ? "#FFFFFF" : theme.accentBg,
                borderColor: theme.cardBorder,
                color: theme.accentText,
              }}
            >
              {menu.logo_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={menu.logo_url}
                  alt={menu.restaurant_name}
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                initials
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: theme.badgeBg,
                    color: theme.badgeText,
                  }}
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{theme.vibeLabel}</span>
                </span>
                <span className="font-mono text-[10px] text-[#9A9D9B]">
                  /menu/{slug}
                </span>
              </div>

              <h1 className="font-heading text-xl sm:text-2xl font-bold text-white tracking-tight truncate">
                {menu.restaurant_name}
              </h1>

              {menu.tagline && (
                <p className="text-xs sm:text-sm text-[#A1A4A2] leading-snug">
                  {menu.tagline}
                </p>
              )}
            </div>
          </div>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tr-btn-press inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-full text-xs font-bold shrink-0"
              style={{
                backgroundColor: theme.accentBg,
                color: theme.accentText,
              }}
            >
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>Order on WhatsApp</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        {/* Search & Dietary Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1 border-t border-white/8">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9A9D9B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${totalDishes} dishes...`}
              aria-label="Search menu dishes"
              className="w-full pl-9 pr-3.5 py-2.5 rounded-full bg-black/30 border border-white/10 text-xs sm:text-sm text-white placeholder:text-[#8E918F] focus:outline-none focus:border-white/30"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-full bg-black/30 border border-white/10 shrink-0">
            {(
              [
                { id: "all", label: "All" },
                { id: "veg", label: "Veg" },
                { id: "non_veg", label: "Non-Veg" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDietFilter(opt.id)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer"
                style={
                  dietFilter === opt.id
                    ? {
                        backgroundColor: theme.accentBg,
                        color: theme.accentText,
                      }
                    : { color: "#A1A4A2" }
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Section Jump Pills */}
        {menu.sections.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveSectionId("all")}
              className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer"
              style={
                activeSectionId === "all"
                  ? {
                      backgroundColor: theme.badgeBg,
                      borderColor: theme.cardBorder,
                      color: theme.badgeText,
                    }
                  : {
                      backgroundColor: "transparent",
                      borderColor: "rgba(255,255,255,0.08)",
                      color: "#A1A4A2",
                    }
              }
            >
              All Sections
            </button>
            {menu.sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectionId(sec.id)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer"
                style={
                  activeSectionId === sec.id
                    ? {
                        backgroundColor: theme.badgeBg,
                        borderColor: theme.cardBorder,
                        color: theme.badgeText,
                      }
                    : {
                        backgroundColor: "transparent",
                        borderColor: "rgba(255,255,255,0.08)",
                        color: "#A1A4A2",
                      }
                }
              >
                {sec.title}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Menu Sections & Dishes */}
      {filteredSections.length === 0 ? (
        <div
          className="rounded-[24px] border p-10 text-center space-y-2"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.cardBorder,
          }}
        >
          <UtensilsCrossed
            className="w-6 h-6 mx-auto text-[#9A9D9B]"
            aria-hidden="true"
          />
          <p className="font-heading text-base font-bold text-white">
            No matching dishes found
          </p>
          <p className="text-xs text-[#A1A4A2]">
            Clear your search or switch dietary filter to browse the full menu.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSections.map((section) => (
            <section
              key={section.id}
              className="rounded-[24px] border p-4 sm:p-5 space-y-3"
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.cardBorder,
              }}
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/8">
                <h2 className="font-heading text-base sm:text-lg font-bold text-white tracking-tight">
                  {section.title}
                </h2>
                <span
                  className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold"
                  style={{
                    backgroundColor: theme.badgeBg,
                    color: theme.badgeText,
                  }}
                >
                  {section.items.length}{" "}
                  {section.items.length === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="divide-y divide-white/6">
                {section.items.map((item) => {
                  const dishOrderUrl =
                    item.isAvailable && menu.whatsapp_number.trim()
                      ? buildMenuWhatsAppOrderUrl(
                          menu.whatsapp_number,
                          menu.restaurant_name,
                          item.name
                        )
                      : null;

                  const fallbackThumb = buildAutoDishImageUrl(
                    item.name,
                    item.dietType,
                    section.title
                  );
                  const dishThumb =
                    sanitizeDishImageUrl(item.imageUrl) ?? fallbackThumb;

                  return (
                    <div
                      key={item.id}
                      className={`py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3 ${
                        item.isAvailable ? "" : "opacity-55"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border shrink-0 bg-[#17181A]"
                          style={{ borderColor: theme.cardBorder }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={dishThumb}
                            alt={item.name}
                            loading="lazy"
                            onError={(e) => {
                              if (e.currentTarget.src !== fallbackThumb) {
                                e.currentTarget.src = fallbackThumb;
                              }
                            }}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <DietIndicator dietType={item.dietType} />
                            <h3 className="text-sm sm:text-[15px] font-semibold text-white">
                              {item.name}
                            </h3>
                            {!item.isAvailable && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-bold uppercase tracking-wider">
                                Sold Out
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="text-xs text-[#A1A4A2] leading-relaxed">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pt-0.5">
                        <span
                          className="font-mono text-sm font-bold"
                          style={{ color: theme.accentMuted }}
                        >
                          {formatDishPrice(item.price)}
                        </span>
                        {dishOrderUrl && (
                          <a
                            href={dishOrderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Order ${item.name} on WhatsApp`}
                            title={`Order ${item.name}`}
                            className="w-8 h-8 rounded-full border border-white/10 bg-white/5 hover:bg-white/15 flex items-center justify-center text-[#F5E0C0] transition-colors"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <footer className="text-center pt-1 pb-0.5">
        <p className="text-[11px] font-medium text-[#8E918F]">
          Live Digital Menu · Powered by{" "}
          <span className="font-semibold text-[#F5E0C0]">QRNova</span>
        </p>
      </footer>
    </div>
  );

  if (embedded) {
    return shell;
  }

  return (
    <main
      className="min-h-dvh py-6 px-3 sm:px-6"
      style={{ backgroundColor: theme.pageBg }}
    >
      {shell}
    </main>
  );
}
