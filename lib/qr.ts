"use client";

import type { Options } from "qr-code-styling";
import { exportBlobFile, type DownloadOutcome } from "./file-download";
import type { QrColorMode, QrCornerStyle, QrDotStyle, QrLogoBadgeShape } from "./types";

export interface QrStyleConfig {
  url: string;
  qrColor: string;
  colorMode?: QrColorMode;
  gradientColor?: string;
  dotStyle?: QrDotStyle;
  cornerStyle?: QrCornerStyle;
  logoUrl?: string | null;
  logoBadgeShape?: QrLogoBadgeShape;
}

export interface QrExportOptions extends QrStyleConfig {
  labelText?: string | null;
  subtitleText?: string | null;
  slug: string;
}

const badgeCache = new Map<string, string>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(src)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function loadImageCorsSafe(src: string): Promise<HTMLImageElement> {
  try {
    return await loadImage(src);
  } catch {
    if (!/^https?:/i.test(src)) throw new Error("Failed to load image.");
    const res = await fetch(src, { mode: "cors" });
    if (!res.ok) throw new Error("Failed to fetch logo image.");
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      return await loadImage(objUrl);
    } finally {
      setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
    }
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to encode QR PNG image."));
    }, "image/png");
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Renders the logo inside a clean white circular or rounded badge with padding
 * so dark/square logos never look cramped inside the QR center.
 */
export async function createBadgedLogoDataUrl(
  logoUrl: string,
  shape: QrLogoBadgeShape = "rounded"
): Promise<string | null> {
  const key = `${shape}:${logoUrl}`;
  const cached = badgeCache.get(key);
  if (cached) return cached;

  try {
    const img = await loadImageCorsSafe(logoUrl);
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const inset = 8;
    const badgeSize = size - inset * 2;
    const radius = shape === "circle" ? badgeSize / 2 : 44;

    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, inset, inset, badgeSize, badgeSize, radius);
    ctx.fill();

    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, inset, inset, badgeSize, badgeSize, radius);
    ctx.stroke();

    ctx.save();
    drawRoundedRect(ctx, inset + 4, inset + 4, badgeSize - 8, badgeSize - 8, Math.max(0, radius - 4));
    ctx.clip();

    const padding = shape === "circle" ? 38 : 30;
    const maxDraw = badgeSize - padding * 2;
    const naturalW = img.naturalWidth || img.width || maxDraw;
    const naturalH = img.naturalHeight || img.height || maxDraw;
    const scale = Math.min(maxDraw / naturalW, maxDraw / naturalH);
    const drawW = naturalW * scale;
    const drawH = naturalH * scale;
    const drawX = (size - drawW) / 2;
    const drawY = (size - drawH) / 2;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();

    const dataUrl = canvas.toDataURL("image/png");
    badgeCache.set(key, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

export function buildQrStylingOptions({
  url,
  qrColor,
  colorMode = "solid",
  gradientColor = "#2563EB",
  dotStyle = "rounded",
  cornerStyle = "extra-rounded",
  size,
  type,
  margin,
  embeddedLogo,
}: QrStyleConfig & {
  size: number;
  type: "svg" | "canvas";
  margin: number;
  embeddedLogo?: string | null;
}): Options {
  const primary = qrColor || "#0F172A";
  const secondary = gradientColor || "#2563EB";
  const useGradient = colorMode === "gradient";

  const gradient = useGradient
    ? {
        type: "linear" as const,
        rotation: Math.PI / 4,
        colorStops: [
          { offset: 0, color: primary },
          { offset: 1, color: secondary },
        ],
      }
    : undefined;

  return {
    width: size,
    height: size,
    type,
    data: url || "https://qrnova.app",
    margin,
    qrOptions: {
      errorCorrectionLevel: "H",
    },
    image: embeddedLogo || undefined,
    imageOptions: {
      hideBackgroundDots: true,
      imageSize: 0.26,
      margin: size < 300 ? 4 : 10,
      crossOrigin: "anonymous",
    },
    dotsOptions: {
      type: dotStyle,
      color: useGradient ? undefined : primary,
      gradient,
    },
    cornersSquareOptions: {
      type: cornerStyle,
      color: primary,
    },
    cornersDotOptions: {
      type: cornerStyle === "square" ? "square" : "dot",
      color: useGradient ? secondary : primary,
    },
    backgroundOptions: {
      color: "#FFFFFF",
    },
  };
}

/**
 * Exports a crisp 1000x1200px print-ready PNG using qr-code-styling (ECC H),
 * hideBackgroundDots: true, badged center logo, and bottom business label.
 */
export async function downloadPrintReadyQrPng({
  url,
  qrColor,
  colorMode = "solid",
  gradientColor = "#2563EB",
  dotStyle = "rounded",
  cornerStyle = "extra-rounded",
  logoUrl,
  logoBadgeShape = "rounded",
  labelText,
  subtitleText,
  slug,
}: QrExportOptions): Promise<DownloadOutcome> {
  const { default: QRCodeStyling } = await import("qr-code-styling");

  const embeddedLogo = logoUrl
    ? await createBadgedLogoDataUrl(logoUrl, logoBadgeShape)
    : null;

  const qrSize = 840;
  const qr = new QRCodeStyling(
    buildQrStylingOptions({
      url,
      qrColor,
      colorMode,
      gradientColor,
      dotStyle,
      cornerStyle,
      size: qrSize,
      type: "canvas",
      margin: 12,
      embeddedLogo,
    })
  );

  const rawBlob = await qr.getRawData("png");
  if (!rawBlob) {
    throw new Error("Failed to generate QR image data.");
  }

  const blob =
    rawBlob instanceof Blob
      ? rawBlob
      : new Blob([new Uint8Array(rawBlob)], { type: "image/png" });
  const qrObjectUrl = URL.createObjectURL(blob);

  let pngBlob: Blob;
  try {
    const qrImg = await loadImage(qrObjectUrl);

    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");

    // Crisp white PVC card print background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle outer border for print bleed alignment
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 20, 20, 960, 1160, 36);
    ctx.stroke();

    // Draw QR matrix centered horizontally
    const qrX = (canvas.width - qrSize) / 2;
    const qrY = 64;
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

    // Bottom business label printed neatly underneath
    const finalLabel = (labelText || "").trim();
    if (finalLabel) {
      ctx.fillStyle = "#0F172A";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      let fontSize = 46;
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      while (ctx.measureText(finalLabel).width > 860 && fontSize > 26) {
        fontSize -= 2;
        ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      }
      ctx.fillText(finalLabel, canvas.width / 2, 1005);
    }

    // Subtle footer instruction
    ctx.fillStyle = "#64748B";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 24px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(
      (subtitleText || "TAP NFC OR SCAN QR TO REVIEW").trim().toUpperCase(),
      canvas.width / 2,
      1085
    );

    pngBlob = await canvasToPngBlob(canvas);
  } finally {
    URL.revokeObjectURL(qrObjectUrl);
  }

  return exportBlobFile({
    blob: pngBlob,
    filename: `${slug || "qrnova"}-print-qr.png`,
    title: finalQrTitle(labelText, slug),
  });
}

function finalQrTitle(labelText?: string | null, slug?: string): string {
  const trimmed = (labelText || "").trim();
  return trimmed ? `${trimmed} QR Code` : `${slug || "QRNova"} QR Code`;
}

/**
 * Exports a crisp vector SVG QR code using qr-code-styling (ECC H)
 * with embedded badged logo support.
 */
export async function downloadPrintReadyQrSvg({
  url,
  qrColor,
  colorMode = "solid",
  gradientColor = "#2563EB",
  dotStyle = "rounded",
  cornerStyle = "extra-rounded",
  logoUrl,
  logoBadgeShape = "rounded",
  labelText,
  slug,
}: QrExportOptions): Promise<DownloadOutcome> {
  const { default: QRCodeStyling } = await import("qr-code-styling");

  const embeddedLogo = logoUrl
    ? await createBadgedLogoDataUrl(logoUrl, logoBadgeShape)
    : null;

  const qr = new QRCodeStyling(
    buildQrStylingOptions({
      url,
      qrColor,
      colorMode,
      gradientColor,
      dotStyle,
      cornerStyle,
      size: 1000,
      type: "svg",
      margin: 24,
      embeddedLogo,
    })
  );

  const rawBlob = await qr.getRawData("svg");
  if (!rawBlob) {
    throw new Error("Failed to generate SVG QR data.");
  }

  const blob =
    rawBlob instanceof Blob
      ? rawBlob
      : new Blob([new Uint8Array(rawBlob)], { type: "image/svg+xml" });

  return exportBlobFile({
    blob,
    filename: `${slug || "qrnova"}-qr.svg`,
    title: finalQrTitle(labelText, slug),
  });
}
