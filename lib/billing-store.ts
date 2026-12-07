"use client";

import { createClient } from "@/lib/supabase/client";
import {
  EMPTY_BILLING_PROFILE,
  computePaymentSummary,
  derivePrimaryServiceCategory,
  getInvoiceCurrency,
  getInvoicePaymentTerms,
  getInvoiceTaxLabel,
  withInvoiceMetaSnapshot,
  type BillingProfile,
  type DeliveryStatus,
  type InvoiceItemInput,
  type InvoiceRecord,
  type PaymentStatus,
} from "./billing";

const PROFILE_KEY = (uid: string) => `tapreview_billing_profile_${uid}`;
const INVOICES_KEY = (uid: string) => `tapreview_billing_invoices_${uid}`;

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
        e.message.includes("Could not find the") ||
        e.message.includes("does not exist")))
  );
}

function readLocalProfile(userId: string): BillingProfile {
  if (typeof window === "undefined") return EMPTY_BILLING_PROFILE;
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY(userId));
    return raw
      ? { ...EMPTY_BILLING_PROFILE, ...JSON.parse(raw) }
      : EMPTY_BILLING_PROFILE;
  } catch {
    return EMPTY_BILLING_PROFILE;
  }
}

function writeLocalProfile(userId: string, profile: BillingProfile) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_KEY(userId), JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalInvoices(userId: string): InvoiceRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(INVOICES_KEY(userId));
    return raw
      ? (JSON.parse(raw) as Record<string, unknown>[]).map(normalizeInvoiceRow)
      : [];
  } catch {
    return [];
  }
}

function writeLocalInvoices(userId: string, invoices: InvoiceRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INVOICES_KEY(userId), JSON.stringify(invoices));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeInvoiceRow(row: Record<string, unknown>): InvoiceRecord {
  const rawItems = Array.isArray(row.invoice_items)
    ? (row.invoice_items as InvoiceItemInput[])
    : Array.isArray(row.items)
    ? (row.items as InvoiceItemInput[])
    : [];
  const items = [...rawItems].sort((a, b) => a.sort_order - b.sort_order);

  const totalAmount = Number(row.total_amount ?? 0);
  const legacyPaid = row.status === "paid" ? totalAmount : 0;
  const rawAdvance = Number(row.advance_amount ?? legacyPaid);
  const rawPayStatus = (row.payment_status ||
    (row.status === "paid" ? "paid" : row.status === "overdue" ? "overdue" : "unpaid")) as PaymentStatus;

  const summary = computePaymentSummary(totalAmount, rawAdvance, rawPayStatus);
  const primaryCat =
    (row.primary_service_category as InvoiceRecord["primary_service_category"]) ||
    derivePrimaryServiceCategory(items);

  const snapshot =
    row.brand_snapshot && typeof row.brand_snapshot === "object"
      ? (row.brand_snapshot as BillingProfile)
      : undefined;

  return {
    ...(row as unknown as InvoiceRecord),
    due_date: (row.due_date as string) ?? "",
    start_date: (row.start_date as string) ?? "",
    delivery_date: (row.delivery_date as string) ?? "",
    client_email: (row.client_email as string) ?? "",
    client_phone: (row.client_phone as string) ?? "",
    client_address: (row.client_address as string) ?? "",
    client_gstin: (row.client_gstin as string) ?? "",
    linked_card_slug: (row.linked_card_slug as string) ?? "",
    notes: (row.notes as string) ?? "",
    payment_reference: (row.payment_reference as string) ?? "",
    template_id: (row.template_id as string) || "official-studio",
    currency: getInvoiceCurrency({
      currency: row.currency as InvoiceRecord["currency"],
      brand_snapshot: snapshot,
    }),
    payment_terms: getInvoicePaymentTerms({
      payment_terms: row.payment_terms as string | undefined,
      brand_snapshot: snapshot,
    }),
    tax_label: getInvoiceTaxLabel({
      tax_label: row.tax_label as string | undefined,
      brand_snapshot: snapshot,
    }),
    primary_service_category: primaryCat,
    advance_amount: summary.advance_amount,
    balance_due:
      row.balance_due !== undefined ? Number(row.balance_due) : summary.balance_due,
    payment_status: (row.payment_status as PaymentStatus) || summary.payment_status,
    delivery_status: (row.delivery_status as DeliveryStatus) || "pending",
    items,
  };
}

export async function loadBillingProfile(userId: string): Promise<{
  profile: BillingProfile;
  source: "supabase" | "local";
}> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("billing_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      if (isSchemaMissingError(error)) {
        return { profile: readLocalProfile(userId), source: "local" };
      }
      throw error;
    }

    if (!data) {
      return { profile: readLocalProfile(userId), source: "supabase" };
    }

    const local = readLocalProfile(userId);
    const profile: BillingProfile = {
      ...EMPTY_BILLING_PROFILE,
      ...local,
      ...data,
      studio_subtitle: local.studio_subtitle || EMPTY_BILLING_PROFILE.studio_subtitle,
      social_handle: local.social_handle || "",
      account_name: local.account_name || "",
      default_currency: local.default_currency || EMPTY_BILLING_PROFILE.default_currency,
      default_terms: Array.isArray(data.default_terms)
        ? data.default_terms
        : EMPTY_BILLING_PROFILE.default_terms,
      cover_pillars: Array.isArray(data.cover_pillars)
        ? data.cover_pillars
        : EMPTY_BILLING_PROFILE.cover_pillars,
      service_tiles: Array.isArray(data.service_tiles)
        ? data.service_tiles
        : EMPTY_BILLING_PROFILE.service_tiles,
    };
    writeLocalProfile(userId, profile);
    return { profile, source: "supabase" };
  } catch {
    return { profile: readLocalProfile(userId), source: "local" };
  }
}

export async function saveBillingProfile(
  userId: string,
  profile: BillingProfile
): Promise<{ profile: BillingProfile; source: "supabase" | "local" }> {
  writeLocalProfile(userId, profile);
  try {
    const supabase = createClient();
    const payload = {
      user_id: userId,
      brand_name: profile.brand_name,
      tagline: profile.tagline,
      logo_url: profile.logo_url,
      accent_color: profile.accent_color || "#1D63ED",
      contact_email: profile.contact_email,
      phone: profile.phone,
      website: profile.website,
      upi_id: profile.upi_id,
      bank_name: profile.bank_name,
      account_number: profile.account_number,
      ifsc: profile.ifsc,
      default_terms: profile.default_terms,
      cover_pillars: profile.cover_pillars,
      service_tiles: profile.service_tiles,
    };

    const { data, error } = await supabase
      .from("billing_profiles")
      .upsert(payload, { onConflict: "user_id" })
      .select()
      .single();

    if (error) {
      if (isSchemaMissingError(error)) {
        return { profile, source: "local" };
      }
      throw error;
    }

    const savedProfile: BillingProfile = {
      ...EMPTY_BILLING_PROFILE,
      ...data,
      studio_subtitle:
        profile.studio_subtitle?.trim() || EMPTY_BILLING_PROFILE.studio_subtitle,
      social_handle: profile.social_handle?.trim() || "",
      account_name: profile.account_name?.trim() || "",
      default_currency:
        profile.default_currency || EMPTY_BILLING_PROFILE.default_currency,
    };
    writeLocalProfile(userId, savedProfile);

    return {
      profile: savedProfile,
      source: "supabase",
    };
  } catch (err) {
    if (isSchemaMissingError(err)) {
      return { profile, source: "local" };
    }
    throw err;
  }
}

export async function loadInvoices(userId: string): Promise<{
  invoices: InvoiceRecord[];
  source: "supabase" | "local";
}> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      if (isSchemaMissingError(error)) {
        return { invoices: readLocalInvoices(userId), source: "local" };
      }
      throw error;
    }

    const mapped = (data ?? []).map((row) =>
      normalizeInvoiceRow(row as Record<string, unknown>)
    );
    return { invoices: mapped, source: "supabase" };
  } catch {
    return { invoices: readLocalInvoices(userId), source: "local" };
  }
}

export async function loadInvoiceById(
  userId: string,
  invoiceId: string
): Promise<{ invoice: InvoiceRecord | null; source: "supabase" | "local" }> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("user_id", userId)
      .eq("id", invoiceId)
      .maybeSingle();

    if (error) {
      if (isSchemaMissingError(error)) {
        const local = readLocalInvoices(userId).find((i) => i.id === invoiceId) ?? null;
        return { invoice: local, source: "local" };
      }
      throw error;
    }

    if (!data) {
      const local = readLocalInvoices(userId).find((i) => i.id === invoiceId) ?? null;
      return { invoice: local, source: local ? "local" : "supabase" };
    }

    return {
      invoice: normalizeInvoiceRow(data as Record<string, unknown>),
      source: "supabase",
    };
  } catch {
    const local = readLocalInvoices(userId).find((i) => i.id === invoiceId) ?? null;
    return { invoice: local, source: "local" };
  }
}

export async function saveInvoice(
  userId: string,
  invoice: InvoiceRecord,
  items: InvoiceItemInput[]
): Promise<{ invoice: InvoiceRecord; source: "supabase" | "local" }> {
  const localSave = (): InvoiceRecord => {
    const id = invoice.id || crypto.randomUUID();
    const now = new Date().toISOString();
    const record: InvoiceRecord = {
      ...invoice,
      id,
      user_id: userId,
      items,
      created_at: invoice.created_at || now,
      updated_at: now,
    };
    const existing = readLocalInvoices(userId).filter((i) => i.id !== id);
    writeLocalInvoices(userId, [record, ...existing]);
    return record;
  };

  try {
    const supabase = createClient();
    const payload = {
      user_id: userId,
      invoice_number: invoice.invoice_number.trim(),
      doc_type: invoice.doc_type,
      issue_date: invoice.issue_date,
      due_date: invoice.due_date || null,
      start_date: invoice.start_date || null,
      delivery_date: invoice.delivery_date || null,
      project_title: invoice.project_title.trim(),
      client_name: invoice.client_name.trim(),
      client_email: invoice.client_email.trim() || null,
      client_phone: invoice.client_phone.trim() || null,
      client_address: invoice.client_address.trim() || null,
      client_gstin: invoice.client_gstin.trim() || null,
      linked_card_slug: invoice.linked_card_slug.trim() || null,
      primary_service_category:
        invoice.primary_service_category || derivePrimaryServiceCategory(items),
      gst_enabled: invoice.gst_enabled,
      gst_rate: invoice.gst_rate,
      discount_amount: invoice.discount_amount,
      subtotal: invoice.subtotal,
      tax_amount: invoice.tax_amount,
      total_amount: invoice.total_amount,
      advance_amount: invoice.advance_amount,
      balance_due: invoice.balance_due,
      payment_reference: invoice.payment_reference.trim() || null,
      status: invoice.payment_status,
      payment_status: invoice.payment_status,
      delivery_status: invoice.delivery_status,
      notes: invoice.notes.trim() || null,
      template_id: invoice.template_id || "official-studio",
      brand_snapshot: withInvoiceMetaSnapshot(
        invoice,
        invoice.brand_snapshot ?? EMPTY_BILLING_PROFILE
      ),
    };

    let savedRow: Record<string, unknown>;

    if (invoice.id) {
      const { data, error } = await supabase
        .from("invoices")
        .update(payload)
        .eq("id", invoice.id)
        .eq("user_id", userId)
        .select()
        .single();
      if (error) {
        if (isSchemaMissingError(error)) {
          return { invoice: localSave(), source: "local" };
        }
        throw error;
      }
      savedRow = data as Record<string, unknown>;

      const { error: delErr } = await supabase
        .from("invoice_items")
        .delete()
        .eq("invoice_id", savedRow.id as string)
        .eq("user_id", userId);
      if (delErr && !isSchemaMissingError(delErr)) throw delErr;
    } else {
      const { data, error } = await supabase
        .from("invoices")
        .insert(payload)
        .select()
        .single();
      if (error) {
        if (isSchemaMissingError(error)) {
          return { invoice: localSave(), source: "local" };
        }
        if (error.code === "23505") {
          const fallbackNumber = `${payload.invoice_number}-${Math.floor(
            10 + Math.random() * 89
          )}`;
          const retry = await supabase
            .from("invoices")
            .insert({ ...payload, invoice_number: fallbackNumber })
            .select()
            .single();
          if (retry.error) throw retry.error;
          savedRow = retry.data as Record<string, unknown>;
        } else {
          throw error;
        }
      } else {
        savedRow = data as Record<string, unknown>;
      }
    }

    const itemRows = items.map((item, idx) => ({
      user_id: userId,
      invoice_id: savedRow.id as string,
      sort_order: idx,
      description: item.description.trim() || "Service item",
      service_category: item.service_category,
      quantity: item.quantity,
      unit_rate: item.unit_rate,
      line_total: item.line_total,
      metadata_json: item.metadata_json ?? {},
    }));

    if (itemRows.length > 0) {
      const { error: itemsErr } = await supabase
        .from("invoice_items")
        .insert(itemRows);
      if (itemsErr && !isSchemaMissingError(itemsErr)) throw itemsErr;
    }

    return {
      invoice: normalizeInvoiceRow({ ...savedRow, items }),
      source: "supabase",
    };
  } catch (err) {
    if (isSchemaMissingError(err)) {
      return { invoice: localSave(), source: "local" };
    }
    throw err;
  }
}

export async function updateInvoiceTracking(
  userId: string,
  invoice: InvoiceRecord,
  patch: {
    payment_status?: PaymentStatus;
    delivery_status?: DeliveryStatus;
    advance_amount?: number;
    balance_due?: number;
    payment_reference?: string;
    start_date?: string;
    delivery_date?: string;
    linked_card_slug?: string;
  }
): Promise<"supabase" | "local"> {
  if (!invoice.id) return "local";

  const localList = readLocalInvoices(userId);
  if (localList.some((i) => i.id === invoice.id)) {
    writeLocalInvoices(
      userId,
      localList.map((i) =>
        i.id === invoice.id
          ? {
              ...i,
              ...patch,
              status: patch.payment_status ?? i.status,
            }
          : i
      )
    );
  }

  try {
    const supabase = createClient();
    const { error } = await supabase
      .from("invoices")
      .update({
        ...patch,
        ...(patch.payment_status ? { status: patch.payment_status } : {}),
      })
      .eq("id", invoice.id)
      .eq("user_id", userId);
    if (error) {
      if (isSchemaMissingError(error)) return "local";
      throw error;
    }
    return "supabase";
  } catch {
    return "local";
  }
}

export async function deleteInvoiceById(
  userId: string,
  invoiceId: string
): Promise<"supabase" | "local"> {
  writeLocalInvoices(
    userId,
    readLocalInvoices(userId).filter((i) => i.id !== invoiceId)
  );

  try {
    const supabase = createClient();
    const { error } = await supabase
      .from("invoices")
      .delete()
      .eq("id", invoiceId)
      .eq("user_id", userId);
    if (error) {
      if (isSchemaMissingError(error)) return "local";
      throw error;
    }
    return "supabase";
  } catch {
    return "local";
  }
}
