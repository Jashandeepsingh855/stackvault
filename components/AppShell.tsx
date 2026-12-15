"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  PlusCircle,
  LogOut,
  Search,
  Menu,
  X,
  Nfc,
  ArrowLeft,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { QRNovaLogo } from "./QRNovaLogo";
import { SmoothScrollProvider } from "./SmoothScrollProvider";

interface AppShellProps {
  userEmail: string;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  children: ReactNode;
}

interface WorkspaceModuleSlot {
  id: string;
  label: string;
  href: string;
  match: (pathname: string) => boolean;
}

const WORKSPACE_MODULES: WorkspaceModuleSlot[] = [
  {
    id: "standees",
    label: "All Standees",
    href: "/dashboard",
    match: (p) => p === "/dashboard",
  },
  {
    id: "create",
    label: "Create Standee",
    href: "/cards/new",
    match: (p) => p.startsWith("/cards"),
  },
];

export function AppShell({
  userEmail,
  searchQuery,
  onSearchChange,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const initials = userEmail.slice(0, 2).toUpperCase() || "QR";

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      if (typeof window !== "undefined") {
        Object.keys(window.localStorage)
          .filter(
            (k) => k.startsWith("tapreview_billing_") || k.startsWith("qrnova_menus_")
          )
          .forEach((k) => window.localStorage.removeItem(k));
        Object.keys(window.sessionStorage)
          .filter((k) => k.startsWith("qrnova_"))
          .forEach((k) => window.sessionStorage.removeItem(k));
      }
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const railLinks = [
    {
      href: "/dashboard",
      label: "QR & NFC Standees",
      icon: LayoutGrid,
      active: pathname === "/dashboard",
    },
    {
      href: "/cards/new",
      label: "Create New Standee",
      icon: Nfc,
      active: pathname.startsWith("/cards/new"),
    },
  ];

  const navSections = [
    {
      title: "QR & NFC Standees",
      items: [
        {
          href: "/dashboard",
          label: "Dashboard & Cards",
          icon: LayoutGrid,
          active: pathname === "/dashboard",
        },
        {
          href: "/cards/new",
          label: "Create New Card",
          icon: PlusCircle,
          active: pathname.startsWith("/cards/new"),
        },
      ],
    },
  ];

  const currentSectionLabel = "QR & NFC Standees";

  const mobileSectionLabel = "Standees";

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-[#E4E6E5] text-[#151617] p-2 sm:p-4 lg:p-5 print:bg-white print:p-0">
      {/* Main Soft-Alabaster Rounded Workspace Frame */}
      <div className="max-w-[1460px] mx-auto bg-[#F4F5F4] rounded-[24px] sm:rounded-[34px] border border-white/80 shadow-[0_28px_80px_-28px_rgba(21,22,23,0.16)] min-h-[calc(100vh-2.5rem)] flex flex-col lg:flex-row p-3 sm:p-5 lg:p-6 gap-5 lg:gap-6 print:bg-white print:rounded-none print:border-0 print:shadow-none print:p-0 print:min-h-0 print:block">
        {/* Desktop Left Light Minimal Vertical Icon Rail */}
        <aside
          aria-label="Workspace navigation rail"
          className="hidden lg:flex flex-col items-center justify-between w-[72px] shrink-0 lg:sticky lg:top-6 lg:h-[calc(100vh-5.5rem)] py-1 select-none print:hidden"
        >
          {/* Top Brand Mark & Back to Overview */}
          <div className="flex flex-col items-center gap-3">
            <Link
              href="/dashboard"
              className="hover:opacity-80 transition-opacity"
              title="QRNova"
            >
              <QRNovaLogo size="sm" showWordmark={false} />
            </Link>

            {pathname !== "/dashboard" && (
              <Link
                href="/dashboard"
                aria-label="Back to Dashboard"
                title="Back to Dashboard"
                className="tr-btn-press w-10 h-10 rounded-full bg-white border border-[#E6E8E7] shadow-xs flex items-center justify-center text-[#151617] hover:bg-[#EAECEB]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </Link>
            )}
          </div>

          {/* White Pill Icon Capsule with Warm Sand Active Squircle */}
          <nav
            aria-label="Primary modules"
            className="flex flex-col items-center gap-1.5 p-2 rounded-[28px] bg-white border border-[#E6E8E7] shadow-[0_8px_24px_-12px_rgba(21,22,23,0.12)] my-auto"
          >
            {railLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  aria-current={item.active ? "page" : undefined}
                  title={item.label}
                  className={`tr-btn-press w-11 h-11 rounded-[16px] flex items-center justify-center ${
                    item.active
                      ? "bg-[#F5E0C0] text-[#151617] shadow-xs"
                      : "text-[#6A6D6B] hover:text-[#151617] hover:bg-[#F4F5F4]"
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                </Link>
              );
            })}
          </nav>

          {/* Sign Out Action */}
          <div className="flex flex-col items-center gap-2">

            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              aria-label="Log out"
              title={`Signed in as ${userEmail} — Click to log out`}
              className="tr-btn-press w-10 h-10 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white flex items-center justify-center text-xs font-bold shadow-xs cursor-pointer"
            >
              {signingOut ? (
                <span className="text-[10px]">...</span>
              ) : (
                <LogOut className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 bg-[#151617]/35 backdrop-blur-xs lg:hidden print:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <aside
              data-lenis-prevent
              aria-label="Mobile navigation drawer"
              className="fixed left-3 top-3 bottom-3 w-[285px] max-w-[calc(100vw-1.5rem)] bg-[#F4F5F4] rounded-[28px] border border-white shadow-2xl p-4 flex flex-col justify-between overflow-y-auto overscroll-contain"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#E6E8E7]">
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center"
                  >
                    <QRNovaLogo size="sm" />
                  </Link>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileOpen(false)}
                    className="w-10 h-10 rounded-full bg-white border border-[#E6E8E7] text-[#151617] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <nav className="space-y-4">
                  {navSections.map((section) => (
                    <div key={section.title} className="space-y-1.5">
                      <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#6A6D6B]">
                        {section.title}
                      </p>
                      <div className="space-y-1">
                        {section.items.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setMobileOpen(false)}
                              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-sm transition-colors ${
                                item.active
                                  ? "bg-[#F5E0C0] text-[#151617] font-semibold"
                                  : "bg-white/70 text-[#151617] hover:bg-white font-medium border border-transparent hover:border-[#E6E8E7]"
                              }`}
                            >
                              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                </nav>
              </div>

              <div className="mt-5 p-3.5 rounded-2xl bg-white border border-[#E6E8E7] space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#212224] text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#151617] truncate">
                      Studio Workspace
                    </p>
                    <p className="text-[11px] text-[#6A6D6B] truncate">
                      {userEmail}
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-[#E6E8E7]">
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#EAECEB] text-[#151617] hover:text-[#DC2626] text-xs font-semibold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{signingOut ? "..." : "Log Out"}</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace Stage */}
        <div className="flex-1 min-w-0 flex flex-col gap-5 print:block">
          {/* Compact Top Header Row (Mobile-first 2-tier alignment, Desktop single row) */}
          <header className="flex flex-col gap-2.5 print:hidden">
            {/* Mobile Compact Bar (<lg) + Desktop Unified Bar (>=xl) */}
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  onClick={() => setMobileOpen(true)}
                  className="lg:hidden min-w-[44px] min-h-[44px] rounded-full bg-white border border-[#E6E8E7] text-[#151617] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Menu className="w-4 h-4" aria-hidden="true" />
                </button>

                <Link
                  href="/dashboard"
                  className="lg:hidden inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <QRNovaLogo size="xs" />
                  <span className="text-xs font-semibold text-[#6A6D6B]">
                    · {mobileSectionLabel}
                  </span>
                </Link>

                <nav
                  aria-label="Workspace tool switcher"
                  className="hidden xl:flex items-center gap-1 p-1 rounded-full bg-white border border-[#E6E8E7]"
                >
                  {WORKSPACE_MODULES.map((mod) => {
                    const active = mod.match(pathname);
                    return (
                      <Link
                        key={mod.id}
                        href={mod.href}
                        aria-current={active ? "page" : undefined}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                          active
                            ? "bg-[#212224] text-white shadow-xs"
                            : "text-[#6A6D6B] hover:text-[#151617] hover:bg-[#F4F5F4]"
                        }`}
                      >
                        {mod.label}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onSearchChange ? (
                  <div className="hidden sm:block relative w-52">
                    <Search
                      className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery ?? ""}
                      onChange={(e) => onSearchChange(e.target.value)}
                      placeholder="Search client, slug..."
                      className="w-full pl-9 pr-3.5 py-2 rounded-full bg-white border border-[#E6E8E7] text-xs font-medium text-[#151617] placeholder:text-[#6A6D6B] focus:outline-none focus:border-[#151617] transition-colors"
                    />
                  </div>
                ) : (
                  <span className="hidden xl:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#D6E2FA]/70 text-[#151617] text-xs font-semibold">
                    {currentSectionLabel}
                  </span>
                )}

                <Link
                  href="/cards/new"
                  className="tr-btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <PlusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>New Standee</span>
                </Link>
              </div>
            </div>

            {/* Clean Switcher on Mobile / Tablet (<xl) */}
            <nav
              aria-label="Compact workspace tool switcher"
              className="xl:hidden grid grid-cols-2 items-center gap-1 p-1 rounded-2xl sm:rounded-full bg-white border border-[#E6E8E7]"
            >
              {WORKSPACE_MODULES.map((mod) => {
                const active = mod.match(pathname);
                return (
                  <Link
                    key={mod.id}
                    href={mod.href}
                    aria-current={active ? "page" : undefined}
                    className={`text-center px-2 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? "bg-[#212224] text-white shadow-xs"
                        : "text-[#6A6D6B] hover:text-[#151617] hover:bg-[#F4F5F4]"
                    }`}
                  >
                    {mod.label}
                  </Link>
                );
              })}
            </nav>

            {/* Full-width Mobile Search Pill (<sm screens only when active) */}
            {onSearchChange && (
              <div className="sm:hidden relative w-full">
                <Search
                  className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery ?? ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search client, slug, phone..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-full bg-white border border-[#E6E8E7] text-xs font-medium text-[#151617] placeholder:text-[#6A6D6B] focus:outline-none focus:border-[#151617] transition-colors"
                />
              </div>
            )}
          </header>

          <main className="flex-1 min-w-0 print:p-0">{children}</main>
        </div>
      </div>
      </div>
    </SmoothScrollProvider>
  );
}
