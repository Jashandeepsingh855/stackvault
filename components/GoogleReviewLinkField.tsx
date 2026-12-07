"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Sparkles,
} from "lucide-react";
import { normalizeDestinationUrl } from "@/lib/cards";
import {
  extractCandidateUrlFromInput,
  extractPlaceIdFromUrl,
  shouldAutoResolveReviewLink,
  type ReviewLinkResolution,
} from "@/lib/review-link";
import { useToast } from "./ToastProvider";

interface GoogleReviewLinkFieldProps {
  id?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  required?: boolean;
  compact?: boolean;
}

type BadgeState =
  | { kind: "none" }
  | { kind: "ready" }
  | { kind: "warning"; message: string };

export function GoogleReviewLinkField({
  id = "dest-url",
  value,
  onChange,
  required = true,
  compact = false,
}: GoogleReviewLinkFieldProps) {
  const { showToast } = useToast();
  const [converting, setConverting] = useState(false);
  const [badge, setBadge] = useState<BadgeState>(() =>
    extractPlaceIdFromUrl(value) ? { kind: "ready" } : { kind: "none" }
  );
  const [copied, setCopied] = useState(false);

  const extractedCandidate = extractCandidateUrlFromInput(value);
  const safeHref = normalizeDestinationUrl(extractedCandidate);
  const hasDirectPlaceId = Boolean(extractPlaceIdFromUrl(extractedCandidate));

  async function handleConvert(rawOverride?: string) {
    const candidate = extractCandidateUrlFromInput(rawOverride ?? value);
    if (!candidate) {
      showToast("Paste a Google Maps business URL first.", "error");
      return;
    }

    if (candidate !== value) {
      onChange(candidate);
    }

    setConverting(true);
    try {
      const res = await fetch("/api/resolve-review-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: candidate }),
      });

      const data = (await res.json().catch(() => null)) as
        | (ReviewLinkResolution & { error?: string })
        | null;

      if (!res.ok || !data) {
        const msg =
          data?.error || "Could not resolve link. Check the URL and try again.";
        setBadge({ kind: "warning", message: msg });
        showToast(msg, "error");
        return;
      }

      if (data.reviewUrl) {
        onChange(data.reviewUrl);
      }

      if (data.type === "writereview") {
        setBadge({ kind: "ready" });
        showToast("Converted to direct Google Review link.");
      } else if (data.type === "cid") {
        setBadge({
          kind: "warning",
          message: "CID fallback used (direct ChIJ Place ID not found).",
        });
        showToast("Converted to Maps CID link.");
      } else {
        setBadge({
          kind: "warning",
          message:
            data.message ||
            "Could not extract Place ID automatically; kept original Maps link.",
        });
      }
    } catch {
      const msg = "Network error while converting link.";
      setBadge({ kind: "warning", message: msg });
      showToast(msg, "error");
    } finally {
      setConverting(false);
    }
  }

  async function handleCopy() {
    const clean = safeHref ?? value.trim();
    if (!clean) {
      showToast("Enter a Google Maps or Review link first.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(clean);
      setCopied(true);
      showToast("Review link copied.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("Could not copy URL automatically.", "error");
    }
  }

  return (
    <div className="space-y-2">
      {/* URL Input + Explicit Convert Button */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          {!compact && (
            <Globe
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
              aria-hidden="true"
            />
          )}
          <input
            id={id}
            type="url"
            required={required}
            value={value}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              const candidate = extractCandidateUrlFromInput(pasted);
              if (!candidate) return;
              if (candidate !== pasted.trim()) {
                e.preventDefault();
                onChange(candidate);
              }
              if (
                shouldAutoResolveReviewLink(candidate) &&
                !extractPlaceIdFromUrl(candidate) &&
                !converting
              ) {
                void handleConvert(candidate);
              }
            }}
            onChange={(e) => {
              const next = e.target.value;
              onChange(next);
              if (!next.trim()) {
                setBadge({ kind: "none" });
              } else if (extractPlaceIdFromUrl(next)) {
                setBadge({ kind: "ready" });
              } else if (badge.kind !== "none") {
                setBadge({ kind: "none" });
              }
            }}
            placeholder="https://maps.app.goo.gl/... or Google Maps URL"
            className={`w-full ${
              compact ? "px-3.5 py-2 rounded-xl" : "pl-9 pr-3 py-2.5 rounded-2xl"
            } font-mono text-xs text-[#151617] bg-[#F4F5F4] border border-[#E6E8E7] focus:bg-white focus:border-[#151617] focus:outline-none transition-colors`}
          />
        </div>

        <button
          type="button"
          disabled={converting || !value.trim()}
          onClick={() => void handleConvert()}
          className={`tr-btn-press inline-flex items-center justify-center gap-1.5 ${
            compact ? "px-3.5 py-2" : "px-4 py-2.5 sm:py-2"
          } rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-55 text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0`}
        >
          {converting ? (
            <>
              <Loader2
                className="w-3.5 h-3.5 text-[#F5E0C0] animate-spin"
                aria-hidden="true"
              />
              <span>Converting...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5 text-[#F5E0C0]" aria-hidden="true" />
              <span>Convert</span>
            </>
          )}
        </button>
      </div>

      {/* Status Badge + Test Link Anchor + Subtle Copy Action */}
      {(hasDirectPlaceId || badge.kind !== "none" || safeHref) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="min-w-0">
            {(hasDirectPlaceId || badge.kind === "ready") && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#212224] text-[#F5E0C0] text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Direct Review Link Ready</span>
              </span>
            )}
            {!hasDirectPlaceId && badge.kind === "warning" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5E0C0]/80 border border-[#ECD0A6] text-[#151617] text-[11px] font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
                <span>{badge.message}</span>
              </span>
            )}
          </div>

          {safeHref && (
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <button
                type="button"
                onClick={() => void handleCopy()}
                aria-label="Copy review link"
                className="tr-btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F5F4] hover:bg-[#EAECEB] border border-[#E6E8E7] text-[#151617] text-[11px] font-semibold cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#6A6D6B]" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="tr-btn-press inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white hover:bg-[#F4F5F4] border border-[#E6E8E7] text-[#151617] text-[11px] font-semibold whitespace-nowrap"
              >
                <span>Test Link</span>
                <ExternalLink className="w-3 h-3 text-[#6A6D6B]" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
