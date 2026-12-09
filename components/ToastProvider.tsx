"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  CheckCircle2,
  AlertCircle,
  X,
  Download,
  Share2,
  Copy,
  FileDown,
} from "lucide-react";
import {
  SAVE_SHEET_EVENT,
  tryShareFile,
  type SaveSheetPayload,
} from "@/lib/file-download";

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [saveSheet, setSaveSheet] = useState<SaveSheetPayload | null>(null);
  const [sharing, setSharing] = useState(false);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => dismiss(id), 3200);
    },
    [dismiss]
  );

  const closeSaveSheet = useCallback(() => {
    setSaveSheet((current) => {
      if (current?.blobUrl) {
        setTimeout(() => URL.revokeObjectURL(current.blobUrl), 500);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    function handleSaveSheetEvent(e: Event) {
      const custom = e as CustomEvent<SaveSheetPayload>;
      if (!custom.detail) return;
      setSaveSheet((prev) => {
        if (prev?.blobUrl && prev.blobUrl !== custom.detail.blobUrl) {
          setTimeout(() => URL.revokeObjectURL(prev.blobUrl), 500);
        }
        return custom.detail;
      });
    }

    window.addEventListener(SAVE_SHEET_EVENT, handleSaveSheetEvent);
    return () => {
      window.removeEventListener(SAVE_SHEET_EVENT, handleSaveSheetEvent);
    };
  }, []);

  async function handleShareFromSheet() {
    if (!saveSheet || sharing) return;
    setSharing(true);
    try {
      const res = await tryShareFile(
        saveSheet.blob,
        saveSheet.filename,
        saveSheet.title
      );
      if (res === "shared") {
        showToast("Shared / saved successfully.");
        closeSaveSheet();
      } else if (res === "unsupported" || res === "failed") {
        showToast(
          "Use Download File or press & hold the QR image to Save to Photos.",
          "info"
        );
      }
    } finally {
      setSharing(false);
    }
  }

  async function handleCopyImage() {
    if (!saveSheet || !saveSheet.isImage || saveSheet.blob.type !== "image/png") {
      return;
    }
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard?.write ||
        typeof ClipboardItem === "undefined"
      ) {
        showToast("Image copy is unavailable on this browser.", "info");
        return;
      }
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": saveSheet.blob }),
      ]);
      showToast("QR image copied to clipboard.");
    } catch {
      showToast("Could not copy image. Tap Save / Share Image instead.", "info");
    }
  }

  const canTryShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      {saveSheet && (
        <div
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-3 sm:p-6 bg-[#151617]/55 backdrop-blur-xs print:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSaveSheet();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Save exported file"
            data-lenis-prevent
            className="w-full max-w-md bg-white rounded-[28px] border border-[#E6E8E7] shadow-[0_24px_60px_-20px_rgba(21,22,23,0.38)] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E6E8E7] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-heading text-base font-bold text-[#151617] truncate">
                  {saveSheet.title || "Save QR Code"}
                </h2>
                <p className="font-mono text-[11px] text-[#6A6D6B] truncate">
                  {saveSheet.filename}
                </p>
              </div>
              <button
                type="button"
                onClick={closeSaveSheet}
                aria-label="Close save sheet"
                className="w-8 h-8 rounded-full border border-[#E6E8E7] flex items-center justify-center text-[#6A6D6B] hover:text-[#151617] hover:bg-[#F4F5F4] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {saveSheet.isImage ? (
                <div className="rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] p-4 flex flex-col items-center justify-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={saveSheet.blobUrl}
                    alt={saveSheet.filename}
                    className="max-h-[260px] w-auto object-contain rounded-xl bg-white shadow-xs"
                  />
                  <p className="text-[11px] text-[#6A6D6B] text-center">
                    On iPhone/iPad: tap <strong>Save / Share Image</strong> →{" "}
                    <strong>Save Image</strong>, or press &amp; hold the QR above.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] p-5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#212224] text-[#F5E0C0] flex items-center justify-center shrink-0">
                    <FileDown className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#151617] truncate">
                      {saveSheet.filename}
                    </p>
                    <p className="text-[11px] text-[#6A6D6B]">
                      Tap below to save or share this file on your device.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                {canTryShare && (
                  <button
                    type="button"
                    disabled={sharing}
                    onClick={() => void handleShareFromSheet()}
                    className="tr-btn-press w-full py-3 px-4 rounded-full bg-[#212224] hover:bg-[#151617] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#F5E0C0]" />
                    <span>Save / Share Image</span>
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <a
                    href={saveSheet.blobUrl}
                    download={saveSheet.filename}
                    className="tr-btn-press flex-1 py-2.5 px-4 rounded-full border border-[#E6E8E7] bg-[#F4F5F4] hover:bg-[#EAECEB] text-[#151617] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File</span>
                  </a>

                  {saveSheet.isImage && saveSheet.blob.type === "image/png" && (
                    <button
                      type="button"
                      onClick={() => void handleCopyImage()}
                      className="tr-btn-press py-2.5 px-4 rounded-full border border-[#E6E8E7] bg-white hover:bg-[#F4F5F4] text-[#151617] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 print:hidden"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-[#E6E8E7] bg-white px-4 py-3 shadow-[0_14px_34px_-12px_rgba(21,22,23,0.22)] text-sm text-[#151617]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.type === "error" ? (
                <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0" />
              )}
              <span className="font-medium truncate">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#6A6D6B] hover:text-[#151617] p-1 rounded-full hover:bg-[#F4F5F4] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
