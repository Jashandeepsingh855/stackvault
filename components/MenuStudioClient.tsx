"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  ImageIcon,
  KeyRound,
  Loader2,
  Palette,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  UtensilsCrossed,
  Wand2,
  X,
} from "lucide-react";
import { sanitizeSlug } from "@/lib/cards";
import {
  downloadPrintReadyQrPng,
  downloadPrintReadyQrSvg,
} from "@/lib/qr";
import { useOrigin } from "@/lib/useOrigin";
import { useEditorialReveal } from "@/lib/useEditorialReveal";
import {
  MENU_THEMES,
  MENU_THEME_LIST,
  buildAutoDishImageUrl,
  buildTailoredCustomTheme,
  createMenuLocalId,
  createStarterMenu,
  detectMenuVibeAndTheme,
  generateMenuSlug,
  resolveEffectiveMenuTheme,
  sanitizeDishImageUrl,
  type MenuCustomTheme,
  type MenuDietType,
  type MenuDishItem,
  type MenuRecord,
  type MenuSection,
  type MenuThemeId,
} from "@/lib/menus";
import {
  deleteMenuRecord,
  loadMenus,
  saveMenuRecord,
} from "@/lib/menu-store";
import { AppShell } from "./AppShell";
import { LogoUploader } from "./LogoUploader";
import { PublicMenuView } from "./PublicMenuView";
import { QrCodePreview } from "./QrCodePreview";
import { useToast } from "./ToastProvider";

interface MenuStudioClientProps {
  userId: string;
  userEmail: string;
}

const SESSION_OPENROUTER_KEY_STORAGE = "qrnova_menu_openrouter_key";
const SESSION_GEMINI_KEY_STORAGE = "qrnova_menu_gemini_key";
const SESSION_PROVIDER_STORAGE = "qrnova_menu_ai_provider";

export function MenuStudioClient({ userId, userEmail }: MenuStudioClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const aiFileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const origin = useOrigin();

  const [menus, setMenus] = useState<MenuRecord[]>([]);
  const [activeMenu, setActiveMenu] = useState<MenuRecord>(() =>
    createStarterMenu("Noir Kitchen & Roastery", { deterministic: true })
  );
  const [loadingList, setLoadingList] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);

  const [viewMode, setViewMode] = useState<"editor" | "split" | "preview">(
    "editor"
  );
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrTargetMenu, setQrTargetMenu] = useState<MenuRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [downloadingSvg, setDownloadingSvg] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSavedId, setCopiedSavedId] = useState<string | null>(null);
  const [savedSearch, setSavedSearch] = useState("");

  // AI Importer State
  const [aiProvider, setAiProvider] = useState<"gemini" | "openrouter">(
    "openrouter"
  );
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [envProviders, setEnvProviders] = useState({
    gemini: false,
    openrouter: false,
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importingAi, setImportingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEditorialReveal(containerRef, `${viewMode}-${activeMenu.id}`);

  useEffect(() => {
    let mounted = true;
    void loadMenus(userId).then((res) => {
      if (!mounted) return;
      setMenus(res.menus);
      if (res.menus.length > 0) {
        setActiveMenu(res.menus[0]);
      }
      if (res.migrationRequired) {
        setMigrationRequired(true);
      }
      setLoadingList(false);
    });

    void fetch("/api/parse-menu")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { providersAvailable?: { gemini?: boolean; openrouter?: boolean } } | null) => {
        if (!mounted || !data?.providersAvailable) return;
        setEnvProviders({
          gemini: Boolean(data.providersAvailable.gemini),
          openrouter: Boolean(data.providersAvailable.openrouter),
        });
      })
      .catch(() => {});

    void Promise.resolve().then(() => {
      if (!mounted || typeof window === "undefined") return;
      try {
        const cachedOpenRouter = window.sessionStorage.getItem(
          SESSION_OPENROUTER_KEY_STORAGE
        );
        const cachedGemini = window.sessionStorage.getItem(
          SESSION_GEMINI_KEY_STORAGE
        );
        const cachedProvider = window.sessionStorage.getItem(
          SESSION_PROVIDER_STORAGE
        );
        if (cachedOpenRouter) setOpenrouterKey(cachedOpenRouter);
        if (cachedGemini) setGeminiKey(cachedGemini);
        if (cachedProvider === "openrouter" || cachedProvider === "gemini") {
          setAiProvider(cachedProvider);
        }
      } catch {
        // Ignore sessionStorage access issues
      }
    });

    return () => {
      mounted = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!qrModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setQrModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [qrModalOpen]);

  const cleanSlug = sanitizeSlug(activeMenu.slug) || "live-menu";
  const publicMenuUrl = `${origin}/menu/${cleanSlug}`;
  const activeTheme = resolveEffectiveMenuTheme(activeMenu);

  const modalMenu = qrTargetMenu ?? activeMenu;
  const modalCleanSlug = sanitizeSlug(modalMenu.slug) || "live-menu";
  const modalPublicUrl = `${origin}/menu/${modalCleanSlug}`;

  const filteredSavedMenus = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    if (!q) return menus;
    return menus.filter(
      (m) =>
        m.restaurant_name.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q) ||
        (m.tagline || "").toLowerCase().includes(q)
    );
  }, [menus, savedSearch]);

  const detectedInfo = useMemo(
    () =>
      detectMenuVibeAndTheme(activeMenu.restaurant_name, activeMenu.sections),
    [activeMenu.restaurant_name, activeMenu.sections]
  );

  const totalDishes = activeMenu.sections.reduce(
    (sum, s) => sum + s.items.length,
    0
  );

  function updateMenuField<K extends keyof MenuRecord>(
    key: K,
    value: MenuRecord[K]
  ) {
    setActiveMenu((prev) => ({ ...prev, [key]: value }));
  }

  function handleNewMenu() {
    const fresh = createStarterMenu("New Kitchen Menu");
    setActiveMenu({
      ...fresh,
      tagline: "",
      logo_url: null,
    });
    setSelectedFile(null);
    setAiError(null);
    if (aiFileInputRef.current) {
      aiFileInputRef.current.value = "";
    }
    if (viewMode === "preview") {
      setViewMode("editor");
    }
    showToast("Started a fresh Menu QR draft.");
  }

  function handleSelectSavedMenu(menu: MenuRecord, scrollToTop = false) {
    setActiveMenu(menu);
    setSelectedFile(null);
    setAiError(null);
    if (viewMode === "preview") {
      setViewMode("editor");
    }
    if (scrollToTop && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleAutoSenseTheme() {
    const sensed = detectMenuVibeAndTheme(
      activeMenu.restaurant_name,
      activeMenu.sections
    );
    const tailored = buildTailoredCustomTheme(
      activeMenu.restaurant_name || sensed.vibeLabel,
      sensed.themeId
    );
    setActiveMenu((prev) => ({
      ...prev,
      detected_vibe: sensed.vibe,
      theme_id: sensed.themeId,
      custom_theme: tailored,
    }));
    showToast(
      `Tailored ${MENU_THEMES[sensed.themeId].label} palette for ${sensed.vibeLabel}.`
    );
  }

  function handleUpdateCustomTheme(patch: Partial<MenuCustomTheme>) {
    setActiveMenu((prev) => ({
      ...prev,
      custom_theme: {
        ...prev.custom_theme,
        ...patch,
      },
    }));
  }

  function handleAddSection() {
    const sectionTitle = `New Section ${activeMenu.sections.length + 1}`;
    const dishName = "House Special Dish";
    const nextSection: MenuSection = {
      id: createMenuLocalId("sec"),
      title: sectionTitle,
      items: [
        {
          id: createMenuLocalId("dish"),
          name: dishName,
          price: "280",
          description: "Freshly prepared daily with signature spices.",
          dietType: "veg",
          isAvailable: true,
          imageUrl: buildAutoDishImageUrl(dishName, "veg", sectionTitle),
        },
      ],
    };
    setActiveMenu((prev) => ({
      ...prev,
      sections: [...prev.sections, nextSection],
    }));
  }

  function handleRenameSection(sectionId: string, title: string) {
    setActiveMenu((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, title } : s
      ),
    }));
  }

  function handleMoveSection(sectionId: string, direction: -1 | 1) {
    setActiveMenu((prev) => {
      const idx = prev.sections.findIndex((s) => s.id === sectionId);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= prev.sections.length) return prev;
      const copy = [...prev.sections];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return { ...prev, sections: copy };
    });
  }

  function handleDeleteSection(sectionId: string) {
    setActiveMenu((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== sectionId),
    }));
  }

  function handleAddDish(sectionId: string) {
    const targetSection = activeMenu.sections.find((s) => s.id === sectionId);
    const newDish: MenuDishItem = {
      id: createMenuLocalId("dish"),
      name: "",
      price: "",
      description: "",
      dietType: "veg",
      isAvailable: true,
      imageUrl: buildAutoDishImageUrl(
        "Chef Special",
        "veg",
        targetSection?.title ?? ""
      ),
    };
    setActiveMenu((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, items: [...s.items, newDish] } : s
      ),
    }));
  }

  function handleUpdateDish(
    sectionId: string,
    dishId: string,
    patch: Partial<MenuDishItem>
  ) {
    setActiveMenu((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((d) =>
                d.id === dishId ? { ...d, ...patch } : d
              ),
            }
          : s
      ),
    }));
  }

  function handleDeleteDish(sectionId: string, dishId: string) {
    setActiveMenu((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? { ...s, items: s.items.filter((d) => d.id !== dishId) }
          : s
      ),
    }));
  }

  async function handleAiImport() {
    if (!selectedFile) {
      showToast("Select a menu image (PNG/JPG/WebP) or PDF first.", "error");
      return;
    }

    const activeProviderKey = (
      aiProvider === "openrouter" ? openrouterKey : geminiKey
    ).trim();

    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(
          SESSION_OPENROUTER_KEY_STORAGE,
          openrouterKey.trim()
        );
        window.sessionStorage.setItem(
          SESSION_GEMINI_KEY_STORAGE,
          geminiKey.trim()
        );
        window.sessionStorage.setItem(SESSION_PROVIDER_STORAGE, aiProvider);
      } catch {
        // Ignore
      }
    }

    setImportingAi(true);
    setAiError(null);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("provider", aiProvider);
      if (activeProviderKey) {
        formData.append("apiKey", activeProviderKey);
      }

      const res = await fetch("/api/parse-menu", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        details?: string;
        modelUsed?: string;
        modelTried?: string;
        provider?: string;
        restaurantName?: string;
        tagline?: string;
        sections?: MenuSection[];
        detectedVibe?: MenuRecord["detected_vibe"];
        detectedVibeLabel?: string;
        themeId?: MenuThemeId;
        customTheme?: MenuCustomTheme;
      } | null;

      if (!res.ok || !data?.ok || !data.sections) {
        const errMessage =
          data?.error || `Menu extraction failed (HTTP ${res.status}).`;
        throw new Error(errMessage);
      }

      const extractedCount = data.sections.reduce(
        (sum, s) => sum + s.items.length,
        0
      );

      setActiveMenu((prev) => {
        const nextName =
          data.restaurantName?.trim() || prev.restaurant_name;
        const nextThemeId = data.themeId ?? prev.theme_id;
        const nextCustomTheme =
          data.customTheme ?? buildTailoredCustomTheme(nextName, nextThemeId);
        const shouldReplaceSlug =
          !prev.slug ||
          prev.slug === "noir-kitchen-roastery" ||
          prev.slug.startsWith("new-kitchen-menu-");
        return {
          ...prev,
          restaurant_name: nextName,
          tagline: data.tagline?.trim() || prev.tagline,
          sections: data.sections!,
          detected_vibe: data.detectedVibe ?? prev.detected_vibe,
          theme_id: nextThemeId,
          custom_theme: nextCustomTheme,
          slug: shouldReplaceSlug ? generateMenuSlug(nextName) : prev.slug,
        };
      });

      showToast(
        `Extracted ${extractedCount} dishes · Sensed ${
          data.detectedVibeLabel || "Custom Vibe"
        }!`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Menu extraction failed.";
      setAiError(message);
      showToast(message, "error");
    } finally {
      setImportingAi(false);
    }
  }

  async function handleSaveMenu() {
    const cleanName = activeMenu.restaurant_name.trim();
    if (!cleanName) {
      showToast("Restaurant name is required.", "error");
      return;
    }

    const sanitizedSections = activeMenu.sections
      .map((s) => ({
        ...s,
        title: s.title.trim() || "Menu Section",
        items: s.items
          .filter((d) => d.name.trim().length > 0)
          .map((d) => ({
            ...d,
            name: d.name.trim(),
            price: d.price.trim(),
            description: d.description.trim(),
          })),
      }))
      .filter((s) => s.items.length > 0 || activeMenu.sections.length === 1);

    const payload: MenuRecord = {
      ...activeMenu,
      slug: cleanSlug,
      restaurant_name: cleanName,
      sections: sanitizedSections,
    };

    setSaving(true);
    try {
      const result = await saveMenuRecord(userId, payload);
      setActiveMenu(result.menu);
      setMenus((prev) => {
        const rest = prev.filter(
          (m) => m.id !== result.menu.id && m.id !== payload.id
        );
        return [result.menu, ...rest];
      });
      if (result.migrationRequired) {
        setMigrationRequired(true);
        showToast(
          "Saved locally. Run supabase-menus-migration.sql in Supabase so /menu/[slug] goes live publicly.",
          "info"
        );
      } else {
        showToast(`Saved "${result.menu.restaurant_name}" (/menu/${result.menu.slug}).`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save Menu QR.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMenu(menu: MenuRecord) {
    if (
      !window.confirm(
        `Delete menu "${menu.restaurant_name}" (/menu/${menu.slug})?`
      )
    ) {
      return;
    }
    setDeletingId(menu.id);
    try {
      await deleteMenuRecord(userId, menu.id);
      const remaining = menus.filter((m) => m.id !== menu.id);
      setMenus(remaining);
      if (activeMenu.id === menu.id) {
        setActiveMenu(remaining[0] ?? createStarterMenu("Noir Kitchen & Roastery"));
      }
      showToast(`Deleted "${menu.restaurant_name}".`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete menu.",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCopyMenuLink(targetSlug?: string, savedId?: string) {
    const slugToCopy = targetSlug
      ? sanitizeSlug(targetSlug) || "live-menu"
      : modalCleanSlug;
    const urlToCopy = `${origin}/menu/${slugToCopy}`;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      if (savedId) {
        setCopiedSavedId(savedId);
        setTimeout(() => setCopiedSavedId(null), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
      showToast(`Copied live Menu QR URL: /menu/${slugToCopy}`);
    } catch {
      showToast("Could not copy URL.", "error");
    }
  }

  async function handleDownloadMenuQr() {
    setDownloadingQr(true);
    try {
      const outcome = await downloadPrintReadyQrPng({
        url: modalPublicUrl,
        qrColor: "#151617",
        logoUrl: modalMenu.logo_url,
        labelText: modalMenu.restaurant_name || "Scan Digital Menu",
        subtitleText: "SCAN QR TO VIEW LIVE MENU",
        slug: `menu-${modalCleanSlug}`,
      });
      if (outcome === "downloaded") {
        showToast("Downloaded 1000×1200px Menu QR PNG.");
      } else if (outcome === "shared") {
        showToast("Menu QR PNG saved / shared.");
      } else if (outcome === "sheet_opened") {
        showToast("Tap Save / Share Image to save your Menu QR.", "info");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export PNG.",
        "error"
      );
    } finally {
      setDownloadingQr(false);
    }
  }

  async function handleDownloadMenuQrSvg() {
    setDownloadingSvg(true);
    try {
      const outcome = await downloadPrintReadyQrSvg({
        url: modalPublicUrl,
        qrColor: "#151617",
        logoUrl: modalMenu.logo_url,
        labelText: modalMenu.restaurant_name || "Scan Digital Menu",
        slug: `menu-${modalCleanSlug}`,
      });
      if (outcome === "downloaded") {
        showToast("Downloaded vector Menu QR SVG.");
      } else if (outcome === "shared") {
        showToast("Menu QR SVG saved / shared.");
      } else if (outcome === "sheet_opened") {
        showToast("Tap Download File or Save / Share to save your SVG.", "info");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export SVG.",
        "error"
      );
    } finally {
      setDownloadingSvg(false);
    }
  }

  return (
    <AppShell userEmail={userEmail}>
      <div ref={containerRef} className="space-y-6 pb-8">
        {/* Top Studio Toolbar */}
        <div
          data-reveal-hero
          className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-4 border-b border-[#E6E8E7]"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
                <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Menu QR Studio</span>
              </span>
              <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-[#D6E2FA]/75 text-[#151617] font-semibold">
                {activeMenu.sections.length} sections · {totalDishes} dishes
              </span>
            </div>
            <h1 className="font-heading text-3xl sm:text-[34px] font-bold text-[#151617] tracking-[-0.03em] leading-[1.12]">
              AI Digital Menu &amp; Dynamic QR Studio
            </h1>
            <p className="text-xs sm:text-sm text-[#6A6D6B]">
              Upload any menu photo or PDF to extract dishes, sense the culinary
              vibe, and publish live updates to{" "}
              <code className="font-mono text-[#151617] bg-[#EAECEB] px-1.5 py-0.5 rounded-md font-semibold">
                /menu/{cleanSlug}
              </code>{" "}
              without reprinting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher: Editor | Split | Live Preview */}
            <div className="inline-flex items-center p-1 rounded-full bg-[#EAECEB] border border-[#E6E8E7]">
              {(
                [
                  { id: "editor", label: "Edit" },
                  { id: "split", label: "Split View" },
                  { id: "preview", label: "Live Preview" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    viewMode === tab.id
                      ? "bg-[#212224] text-white shadow-xs"
                      : "text-[#6A6D6B] hover:text-[#151617]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setQrTargetMenu(null);
                setQrModalOpen(true);
              }}
              className="tr-btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold cursor-pointer shadow-xs"
            >
              <QrCode className="w-3.5 h-3.5 text-[#151617]" aria-hidden="true" />
              <span>Menu QR</span>
            </button>

            <a
              href={`/menu/${cleanSlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="tr-btn-press inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold shadow-xs"
            >
              <span>Open Live</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveMenu()}
              className="tr-btn-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5E0C0]" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
              )}
              <span>{saving ? "Saving..." : "Save Menu"}</span>
            </button>
          </div>
        </div>

        {/* Supabase Migration Hint (only when public.menus table does not exist yet) */}
        {migrationRequired && (
          <div
            role="status"
            className="rounded-2xl border border-[#D9C096] bg-[#F5E0C0]/45 px-4 py-3 text-xs text-[#151617] flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              Run <code className="font-mono font-bold">supabase-menus-migration.sql</code> in your Supabase SQL Editor so menus sync to the cloud for public <code className="font-mono font-semibold">/menu/{cleanSlug}</code> customer scans.
            </span>
          </div>
        )}

        {/* Saved Menus Switcher Rail */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNewMenu}
            className="tr-btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#EAECEB] border border-dashed border-[#C7CAC8] text-xs font-semibold text-[#151617] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Menu</span>
          </button>

          {loadingList ? (
            <span className="text-xs text-[#6A6D6B] px-2">
              Loading saved menus...
            </span>
          ) : (
            menus.map((m) => {
              const isSelected = m.id === activeMenu.id;
              return (
                <div
                  key={m.id}
                  className={`inline-flex items-center gap-1.5 pl-3.5 pr-2 py-1.5 rounded-full border text-xs transition-colors ${
                    isSelected
                      ? "bg-[#212224] border-[#212224] text-white shadow-xs"
                      : "bg-white border-[#E6E8E7] text-[#151617] hover:bg-[#EAECEB]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectSavedMenu(m)}
                    className="font-semibold cursor-pointer truncate max-w-[160px]"
                  >
                    {m.restaurant_name}
                  </button>
                  <span
                    className={`font-mono text-[10px] ${
                      isSelected ? "text-[#F5E0C0]" : "text-[#6A6D6B]"
                    }`}
                  >
                    /{m.slug}
                  </span>
                  <button
                    type="button"
                    disabled={deletingId === m.id}
                    onClick={() => void handleDeleteMenu(m)}
                    aria-label={`Delete ${m.restaurant_name}`}
                    className={`p-1 rounded-full cursor-pointer ${
                      isSelected
                        ? "text-white/70 hover:text-rose-300"
                        : "text-[#6A6D6B] hover:text-[#DC2626]"
                    }`}
                  >
                    {deletingId === m.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <X className="w-3 h-3" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Main Studio Stage */}
        {viewMode === "preview" ? (
          <div className="py-2">
            <PublicMenuView menu={activeMenu} slug={cleanSlug} embedded />
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-6 items-start ${
              viewMode === "split" ? "xl:grid-cols-12" : ""
            }`}
          >
            {/* Left / Full Editor Column */}
            <div
              className={`space-y-5 ${
                viewMode === "split" ? "xl:col-span-7" : ""
              }`}
            >
              {/* 1. AI Menu & Dish-Sensing Importer */}
              <section className="rounded-[28px] bg-white border border-[#E6E8E7] p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E6E8E7]">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#212224] text-[#F5E0C0] flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-heading text-base font-bold text-[#151617]">
                        AI Menu Importer (Images &amp; PDFs)
                      </h2>
                      <p className="text-xs text-[#6A6D6B]">
                        Free-tier Gemini or OpenRouter key extracts dishes,
                        veg/non-veg status, prices &amp; restaurant vibe
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex p-1 rounded-full bg-[#EAECEB] border border-[#E6E8E7]">
                    {(
                      [
                        { id: "gemini", label: "Gemini Free" },
                        { id: "openrouter", label: "OpenRouter Free" },
                      ] as const
                    ).map((prov) => (
                      <button
                        key={prov.id}
                        type="button"
                        onClick={() => {
                          setAiProvider(prov.id);
                          setAiError(null);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          aiProvider === prov.id
                            ? "bg-[#212224] text-white shadow-xs"
                            : "text-[#6A6D6B] hover:text-[#151617]"
                        }`}
                      >
                        {prov.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end">
                  {/* Free API Key Input */}
                  <div className="lg:col-span-5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="menu-ai-key"
                        className="text-xs font-semibold text-[#151617]"
                      >
                        {aiProvider === "gemini"
                          ? "Gemini API Key"
                          : "OpenRouter API Key"}
                      </label>
                      {(aiProvider === "gemini"
                        ? envProviders.gemini
                        : envProviders.openrouter) && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Server Key Active
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <KeyRound
                        className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                        aria-hidden="true"
                      />
                      <input
                        id="menu-ai-key"
                        type={showApiKey ? "text" : "password"}
                        value={
                          aiProvider === "openrouter"
                            ? openrouterKey
                            : geminiKey
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (aiProvider === "openrouter") {
                            setOpenrouterKey(val);
                          } else {
                            setGeminiKey(val);
                          }
                        }}
                        placeholder={
                          (
                            aiProvider === "gemini"
                              ? envProviders.gemini
                              : envProviders.openrouter
                          )
                            ? "Using server key (or paste override)"
                            : aiProvider === "gemini"
                            ? "Paste Gemini API key (session only)"
                            : "Paste OpenRouter API key (session only)"
                        }
                        className="w-full pl-9 pr-10 py-2.5 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-xs font-mono text-[#151617] placeholder:text-[#6A6D6B] focus:border-[#151617] focus:bg-white focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((p) => !p)}
                        aria-label={showApiKey ? "Hide API key" : "Show API key"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6A6D6B] hover:text-[#151617] cursor-pointer"
                      >
                        {showApiKey ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Upload File Control */}
                  <div className="lg:col-span-4 space-y-1.5">
                    <span className="block text-xs font-semibold text-[#151617]">
                      Menu Photo or PDF
                    </span>
                    <input
                      ref={aiFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        setSelectedFile(f);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => aiFileInputRef.current?.click()}
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F5F4] hover:bg-[#EAECEB] border border-dashed border-[#C7CAC8] text-xs text-left flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      {selectedFile ? (
                        <>
                          <FileText
                            className="w-4 h-4 text-[#151617] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate text-[#151617] font-semibold">
                            {selectedFile.name}
                          </span>
                        </>
                      ) : (
                        <>
                          <UploadCloud
                            className="w-4 h-4 text-[#6A6D6B] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate text-[#6A6D6B]">
                            Choose PNG, JPG, WebP, or PDF
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Extract Trigger */}
                  <div className="lg:col-span-3">
                    <button
                      type="button"
                      disabled={importingAi}
                      onClick={() => void handleAiImport()}
                      className="tr-btn-press w-full py-2.5 px-4 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] disabled:opacity-60 text-[#151617] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {importingAi ? (
                        <>
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Extracting...</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Extract &amp; Style</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {aiError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 font-medium"
                  >
                    {aiError}
                  </div>
                )}
              </section>

              {/* 2. Top Branding & Dish-Sensing Theme Settings */}
              <section className="rounded-[28px] bg-white border border-[#E6E8E7] p-5 sm:p-6 space-y-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E6E8E7]">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#212224] text-[#F5E0C0] flex items-center justify-center shrink-0">
                      <Palette className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-heading text-base font-bold text-[#151617]">
                        Restaurant Branding &amp; Theme
                      </h2>
                      <p className="text-xs text-[#6A6D6B]">
                        Logo header, custom /menu/slug URL, and cuisine-tailored menu palette
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleAutoSenseTheme}
                    className="tr-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5E0C0]/75 hover:bg-[#F5E0C0] text-xs font-bold text-[#151617] cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Auto-Sense: {detectedInfo.vibeLabel}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="menu-restaurant-name"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Restaurant / Café Name *
                    </label>
                    <input
                      id="menu-restaurant-name"
                      type="text"
                      value={activeMenu.restaurant_name}
                      onChange={(e) =>
                        updateMenuField("restaurant_name", e.target.value)
                      }
                      placeholder="e.g. Noir Roastery"
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-sm text-[#151617] placeholder:text-[#6A6D6B] focus:border-[#151617] focus:bg-white focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="menu-tagline"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Tagline / Cuisine Subtitle
                    </label>
                    <input
                      id="menu-tagline"
                      type="text"
                      value={activeMenu.tagline}
                      onChange={(e) =>
                        updateMenuField("tagline", e.target.value)
                      }
                      placeholder="e.g. Wood-fired kitchen & craft brews"
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-sm text-[#151617] placeholder:text-[#6A6D6B] focus:border-[#151617] focus:bg-white focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="menu-slug"
                        className="block text-xs font-semibold text-[#151617]"
                      >
                        Live Menu URL Slug
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateMenuField(
                            "slug",
                            generateMenuSlug(activeMenu.restaurant_name)
                          )
                        }
                        className="text-[11px] font-bold text-[#0F766E] hover:underline cursor-pointer"
                      >
                        Regenerate
                      </button>
                    </div>
                    <div className="flex rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] overflow-hidden focus-within:border-[#151617] focus-within:bg-white transition-colors">
                      <span className="inline-flex items-center px-3 py-2.5 bg-[#EAECEB] font-mono text-xs text-[#6A6D6B] border-r border-[#E6E8E7] shrink-0">
                        /menu/
                      </span>
                      <input
                        id="menu-slug"
                        type="text"
                        value={activeMenu.slug}
                        onChange={(e) =>
                          updateMenuField("slug", sanitizeSlug(e.target.value))
                        }
                        className="w-full px-3 py-2.5 bg-transparent font-mono text-xs sm:text-sm text-[#151617] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Logo Uploader */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[#151617]">
                    Brand Logo (Falls back to clean monogram if omitted)
                  </span>
                  <LogoUploader
                    value={activeMenu.logo_url}
                    onChange={(url) => updateMenuField("logo_url", url)}
                    userId={userId}
                  />
                </div>

                {/* Dish-Matched Theme Presets & Tailored Colors */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="block text-xs font-semibold text-[#151617]">
                      Customer Menu Theme Presets
                    </span>
                    {activeMenu.custom_theme && (
                      <button
                        type="button"
                        onClick={() => updateMenuField("custom_theme", undefined)}
                        className="text-[11px] font-bold text-[#0F766E] hover:underline cursor-pointer"
                      >
                        Reset Custom Colors
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {MENU_THEME_LIST.map((t) => {
                      const selected = activeMenu.theme_id === t.id;
                      const isAutoMatched = detectedInfo.themeId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setActiveMenu((prev) => ({
                              ...prev,
                              theme_id: t.id,
                              custom_theme: undefined,
                            }));
                          }}
                          className={`tr-card-lift p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                            selected
                              ? "border-[#212224] bg-[#212224] text-white shadow-xs"
                              : "border-[#E6E8E7] bg-[#F4F5F4] hover:bg-white text-[#151617]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`w-4 h-4 rounded-full border shrink-0 ${
                                selected ? "border-white/30" : "border-black/15"
                              }`}
                              style={{ backgroundColor: t.swatchHex }}
                            />
                            {isAutoMatched && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F5E0C0] text-[#151617]">
                                Sensed
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-xs font-bold ${
                              selected ? "text-white" : "text-[#151617]"
                            }`}
                          >
                            {t.label}
                          </p>
                          <p
                            className={`text-[11px] leading-snug ${
                              selected ? "text-white/70" : "text-[#6A6D6B]"
                            }`}
                          >
                            {t.vibeLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Manual Custom Palette Overrides */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-xs cursor-pointer">
                      <span className="font-semibold text-[#151617]">Accent</span>
                      <span className="inline-flex items-center gap-2 font-mono text-[11px] text-[#6A6D6B]">
                        <span>{activeTheme.accentBg}</span>
                        <input
                          type="color"
                          aria-label="Custom menu accent color"
                          value={activeTheme.accentBg}
                          onChange={(e) =>
                            handleUpdateCustomTheme({ accentBg: e.target.value })
                          }
                          className="w-6 h-6 rounded-md border-0 bg-transparent cursor-pointer"
                        />
                      </span>
                    </label>

                    <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-xs cursor-pointer">
                      <span className="font-semibold text-[#151617]">Backdrop</span>
                      <span className="inline-flex items-center gap-2 font-mono text-[11px] text-[#6A6D6B]">
                        <span>{activeTheme.pageBg}</span>
                        <input
                          type="color"
                          aria-label="Custom menu background color"
                          value={activeTheme.pageBg}
                          onChange={(e) =>
                            handleUpdateCustomTheme({ pageBg: e.target.value })
                          }
                          className="w-6 h-6 rounded-md border-0 bg-transparent cursor-pointer"
                        />
                      </span>
                    </label>

                    <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-xs cursor-pointer">
                      <span className="font-semibold text-[#151617]">Cards</span>
                      <span className="inline-flex items-center gap-2 font-mono text-[11px] text-[#6A6D6B]">
                        <span>{activeTheme.cardBg}</span>
                        <input
                          type="color"
                          aria-label="Custom menu card color"
                          value={activeTheme.cardBg}
                          onChange={(e) =>
                            handleUpdateCustomTheme({ cardBg: e.target.value })
                          }
                          className="w-6 h-6 rounded-md border-0 bg-transparent cursor-pointer"
                        />
                      </span>
                    </label>
                  </div>
                </div>
              </section>

              {/* 3. Full Desktop Section & Dish Editor */}
              <section className="rounded-[28px] bg-white border border-[#E6E8E7] p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#E6E8E7]">
                  <div>
                    <h2 className="font-heading text-base font-bold text-[#151617]">
                      Menu Sections &amp; Dishes
                    </h2>
                    <p className="text-xs text-[#6A6D6B]">
                      Edit dish names, prices, descriptions, Veg/Non-Veg status,
                      and Available / Sold Out toggles
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSection}
                    className="tr-btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
                    <span>+ Add Section</span>
                  </button>
                </div>

                {activeMenu.sections.length === 0 ? (
                  <div className="py-10 text-center space-y-3 border border-dashed border-[#C7CAC8] bg-[#F4F5F4] rounded-2xl">
                    <p className="text-sm text-[#6A6D6B]">
                      No sections yet. Import a menu photo/PDF above or add a
                      section manually.
                    </p>
                    <button
                      type="button"
                      onClick={handleAddSection}
                      className="px-4 py-2 rounded-full bg-[#212224] text-white text-xs font-bold cursor-pointer"
                    >
                      + Add First Section
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeMenu.sections.map((section, sectionIdx) => (
                      <div
                        key={section.id}
                        className="rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] p-4 space-y-3"
                      >
                        {/* Section Header Controls */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E6E8E7]">
                          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                            <input
                              type="text"
                              value={section.title}
                              onChange={(e) =>
                                handleRenameSection(section.id, e.target.value)
                              }
                              aria-label={`Section ${sectionIdx + 1} title`}
                              placeholder="Section Title (e.g. Starters)"
                              className="w-full max-w-sm px-3 py-1.5 rounded-xl bg-white border border-[#E6E8E7] text-sm font-heading font-bold text-[#151617] focus:border-[#151617] focus:outline-none"
                            />
                            <span className="font-mono text-[11px] text-[#6A6D6B] shrink-0">
                              {section.items.length} items
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={sectionIdx === 0}
                              onClick={() => handleMoveSection(section.id, -1)}
                              aria-label="Move section up"
                              className="p-2 rounded-full bg-white hover:bg-[#EAECEB] border border-[#E6E8E7] disabled:opacity-35 text-[#151617] cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                sectionIdx === activeMenu.sections.length - 1
                              }
                              onClick={() => handleMoveSection(section.id, 1)}
                              aria-label="Move section down"
                              className="p-2 rounded-full bg-white hover:bg-[#EAECEB] border border-[#E6E8E7] disabled:opacity-35 text-[#151617] cursor-pointer"
                            >
                              <ArrowDown
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddDish(section.id)}
                              className="tr-btn-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Add Dish</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSection(section.id)}
                              aria-label={`Delete section ${section.title}`}
                              className="p-2 rounded-full text-[#6A6D6B] hover:text-[#DC2626] hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Dish Rows */}
                        <div className="space-y-2.5">
                          {section.items.map((dish) => {
                            const autoArtUrl = buildAutoDishImageUrl(
                              dish.name || "Chef Special",
                              dish.dietType,
                              section.title
                            );
                            const effectiveThumb =
                              sanitizeDishImageUrl(dish.imageUrl) ?? autoArtUrl;
                            const customPhotoValue =
                              dish.imageUrl &&
                              !dish.imageUrl.startsWith("data:image/svg+xml")
                                ? dish.imageUrl
                                : "";

                            return (
                              <div
                                key={dish.id}
                                className="rounded-xl bg-white border border-[#E6E8E7] p-3 space-y-2.5"
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                  <div className="sm:col-span-9 flex items-center gap-2.5 min-w-0">
                                    <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#E6E8E7] bg-[#17181A] shrink-0">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={effectiveThumb}
                                        alt={dish.name || "Dish thumbnail"}
                                        onError={(e) => {
                                          if (e.currentTarget.src !== autoArtUrl) {
                                            e.currentTarget.src = autoArtUrl;
                                          }
                                        }}
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                    <input
                                      type="text"
                                      value={dish.name}
                                      onChange={(e) =>
                                        handleUpdateDish(section.id, dish.id, {
                                          name: e.target.value,
                                        })
                                      }
                                      placeholder="Dish name"
                                      aria-label="Dish name"
                                      className="w-full px-3 py-2 rounded-xl bg-[#F4F5F4] border border-[#E6E8E7] text-xs sm:text-sm font-semibold text-[#151617] placeholder:text-[#6A6D6B] focus:border-[#151617] focus:bg-white focus:outline-none"
                                    />
                                  </div>

                                  <div className="sm:col-span-3">
                                    <input
                                      type="text"
                                      value={dish.price}
                                      onChange={(e) =>
                                        handleUpdateDish(section.id, dish.id, {
                                          price: e.target.value,
                                        })
                                      }
                                      placeholder="₹ Price"
                                      aria-label="Dish price"
                                      className="w-full px-3 py-2 rounded-xl bg-[#F4F5F4] border border-[#E6E8E7] font-mono text-xs sm:text-sm font-bold text-[#151617] placeholder:text-[#6A6D6B] focus:border-[#151617] focus:bg-white focus:outline-none"
                                    />
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  {/* Veg / Non-Veg / Egg Selector */}
                                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EAECEB] border border-[#E6E8E7]">
                                    {(
                                      [
                                        { id: "veg", label: "Veg", dot: "#22C55E" },
                                        {
                                          id: "non_veg",
                                          label: "Non-Veg",
                                          dot: "#EF4444",
                                        },
                                        { id: "egg", label: "Egg", dot: "#F59E0B" },
                                      ] as {
                                        id: MenuDietType;
                                        label: string;
                                        dot: string;
                                      }[]
                                    ).map((opt) => (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() =>
                                          handleUpdateDish(section.id, dish.id, {
                                            dietType: opt.id,
                                          })
                                        }
                                        className={`inline-flex items-center justify-center gap-1.5 py-1 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                                          dish.dietType === opt.id
                                            ? "bg-[#212224] text-white shadow-xs"
                                            : "text-[#6A6D6B] hover:text-[#151617]"
                                        }`}
                                      >
                                        <span
                                          className="w-2 h-2 rounded-full shrink-0"
                                          style={{ backgroundColor: opt.dot }}
                                        />
                                        <span>{opt.label}</span>
                                      </button>
                                    ))}
                                  </div>

                                  {/* Available / Sold Out Toggle + Delete */}
                                  <div className="flex items-center gap-2 ml-auto">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateDish(section.id, dish.id, {
                                          isAvailable: !dish.isAvailable,
                                        })
                                      }
                                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold border whitespace-nowrap transition-colors cursor-pointer ${
                                        dish.isAvailable
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                          : "bg-rose-50 text-rose-700 border-rose-200"
                                      }`}
                                    >
                                      {dish.isAvailable ? "Available" : "Sold Out"}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteDish(section.id, dish.id)
                                      }
                                      aria-label={`Delete ${dish.name || "dish"}`}
                                      className="p-2 rounded-full text-[#6A6D6B] hover:text-[#DC2626] hover:bg-rose-50 cursor-pointer"
                                    >
                                      <Trash2
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                                  <div className="md:col-span-7">
                                    <input
                                      type="text"
                                      value={dish.description}
                                      onChange={(e) =>
                                        handleUpdateDish(section.id, dish.id, {
                                          description: e.target.value,
                                        })
                                      }
                                      placeholder="Concise dish description / ingredients..."
                                      aria-label="Dish description"
                                      className="w-full px-3 py-1.5 rounded-xl bg-[#F4F5F4] border border-[#E6E8E7] text-xs text-[#6A6D6B] placeholder:text-[#6A6D6B]/70 focus:border-[#151617] focus:text-[#151617] focus:bg-white focus:outline-none"
                                    />
                                  </div>
                                  <div className="md:col-span-5 flex items-center gap-1.5">
                                    <div className="relative flex-1 min-w-0">
                                      <ImageIcon
                                        className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                                        aria-hidden="true"
                                      />
                                      <input
                                        type="url"
                                        value={customPhotoValue}
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          handleUpdateDish(section.id, dish.id, {
                                            imageUrl: raw.trim() ? raw : autoArtUrl,
                                          });
                                        }}
                                        placeholder="Auto dish art (or paste image URL)"
                                        aria-label="Dish image URL"
                                        className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-[#F4F5F4] border border-[#E6E8E7] text-xs text-[#6A6D6B] placeholder:text-[#6A6D6B]/70 focus:border-[#151617] focus:text-[#151617] focus:bg-white focus:outline-none"
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateDish(section.id, dish.id, {
                                          imageUrl: autoArtUrl,
                                        })
                                      }
                                      title="Reset to auto dish artwork"
                                      aria-label={`Reset image for ${dish.name || "dish"}`}
                                      className="px-2.5 py-1.5 rounded-xl bg-[#EAECEB] hover:bg-[#DFE2E0] text-[#151617] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                    >
                                      <RefreshCw
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                      <span>Auto</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={handleAddSection}
                        className="tr-btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-xs font-bold text-[#151617] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>+ Add Another Section</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Split View Right Column: Live Diner Preview */}
            {viewMode === "split" && (
              <div className="xl:col-span-5 xl:sticky xl:top-6 space-y-3">
                <div className="flex items-center justify-between px-2">
                  <span className="text-xs font-bold text-[#151617]">
                    Live Diner Preview ({activeTheme.label})
                  </span>
                  <span className="font-mono text-[11px] text-[#6A6D6B] bg-white border border-[#E6E8E7] px-2.5 py-0.5 rounded-full">
                    /menu/{cleanSlug}
                  </span>
                </div>
                <PublicMenuView menu={activeMenu} slug={cleanSlug} embedded />
              </div>
            )}
          </div>
        )}

        {/* Saved Client Menus Table (Matching Saved Standees Style) */}
        <section
          aria-labelledby="saved-menus-heading"
          className="rounded-[28px] bg-white border border-[#E6E8E7] overflow-hidden shadow-xs"
        >
          <div className="px-5 sm:px-6 py-4 border-b border-[#E6E8E7] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="saved-menus-heading"
                className="font-heading text-lg font-bold text-[#151617]"
              >
                Saved Client Menus
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F5E0C0] text-[#151617] font-mono text-xs font-bold">
                {menus.length}
              </span>
            </div>

            <div className="relative w-full lg:max-w-xs">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={savedSearch}
                onChange={(e) => setSavedSearch(e.target.value)}
                placeholder="Search restaurant or /menu/slug..."
                className="w-full pl-9 pr-3.5 py-2 bg-[#F4F5F4] rounded-full text-xs sm:text-sm text-[#151617] placeholder:text-[#6A6D6B] border border-[#E6E8E7] focus:border-[#151617] focus:bg-white focus:outline-none transition-colors"
              />
            </div>
          </div>

          {loadingList ? (
            <div className="py-12 text-center text-xs text-[#6A6D6B]">
              Loading saved client menus...
            </div>
          ) : filteredSavedMenus.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2.5">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-[#F5E0C0] flex items-center justify-center text-[#151617]">
                <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="font-heading text-base font-bold text-[#151617]">
                {menus.length === 0
                  ? "No saved digital menus yet"
                  : "No matching client menus found"}
              </p>
              <p className="text-xs text-[#6A6D6B] max-w-sm mx-auto">
                {menus.length === 0
                  ? "Import or customize a menu above and click Save Menu to add it to your client roster."
                  : "Try clearing your search filter."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile / Tablet Card View */}
              <div className="lg:hidden divide-y divide-[#E6E8E7]">
                {filteredSavedMenus.map((m) => {
                  const mDishCount = m.sections.reduce(
                    (sum, s) => sum + s.items.length,
                    0
                  );
                  const mTheme = resolveEffectiveMenuTheme(m);
                  const mInitials = m.restaurant_name.slice(0, 2).toUpperCase();
                  const isCurrent = m.id === activeMenu.id;

                  return (
                    <div key={m.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] flex items-center justify-center shrink-0 overflow-hidden font-bold text-[#151617] text-xs">
                            {m.logo_url ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={m.logo_url}
                                alt={m.restaurant_name}
                                className="w-full h-full object-contain p-0.5 bg-white"
                              />
                            ) : (
                              mInitials
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#151617] truncate">
                              {m.restaurant_name}
                            </p>
                            <p className="text-xs text-[#6A6D6B] truncate">
                              {m.tagline || mTheme.vibeLabel}
                            </p>
                          </div>
                        </div>

                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F5E0C0] text-[#151617] font-mono text-xs font-bold shrink-0">
                          {m.scan_count} scans
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-[#F4F5F4] border border-[#E6E8E7] px-3 py-2 rounded-2xl text-xs">
                        <span className="font-mono font-semibold text-[#151617] truncate">
                          /menu/{m.slug}
                        </span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCopyMenuLink(m.slug, m.id)}
                            className="font-bold text-[#151617] cursor-pointer"
                          >
                            {copiedSavedId === m.id ? "Copied" : "Copy"}
                          </button>
                          <a
                            href={`/menu/${m.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${m.restaurant_name} live menu`}
                            className="text-[#6A6D6B] hover:text-[#151617]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#D6E2FA]/75 text-[#151617] font-semibold">
                          {m.sections.length} sections · {mDishCount} dishes
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#6A6D6B]">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: mTheme.accentBg }}
                          />
                          <span>{mTheme.label}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSelectSavedMenu(m, true)}
                          className={`py-2 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            isCurrent
                              ? "bg-[#212224] text-white"
                              : "bg-[#D6E2FA]/75 hover:bg-[#D6E2FA] text-[#151617]"
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isCurrent ? "Editing" : "Edit"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQrTargetMenu(m);
                            setQrModalOpen(true);
                          }}
                          className="py-2 px-3 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>QR</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => void handleDeleteMenu(m)}
                          className="py-2 px-3 rounded-full bg-white hover:bg-rose-50 border border-[#E6E8E7] text-[#DC2626] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {deletingId === m.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop 5-Column Saved Menus Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F4F5F4] border-b border-[#E6E8E7] text-[#6A6D6B] text-xs font-semibold select-none">
                      <th className="py-3.5 px-6">Restaurant</th>
                      <th className="py-3.5 px-5">Live Menu Link</th>
                      <th className="py-3.5 px-5">Sections &amp; Theme</th>
                      <th className="py-3.5 px-5">Scans &amp; Status</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E8E7] text-sm">
                    {filteredSavedMenus.map((m) => {
                      const mDishCount = m.sections.reduce(
                        (sum, s) => sum + s.items.length,
                        0
                      );
                      const mTheme = resolveEffectiveMenuTheme(m);
                      const mInitials = m.restaurant_name
                        .slice(0, 2)
                        .toUpperCase();
                      const isCurrent = m.id === activeMenu.id;

                      return (
                        <tr
                          key={m.id}
                          className="hover:bg-[#F4F5F4]/60 transition-colors"
                        >
                          <td className="py-4 px-6 min-w-[230px]">
                            <div className="flex items-center gap-3.5">
                              <div className="w-11 h-11 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] flex items-center justify-center shrink-0 overflow-hidden font-bold text-[#151617] text-xs">
                                {m.logo_url ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={m.logo_url}
                                    alt={m.restaurant_name}
                                    className="w-full h-full object-contain p-1 bg-white"
                                  />
                                ) : (
                                  mInitials
                                )}
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-sm font-bold text-[#151617] truncate max-w-[210px]">
                                  {m.restaurant_name}
                                </p>
                                <p className="text-xs text-[#6A6D6B] truncate max-w-[210px]">
                                  {m.tagline || mTheme.vibeLabel}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-5 max-w-[300px]">
                            <div className="inline-flex items-center gap-2 bg-[#F4F5F4] border border-[#E6E8E7] px-3 py-1.5 rounded-full max-w-full">
                              <span className="font-mono text-xs font-semibold text-[#151617] truncate">
                                /menu/{m.slug}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyMenuLink(m.slug, m.id)
                                }
                                title="Copy Menu Link"
                                aria-label={`Copy menu link for ${m.restaurant_name}`}
                                className="p-0.5 rounded text-[#6A6D6B] hover:text-[#151617] shrink-0 cursor-pointer"
                              >
                                {copiedSavedId === m.id ? (
                                  <Check
                                    className="w-3.5 h-3.5 text-[#0F766E]"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Copy
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                              <a
                                href={`/menu/${m.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open Live Menu"
                                aria-label={`Open ${m.restaurant_name} live menu`}
                                className="p-0.5 rounded text-[#6A6D6B] hover:text-[#151617] shrink-0"
                              >
                                <ExternalLink
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                            </div>
                          </td>

                          <td className="py-4 px-5">
                            <div className="space-y-1">
                              <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[#D6E2FA]/75 text-[#151617] text-xs font-semibold">
                                {m.sections.length} sections · {mDishCount} dishes
                              </span>
                              <div className="flex items-center gap-1.5 text-xs text-[#6A6D6B]">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: mTheme.accentBg }}
                                />
                                <span className="truncate">{mTheme.label}</span>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-5">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F5E0C0] text-[#151617] font-mono text-xs font-bold">
                                {m.scan_count}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                                {m.is_active ? "Live" : "Paused"}
                              </span>
                            </div>
                          </td>

                          <td className="py-4 px-6">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleSelectSavedMenu(m, true)}
                                className={`tr-btn-press px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                                  isCurrent
                                    ? "bg-[#212224] text-white"
                                    : "bg-[#D6E2FA]/75 hover:bg-[#D6E2FA] text-[#151617]"
                                }`}
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isCurrent ? "Editing" : "Edit"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setQrTargetMenu(m);
                                  setQrModalOpen(true);
                                }}
                                className="tr-btn-press px-3 py-1.5 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>QR</span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === m.id}
                                onClick={() => void handleDeleteMenu(m)}
                                aria-label={`Delete ${m.restaurant_name}`}
                                className="p-2 rounded-full text-[#6A6D6B] hover:text-[#DC2626] hover:bg-rose-50 cursor-pointer"
                              >
                                {deletingId === m.id ? (
                                  <Loader2
                                    className="w-4 h-4 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Menu QR Standee Export Modal */}
      {qrModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="menu-qr-modal-title"
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#151617]/55 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setQrModalOpen(false);
              setQrTargetMenu(null);
            }
          }}
        >
          <div className="w-full max-w-sm rounded-[30px] bg-white border border-[#E6E8E7] text-[#151617] shadow-[0_28px_72px_-24px_rgba(21,22,23,0.35)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6E8E7] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="menu-qr-modal-title"
                  className="font-heading text-base font-bold text-[#151617] truncate"
                >
                  {modalMenu.restaurant_name}
                </h2>
                <p className="font-mono text-xs text-[#6A6D6B] truncate">
                  /menu/{modalCleanSlug}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQrModalOpen(false);
                  setQrTargetMenu(null);
                }}
                aria-label="Close Menu QR modal"
                className="w-9 h-9 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center gap-4">
              <div className="p-4 rounded-[24px] bg-[#F4F5F4] border border-[#E6E8E7]">
                <QrCodePreview
                  url={modalPublicUrl}
                  color="#151617"
                  logoUrl={modalMenu.logo_url}
                  size={210}
                />
              </div>
              <p className="text-xs text-[#6A6D6B] leading-relaxed">
                Print once for tables or counter cards. Any dish, price, or Sold
                Out edit in Menu Studio updates{" "}
                <code className="font-mono font-semibold text-[#151617]">/menu/{modalCleanSlug}</code>{" "}
                instantly.
              </p>

              <div className="w-full space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={downloadingQr}
                    onClick={() => void handleDownloadMenuQr()}
                    className="tr-btn-press py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {downloadingQr ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5E0C0]" aria-hidden="true" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
                    )}
                    <span>Download PNG</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingSvg}
                    onClick={() => void handleDownloadMenuQrSvg()}
                    className="tr-btn-press py-2.5 px-3 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {downloadingSvg ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Download SVG</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyMenuLink()}
                  className="tr-btn-press w-full py-2.5 px-3 rounded-full bg-[#EAECEB] hover:bg-[#DFE2E0] text-[#151617] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedLink ? "Copied Live URL" : "Copy Live Link"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
