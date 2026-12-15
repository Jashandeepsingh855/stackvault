"use client";

import { useRef, useState, type DragEvent } from "react";
import { UploadCloud, Trash2, ImageIcon, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { toCanonicalMediaReference } from "@/lib/media";
import { useToast } from "./ToastProvider";

interface LogoUploaderProps {
  value: string | null;
  onChange: (url: string | null) => void;
  userId: string;
  tone?: "light" | "dark";
}

const MAX_BYTES = 5 * 1024 * 1024;
const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export function LogoUploader({
  value,
  onChange,
  userId,
  tone = "light",
}: LogoUploaderProps) {
  const isDark = tone === "dark";
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { showToast } = useToast();

  async function handleFile(file: File) {
    const safeExt = MIME_TO_EXT[file.type];
    if (!safeExt) {
      showToast("Please upload a PNG, JPG, or WebP logo.", "error");
      return;
    }
    if (file.size > MAX_BYTES) {
      showToast("Logo must be smaller than 5 MB.", "error");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
      const path = `${userId}/${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("business-logos")
        .upload(path, file, {
          contentType: file.type,
          cacheControl: "3600",
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from("business-logos")
        .getPublicUrl(path);

      onChange(toCanonicalMediaReference(data.publicUrl) ?? data.publicUrl);
      showToast("Business logo uploaded to cloud storage.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to upload logo.";
      showToast(msg, "error");
    } finally {
      setUploading(false);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
          e.target.value = "";
        }}
      />

      {value ? (
        <div
          className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${
            isDark
              ? "bg-[#111214] border-white/12"
              : "bg-[#F4F5F4] border-[#E6E8E7]"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 p-1.5 rounded-2xl border flex items-center justify-center shrink-0 overflow-hidden ${
                isDark
                  ? "bg-[#1C1D20] border-white/12"
                  : "bg-white border-[#E6E8E7]"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={value}
                alt="Uploaded business logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p
                className={`text-sm font-bold truncate ${
                  isDark ? "text-white" : "text-[#151617]"
                }`}
              >
                Logo Ready
              </p>
              <p
                className={`text-xs truncate ${
                  isDark ? "text-[#9A9D9B]" : "text-[#6A6D6B]"
                }`}
              >
                Stored permanently in Supabase Storage
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className={`tr-btn-press px-3.5 py-2 rounded-full border text-xs font-semibold cursor-pointer ${
                isDark
                  ? "bg-[#1C1D20] border-white/12 text-white hover:bg-[#25272B]"
                  : "bg-white border-[#E6E8E7] text-[#151617] hover:bg-[#EAECEB]"
              }`}
            >
              {uploading ? "Uploading..." : "Change"}
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => onChange(null)}
              className={`tr-btn-press px-3.5 py-2 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                isDark
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20"
                  : "bg-white border-rose-200 text-[#DC2626] hover:bg-rose-50"
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`rounded-2xl border border-dashed p-5 text-center cursor-pointer transition-colors ${
            isDark
              ? dragging
                ? "border-[#F5E0C0] bg-[#F5E0C0]/10"
                : "border-white/20 bg-[#111214] hover:border-[#F5E0C0]/50 hover:bg-[#1C1D20]"
              : dragging
              ? "border-[#151617] bg-[#F5E0C0]/60"
              : "border-[#C7CAC8] bg-[#F4F5F4] hover:border-[#151617]/50 hover:bg-[#EAECEB]/60"
          }`}
        >
          <div className="flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-full bg-[#F5E0C0] flex items-center justify-center text-[#151617]">
              {uploading ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <UploadCloud className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <p
              className={`text-sm font-semibold ${
                isDark ? "text-white" : "text-[#151617]"
              }`}
            >
              {uploading
                ? "Uploading logo to cloud..."
                : "Tap to upload logo, or drag and drop"}
            </p>
            <p
              className={`text-xs inline-flex items-center gap-1 flex-wrap justify-center ${
                isDark ? "text-[#9A9D9B]" : "text-[#6A6D6B]"
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>PNG, JPG, or WebP · Max 5 MB</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
