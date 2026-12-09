"use client";

export type DownloadOutcome =
  | "downloaded"
  | "shared"
  | "sheet_opened"
  | "cancelled";

export interface SaveSheetPayload {
  blob: Blob;
  blobUrl: string;
  filename: string;
  title?: string;
  isImage: boolean;
}

export const SAVE_SHEET_EVENT = "qrnova:save-sheet";

export interface DownloadEnvInfo {
  isStandalone: boolean;
  isIOS: boolean;
  isSafari: boolean;
  userActivationActive: boolean | null;
}

export function detectDownloadEnvironmentFromSignals({
  userAgent,
  platform,
  maxTouchPoints,
  navigatorStandalone,
  displayModeStandalone,
  userActivationActive,
}: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  navigatorStandalone?: boolean;
  displayModeStandalone?: boolean;
  userActivationActive?: boolean | null;
}): DownloadEnvInfo {
  const ua = userAgent || "";
  const isStandalone = Boolean(navigatorStandalone || displayModeStandalone);
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (platform === "MacIntel" && (maxTouchPoints ?? 0) > 1);
  const isSafari =
    /Safari/i.test(ua) &&
    !/Chrome|CriOS|Chromium|Edg|EdgiOS|FxiOS|OPR|OPiOS|Android/i.test(ua);

  return {
    isStandalone,
    isIOS,
    isSafari,
    userActivationActive:
      typeof userActivationActive === "boolean" ? userActivationActive : null,
  };
}

export function getDownloadEnvironment(): DownloadEnvInfo {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      isStandalone: false,
      isIOS: false,
      isSafari: false,
      userActivationActive: null,
    };
  }
  const nav = navigator as Navigator & {
    standalone?: boolean;
    userActivation?: { isActive?: boolean };
  };
  const displayModeStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;

  return detectDownloadEnvironmentFromSignals({
    userAgent: nav.userAgent || "",
    platform: nav.platform,
    maxTouchPoints: nav.maxTouchPoints,
    navigatorStandalone: Boolean(nav.standalone),
    displayModeStandalone,
    userActivationActive:
      typeof nav.userActivation?.isActive === "boolean"
        ? nav.userActivation.isActive
        : null,
  });
}

export type DownloadStrategy = "anchor_only" | "ios_share_or_sheet" | "safari_anchor_and_sheet";

/**
 * Choose a Safari/Home-Screen-safe download strategy:
 * - iOS & iOS Home Screen shortcuts cannot rely on async `<a download>`: use native Share or Save Sheet.
 * - macOS Safari standalone ("Add to Dock") or Safari with expired UserActivation needs the Save Sheet fallback.
 * - Regular browsers use a standard Blob anchor with delayed revoke.
 */
export function chooseDownloadStrategy(env: DownloadEnvInfo): DownloadStrategy {
  if (env.isIOS) {
    return "ios_share_or_sheet";
  }
  if (env.isSafari && (env.isStandalone || env.userActivationActive === false)) {
    return "safari_anchor_and_sheet";
  }
  return "anchor_only";
}

export function triggerBlobAnchorDownload(blobUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
  }, 250);
}

export async function tryShareFile(
  blob: Blob,
  filename: string,
  title?: string
): Promise<"shared" | "cancelled" | "unsupported" | "failed"> {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof File === "undefined"
  ) {
    return "unsupported";
  }

  const file = new File([blob], filename, {
    type: blob.type || "application/octet-stream",
  });

  if (typeof navigator.canShare === "function") {
    try {
      if (!navigator.canShare({ files: [file] })) {
        return "unsupported";
      }
    } catch {
      return "unsupported";
    }
  }

  try {
    await navigator.share({
      files: [file],
      title: title || filename,
    });
    return "shared";
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return "cancelled";
    }
    return "failed";
  }
}

export function dispatchSaveSheet(payload: SaveSheetPayload): boolean {
  if (typeof window === "undefined") return false;
  window.dispatchEvent(
    new CustomEvent<SaveSheetPayload>(SAVE_SHEET_EVENT, { detail: payload })
  );
  return true;
}

/**
 * Export a generated Blob safely across Chrome, Safari, iOS Safari, and Home Screen WebClips.
 */
export async function exportBlobFile({
  blob,
  filename,
  title,
}: {
  blob: Blob;
  filename: string;
  title?: string;
}): Promise<DownloadOutcome> {
  const blobUrl = URL.createObjectURL(blob);
  const env = getDownloadEnvironment();
  const strategy = chooseDownloadStrategy(env);
  const isImage = blob.type.startsWith("image/");

  const scheduleRevoke = () => {
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 60_000);
  };

  if (strategy === "ios_share_or_sheet") {
    if (env.userActivationActive !== false) {
      const shareResult = await tryShareFile(blob, filename, title);
      if (shareResult === "shared") {
        scheduleRevoke();
        return "shared";
      }
      if (shareResult === "cancelled") {
        scheduleRevoke();
        return "cancelled";
      }
    }

    dispatchSaveSheet({ blob, blobUrl, filename, title, isImage });
    return "sheet_opened";
  }

  if (strategy === "safari_anchor_and_sheet") {
    if (env.userActivationActive !== false) {
      triggerBlobAnchorDownload(blobUrl, filename);
    }
    dispatchSaveSheet({ blob, blobUrl, filename, title, isImage });
    return "sheet_opened";
  }

  triggerBlobAnchorDownload(blobUrl, filename);
  scheduleRevoke();
  return "downloaded";
}
