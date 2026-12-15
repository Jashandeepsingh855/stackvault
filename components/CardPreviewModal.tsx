"use client";

import { useEffect } from "react";
import { Copy, Download, ExternalLink, Loader2, X } from "lucide-react";
import type { Card } from "@/lib/types";
import { describeCardDestination } from "@/lib/qr-modes";
import { QrCodePreview } from "./QrCodePreview";

interface CardPreviewModalProps {
  card: Card;
  displayHost: string;
  qrPayload: string;
  downloading: boolean;
  onClose: () => void;
  onCopyLink: (card: Card) => void;
  onDownloadQr: (card: Card) => void;
}

export function CardPreviewModal({
  card,
  displayHost,
  qrPayload,
  downloading,
  onClose,
  onCopyLink,
  onDownloadQr,
}: CardPreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const info = describeCardDestination(card.destination_url);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-preview-modal-title"
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#151617]/45 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm bg-[#F4F5F4] rounded-[30px] border border-white shadow-[0_24px_60px_-20px_rgba(21,22,23,0.32)] overflow-hidden">
        <div className="px-5 py-4 bg-white border-b border-[#E6E8E7] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="qr-preview-modal-title"
              className="font-heading text-base font-bold text-[#151617] truncate"
            >
              {card.business_name}
            </h2>
            <p className="font-mono text-xs text-[#6A6D6B] truncate">
              {displayHost}/{card.slug}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR preview"
            className="w-9 h-9 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center gap-4">
          <div className="p-4 rounded-[24px] bg-white border border-[#E6E8E7] shadow-xs">
            <QrCodePreview
              url={qrPayload}
              color={card.qr_color || "#151617"}
              logoUrl={card.logo_url}
              size={215}
            />
          </div>

          <div className="space-y-1 w-full">
            <p className="font-heading text-sm font-bold text-[#151617] truncate">
              {card.qr_label || `Review ${card.business_name}`}
            </p>
            {info.isHttpLink ? (
              <a
                href={card.destination_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 font-mono text-xs text-[#6A6D6B] hover:text-[#151617] hover:underline max-w-full"
              >
                <span className="truncate">{info.displayUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <p className="font-mono text-xs text-[#6A6D6B] truncate">
                {info.modeLabel} · {info.displayUrl}
              </p>
            )}
          </div>

          <div className="w-full flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onCopyLink(card)}
              className="tr-btn-press flex-1 py-2.5 px-3 rounded-full bg-white hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy Link</span>
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => onDownloadQr(card)}
              className="tr-btn-press flex-1 py-2.5 px-3 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
