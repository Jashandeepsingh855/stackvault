"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Loader2,
  QrCode,
  Save,
  Wallet,
} from "lucide-react";
import {
  EMPTY_BILLING_PROFILE,
  buildUpiPaymentUri,
  type BillingProfile,
} from "@/lib/billing";
import { loadBillingProfile, saveBillingProfile } from "@/lib/billing-store";
import { useEditorialReveal } from "@/lib/useEditorialReveal";
import { AppShell } from "./AppShell";
import { LogoUploader } from "./LogoUploader";
import { QrCodePreview } from "./QrCodePreview";
import { useToast } from "./ToastProvider";

interface PaymentSettingsClientProps {
  userId: string;
  userEmail: string;
}

const ACCENT_PRESETS = ["#212224", "#C2410C", "#0F766E", "#D9C096"] as const;

export function PaymentSettingsClient({
  userId,
  userEmail,
}: PaymentSettingsClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const [profile, setProfile] = useState<BillingProfile>(EMPTY_BILLING_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("supabase");

  useEditorialReveal(containerRef, loading);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await loadBillingProfile(userId);
      if (!active) return;
      setProfile(res.profile);
      setStorageMode(res.source);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const sampleUpiUri = buildUpiPaymentUri({
    upiId: profile.upi_id,
    payeeName: profile.brand_name,
    amount: 500,
    invoiceNumber: "SAMPLE-500",
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (profile.upi_id.trim() && !profile.upi_id.includes("@")) {
      showToast("Enter a valid UPI ID (e.g. yourname@okaxis).", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await saveBillingProfile(userId, profile);
      setProfile(res.profile);
      setStorageMode(res.source);
      showToast(
        res.source === "supabase"
          ? "Saved default UPI & brand settings to cloud."
          : "Saved default UPI & brand settings locally."
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save settings.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell userEmail={userEmail}>
      <div ref={containerRef} className="max-w-5xl mx-auto space-y-6 pb-8">
        <div
          data-reveal-hero
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1 border-b border-[#E6E8E7] pb-5"
        >
          <div className="space-y-1.5">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F5E0C0] text-[#151617] text-[11px] font-bold">
              Global Billing Setup
            </span>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#151617] tracking-[-0.03em]">
              Default UPI &amp; Brand Settings
            </h1>
            <p className="text-sm text-[#6A6D6B] max-w-2xl">
              Save your UPI ID, bank account, and studio branding once. All UPI
              payment QRs and WhatsApp reminders pull these details
              automatically.
            </p>
          </div>

          <Link
            href="/tracker"
            className="tr-btn-press inline-flex items-center justify-center px-4 py-2.5 rounded-full bg-white border border-[#E6E8E7] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold shrink-0"
          >
            Back to Job Tracker
          </Link>
        </div>

        {storageMode === "local" && (
          <div className="rounded-2xl border border-[#ECD0A6] bg-[#F5E0C0]/60 p-3.5 flex items-start gap-2.5 text-xs text-[#151617]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Using local browser storage fallback. Run{" "}
              <code className="font-mono font-bold">
                supabase-billing-setup.sql
              </code>{" "}
              in your Supabase SQL Editor to sync your default UPI ID to the
              cloud.
            </span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-[#6A6D6B]">
            <Loader2 className="w-4 h-4 animate-spin text-[#151617]" aria-hidden="true" />
            <span>Loading settings...</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
            {/* Highlighted Default UPI Card */}
            <section
              data-reveal-hero
              className="bg-white rounded-[28px] border border-[#E6E8E7] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
            >
              <div className="lg:col-span-8 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#F5E0C0] text-[#151617] flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-heading text-base font-bold text-[#151617]">
                      Default UPI Payment Receiver
                    </h2>
                    <p className="text-xs text-[#6A6D6B]">
                      Used automatically for every UPI QR code and WhatsApp pay
                      reminder
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-upi-id"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Default UPI ID *
                    </label>
                    <input
                      id="settings-upi-id"
                      type="text"
                      value={profile.upi_id}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, upi_id: e.target.value }))
                      }
                      placeholder="yourname@okaxis"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none font-mono text-xs text-[#151617]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-brand-name"
                      className="block text-xs font-semibold text-[#151617]"
                    >
                      Payee / Brand Name
                    </label>
                    <input
                      id="settings-brand-name"
                      type="text"
                      value={profile.brand_name}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, brand_name: e.target.value }))
                      }
                      placeholder="e.g. Studio North"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                    />
                  </div>
                </div>

                {sampleUpiUri ? (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#D6E2FA]/75 text-[#151617] text-xs font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                    <span>
                      Active across all jobs:{" "}
                      <strong className="font-mono">{profile.upi_id}</strong>
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-[#6A6D6B]">
                    Enter your UPI ID above (must contain{" "}
                    <code className="font-mono">@</code>) and save so all payment
                    QRs generate automatically.
                  </p>
                )}
              </div>

              <div className="lg:col-span-4 flex flex-col items-center justify-center p-5 rounded-[24px] bg-[#EAECEB] text-center gap-2.5">
                {sampleUpiUri ? (
                  <>
                    <div className="p-2.5 bg-white rounded-2xl border border-white shadow-xs">
                      <QrCodePreview
                        url={sampleUpiUri}
                        color="#151617"
                        dotStyle="square"
                        cornerStyle="square"
                        size={128}
                        showLogo={false}
                      />
                    </div>
                    <p className="font-mono text-[11px] font-semibold text-[#151617]">
                      Live Test QR (₹500)
                    </p>
                  </>
                ) : (
                  <div className="py-6 space-y-2 text-[#6A6D6B]">
                    <QrCode className="w-10 h-10 mx-auto" aria-hidden="true" />
                    <p className="text-xs">
                      Live UPI QR preview appears once you enter a UPI ID
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Bank & Brand Details */}
            <section
              data-reveal-section
              className="bg-white rounded-[28px] border border-[#E6E8E7] p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#D6E2FA] text-[#151617] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-bold text-[#151617]">
                    Bank Details, Logo &amp; Invoice Defaults
                  </h2>
                  <p className="text-xs text-[#6A6D6B]">
                    Shown automatically on generated invoices and PDFs
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={profile.bank_name}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, bank_name: e.target.value }))
                    }
                    placeholder="e.g. HDFC Bank"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={profile.account_number}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, account_number: e.target.value }))
                    }
                    placeholder="1234 5678 9012"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none font-mono text-xs text-[#151617]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    IFSC Code
                  </label>
                  <input
                    type="text"
                    value={profile.ifsc}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }))
                    }
                    placeholder="HDFC0001234"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none font-mono text-xs text-[#151617]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={profile.contact_email}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        contact_email: e.target.value,
                      }))
                    }
                    placeholder="hello@yourbrand.com"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={profile.phone}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="+91 98765 00000"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Website
                  </label>
                  <input
                    type="text"
                    value={profile.website}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, website: e.target.value }))
                    }
                    placeholder="www.yourbrand.com"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Tagline
                  </label>
                  <input
                    type="text"
                    value={profile.tagline}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, tagline: e.target.value }))
                    }
                    placeholder="CREATIVE AGENCY"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Invoice Accent Color
                  </label>
                  <div className="flex items-center gap-2 pt-1">
                    {ACCENT_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setProfile((p) => ({ ...p, accent_color: hex }))}
                        aria-label={`Accent color ${hex}`}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                          profile.accent_color.toUpperCase() === hex
                            ? "border-[#151617] scale-110"
                            : "border-[#E6E8E7]"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom invoice accent color"
                      value={profile.accent_color || "#212224"}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, accent_color: e.target.value }))
                      }
                      className="w-8 h-8 rounded-full border border-[#E6E8E7] cursor-pointer p-0.5"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Studio Logo
                  </label>
                  <LogoUploader
                    userId={userId}
                    value={profile.logo_url}
                    onChange={(url) =>
                      setProfile((p) => ({ ...p, logo_url: url }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#151617]">
                    Default Terms &amp; Conditions (One per line)
                  </label>
                  <textarea
                    rows={4}
                    value={profile.default_terms.join("\n")}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        default_terms: e.target.value.split("\n"),
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E6E8E7] bg-[#F4F5F4] focus:bg-white focus:border-[#151617] focus:outline-none text-xs text-[#151617]"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-[#E6E8E7]">
                <button
                  type="submit"
                  disabled={saving}
                  className="tr-btn-press px-6 py-2.5 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                  )}
                  <span>{saving ? "Saving Settings..." : "Save Default Settings"}</span>
                </button>
              </div>
            </section>
          </form>
        )}
      </div>
    </AppShell>
  );
}
