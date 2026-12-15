"use client";

import {
  Download,
  Phone,
  MessageSquare,
  Mail,
  Globe,
  MapPin,
  UserCheck,
} from "lucide-react";
import { exportBlobFile } from "@/lib/file-download";
import { resolvePublicMediaUrl } from "@/lib/media";
import {
  buildSafeMailtoHref,
  buildVCardString,
  buildWhatsAppChatUrl,
  normalizeContactWebsiteOrSocial,
  normalizePhoneNumber,
  type VCardInput,
} from "@/lib/qr-modes";

interface PublicContactCardProps {
  contact: VCardInput;
  slug: string;
}

export function PublicContactCard({ contact, slug }: PublicContactCardProps) {
  const cleanPhone = normalizePhoneNumber(contact.phone);
  const whatsappUrl = contact.whatsapp
    ? buildWhatsAppChatUrl(contact.whatsapp)
    : buildWhatsAppChatUrl(contact.phone);
  const socialUrl = contact.websiteOrSocial
    ? normalizeContactWebsiteOrSocial(contact.websiteOrSocial)
    : null;
  const initials = contact.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "TR";

  function handleDownloadVcf() {
    const vcard = buildVCardString(contact);
    if (!vcard) return;

    const blob = new Blob([vcard], { type: "text/vcard;charset=utf-8" });
    void exportBlobFile({
      blob,
      filename: `${slug || "contact"}.vcf`,
      title: contact.fullName || "Digital Contact",
    });
  }

  return (
    <main className="min-h-screen bg-[#E4E6E5] text-[#151617] flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-md bg-[#F4F5F4] rounded-[34px] border border-white/80 shadow-[0_28px_80px_-28px_rgba(21,22,23,0.22)] p-3 sm:p-4 space-y-3">
        {/* Matte Charcoal Identity Header */}
        <section className="rounded-[28px] bg-gradient-to-br from-[#2B2C2F] via-[#212224] to-[#17181A] text-white p-6 space-y-5 shadow-[0_20px_44px_-18px_rgba(21,22,23,0.45)]">
          <div className="flex items-start justify-between gap-3">
            <div className="w-16 h-16 rounded-2xl bg-white text-[#151617] flex items-center justify-center overflow-hidden font-heading text-lg font-extrabold shrink-0 shadow-sm">
              {resolvePublicMediaUrl(contact.logoUrl) ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={resolvePublicMediaUrl(contact.logoUrl) ?? undefined}
                  alt={contact.fullName}
                  className="w-full h-full object-contain p-1.5"
                />
              ) : (
                initials
              )}
            </div>
            <span className="px-3 py-1 rounded-full bg-white/12 text-[#D9C096] text-[11px] font-bold inline-flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Digital Card</span>
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="font-heading text-2xl sm:text-[26px] font-bold tracking-tight leading-tight">
              {contact.fullName}
            </h1>
            {contact.role && (
              <p className="text-sm text-[#D9C096] font-medium">
                {contact.role}
              </p>
            )}
            {contact.cityAddress && (
              <p className="text-xs text-white/70 inline-flex items-center gap-1.5 pt-1">
                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{contact.cityAddress}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadVcf}
            className="tr-btn-press w-full py-3.5 px-5 rounded-full bg-[#F5E0C0] hover:bg-[#ECD0A6] text-[#151617] text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Save Contact (.vcf)</span>
          </button>
        </section>

        {/* Quick Tap Actions */}
        <section className="bg-white rounded-[26px] border border-[#E6E8E7] p-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            {cleanPhone && (
              <a
                href={`tel:${cleanPhone}`}
                className="tr-btn-press flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#212224] hover:bg-[#151617] text-white text-xs font-semibold"
              >
                <Phone className="w-4 h-4 text-[#F5E0C0]" aria-hidden="true" />
                <span>Tap to Call</span>
              </a>
            )}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tr-btn-press flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#D6E2FA] hover:bg-[#BDD1F6] text-[#151617] text-xs font-bold"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>

          <div className="space-y-2 pt-1 text-xs">
            {cleanPhone && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#F4F5F4]">
                <span className="text-[#6A6D6B] font-medium">Phone</span>
                <span className="font-mono font-semibold text-[#151617]">
                  {cleanPhone}
                </span>
              </div>
            )}

            {buildSafeMailtoHref(contact.email) && (
              <a
                href={buildSafeMailtoHref(contact.email) ?? undefined}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#F4F5F4] hover:bg-[#EAECEB] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 text-[#6A6D6B] font-medium">
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Email</span>
                </span>
                <span className="font-semibold text-[#151617] truncate">
                  {contact.email}
                </span>
              </a>
            )}

            {socialUrl && (
              <a
                href={socialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#F4F5F4] hover:bg-[#EAECEB] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 text-[#6A6D6B] font-medium">
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Social / Web</span>
                </span>
                <span className="font-semibold text-[#151617] truncate">
                  {socialUrl.replace(/^https?:\/\/(www\.)?/, "")}
                </span>
              </a>
            )}
          </div>
        </section>

        <p className="text-center text-[11px] font-medium text-[#6A6D6B] pb-1">
          Powered by <span className="font-semibold text-[#151617]">QRNova</span> · Works on iPhone &amp; Android
        </p>
      </div>
    </main>
  );
}
