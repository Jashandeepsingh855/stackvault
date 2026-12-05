"use client";

import { createClient } from "@/lib/supabase/client";
import {
  detectMenuVibeAndTheme,
  encodeMenuThemeValue,
  normalizeMenuSections,
  parseMenuThemeValue,
  type MenuRecord,
  type MenuVibeId,
} from "./menus";

const MENUS_KEY = (uid: string) => `qrnova_menus_${uid}`;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isSchemaMissingError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === "PGRST205" ||
    e.code === "PGRST204" ||
    e.code === "42P01" ||
    e.code === "42703" ||
    (typeof e.message === "string" &&
      (e.message.includes("Could not find the table") ||
        e.message.includes("does not exist")))
  );
}

function normalizeMenuRow(row: Record<string, unknown>): MenuRecord {
  const sections = normalizeMenuSections(row.sections);
  const name = String(row.restaurant_name ?? "").trim() || "Untitled Menu";
  const detected = detectMenuVibeAndTheme(name, sections);
  const parsedTheme = parseMenuThemeValue(row.theme_id, detected.themeId);
  const custom_theme =
    row.custom_theme && typeof row.custom_theme === "object"
      ? (row.custom_theme as MenuRecord["custom_theme"])
      : parsedTheme.custom;

  return {
    id: String(row.id ?? ""),
    user_id: typeof row.user_id === "string" ? row.user_id : undefined,
    slug: String(row.slug ?? ""),
    restaurant_name: name,
    tagline: String(row.tagline ?? ""),
    logo_url: typeof row.logo_url === "string" ? row.logo_url : null,
    whatsapp_number: String(row.whatsapp_number ?? ""),
    theme_id: parsedTheme.baseId,
    ...(custom_theme ? { custom_theme } : {}),
    detected_vibe:
      (row.detected_vibe as MenuVibeId) || detected.vibe,
    sections,
    is_active: typeof row.is_active === "boolean" ? row.is_active : true,
    scan_count: Number(row.scan_count ?? 0),
    created_at:
      typeof row.created_at === "string" ? row.created_at : undefined,
    updated_at:
      typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}

function readLocalMenus(userId: string): MenuRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MENUS_KEY(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, unknown>[];
    return Array.isArray(parsed) ? parsed.map(normalizeMenuRow) : [];
  } catch {
    return [];
  }
}

function writeLocalMenus(userId: string, menus: MenuRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MENUS_KEY(userId), JSON.stringify(menus));
  } catch {
    // Ignore quota errors
  }
}

export async function loadMenus(userId: string): Promise<{
  menus: MenuRecord[];
  source: "supabase" | "local";
  migrationRequired?: boolean;
}> {
  const local = readLocalMenus(userId);
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("menus")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (error) {
      if (isSchemaMissingError(error)) {
        return { menus: local, source: "local", migrationRequired: true };
      }
      throw error;
    }

    const normalized = (data ?? []).map((r) =>
      normalizeMenuRow(r as Record<string, unknown>)
    );
    writeLocalMenus(userId, normalized);
    return { menus: normalized, source: "supabase" };
  } catch {
    return { menus: local, source: "local" };
  }
}

export async function saveMenuRecord(
  userId: string,
  input: MenuRecord
): Promise<{
  menu: MenuRecord;
  source: "supabase" | "local";
  migrationRequired?: boolean;
}> {
  const isPersistedUuid = UUID_REGEX.test(input.id);
  const payload = {
    user_id: userId,
    slug: input.slug,
    restaurant_name: input.restaurant_name.trim(),
    tagline: input.tagline.trim() || null,
    logo_url: input.logo_url,
    whatsapp_number: null,
    theme_id: encodeMenuThemeValue(input.theme_id, input.custom_theme),
    detected_vibe: input.detected_vibe,
    sections: input.sections,
    is_active: input.is_active,
  };

  try {
    const supabase = createClient();
    const query = isPersistedUuid
      ? supabase
          .from("menus")
          .update(payload)
          .eq("id", input.id)
          .eq("user_id", userId)
          .select()
          .single()
      : supabase.from("menus").insert(payload).select().single();

    const { data, error } = await query;

    if (error) {
      if (isSchemaMissingError(error)) {
        const fallback: MenuRecord = {
          ...input,
          user_id: userId,
          updated_at: new Date().toISOString(),
        };
        const existing = readLocalMenus(userId).filter(
          (m) => m.id !== fallback.id && m.slug !== fallback.slug
        );
        writeLocalMenus(userId, [fallback, ...existing]);
        return { menu: fallback, source: "local", migrationRequired: true };
      }
      if (error.code === "23505") {
        throw new Error(
          `Menu slug "/menu/${input.slug}" is already taken. Choose another slug.`
        );
      }
      throw error;
    }

    const saved = normalizeMenuRow(data as Record<string, unknown>);
    const existing = readLocalMenus(userId).filter(
      (m) => m.id !== saved.id && m.id !== input.id
    );
    writeLocalMenus(userId, [saved, ...existing]);
    return { menu: saved, source: "supabase" };
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes("already taken")
    ) {
      throw err;
    }
    const fallback: MenuRecord = {
      ...input,
      user_id: userId,
      updated_at: new Date().toISOString(),
    };
    const existing = readLocalMenus(userId).filter(
      (m) => m.id !== fallback.id
    );
    writeLocalMenus(userId, [fallback, ...existing]);
    return { menu: fallback, source: "local" };
  }
}

export async function deleteMenuRecord(
  userId: string,
  menuId: string
): Promise<void> {
  const remaining = readLocalMenus(userId).filter((m) => m.id !== menuId);
  writeLocalMenus(userId, remaining);

  if (!UUID_REGEX.test(menuId)) {
    return;
  }

  try {
    const supabase = createClient();
    const { error } = await supabase
      .from("menus")
      .delete()
      .eq("id", menuId)
      .eq("user_id", userId);
    if (error && !isSchemaMissingError(error)) {
      throw error;
    }
  } catch (err) {
    if (err instanceof Error) throw err;
  }
}
