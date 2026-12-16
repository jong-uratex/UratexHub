import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { ExportFormat, LogoConfig } from "../types/brand";
import { EXPORT_FORMATS, URATEX_COLORS } from "./brandGuidelines";
import {
  buildSelfContainedUratexSvg,
  computeLayoutMetrics,
  formatCustomText,
  OFFICIAL_URATEX_LOGO_URL,
} from "./uratexLogoSvg";

export interface ExportResult {
  blob: Blob;
  filename: string;
  byteSize: number;
  width: number;
  height: number;
  mimeType: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawMonochromeTintedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  tintHex: string
) {
  const offscreen = document.createElement("canvas");
  offscreen.width = Math.max(1, Math.round(dw));
  offscreen.height = Math.max(1, Math.round(dh));
  const octx = offscreen.getContext("2d");
  if (!octx) {
    ctx.drawImage(img, dx, dy, dw, dh);
    return;
  }
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = tintHex;
  octx.fillRect(0, 0, offscreen.width, offscreen.height);
  ctx.drawImage(offscreen, dx, dy, dw, dh);
}

export async function renderConfigToCanvas(
  config: LogoConfig,
  targetSize: number,
  forceSolidForJpg = false
): Promise<HTMLCanvasElement> {
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly with available fonts
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas context.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const scale = targetSize / 1000;
  ctx.save();
  ctx.scale(scale, scale);

  // 1. Background fill
  let bgHex: string | null = null;
  if (config.background === "white") bgHex = "#FFFFFF";
  else if (config.background === "soft-slate") bgHex = "#F1F5F9";
  else if (config.background === "uratex-blue")
    bgHex = URATEX_COLORS.primaryBlue;
  else if (config.background === "deep-navy") bgHex = URATEX_COLORS.deepNavy;
  else if (forceSolidForJpg) bgHex = "#FFFFFF";

  if (bgHex) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 1000, 1000);
  } else {
    ctx.clearRect(0, 0, 1000, 1000);
  }

  const metrics = computeLayoutMetrics(config);
  const text = formatCustomText(config);
  const hasText = text.length > 0;
  const isDarkSurface =
    config.background === "uratex-blue" || config.background === "deep-navy";
  const isMonochrome = config.variant === "monochrome";

  const wordmarkOnlyFill = isMonochrome
    ? isDarkSurface
      ? "#FFFFFF"
      : "#0F172A"
    : isDarkSurface
    ? "#FFFFFF"
    : URATEX_COLORS.primaryBlue;

  const { x, y, width, height } = metrics.logoBox;
  const cx = x + width / 2;
  const cy = y + height / 2;

  // 2. Render Logo Mark
  if (config.customMasterDataUrl) {
    try {
      const img = await loadImage(config.customMasterDataUrl);
      const ratio = Math.min(
        width / img.naturalWidth,
        height / img.naturalHeight
      );
      const drawW = img.naturalWidth * ratio;
      const drawH = img.naturalHeight * ratio;
      const drawX = x + (width - drawW) / 2;
      const drawY = y + (height - drawH) / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    } catch {
      // Skip if custom image failed to decode
    }
  } else if (config.variant === "wordmark-only") {
    const fontSize = Math.round(height * 0.72);
    const regSize = Math.round(fontSize * 0.24);
    const regX = Math.round(cx + width * 0.435);
    const regY = Math.round(cy - fontSize * 0.24);
    const underlineColor = isMonochrome
      ? wordmarkOnlyFill
      : isDarkSurface
      ? "#FFFFFF"
      : URATEX_COLORS.heritageRed;

    ctx.fillStyle = wordmarkOnlyFill;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = `italic 800 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
    ctx.fillText("URATEX", cx, Math.round(cy + fontSize * 0.28));

    if (config.showRegisteredMark) {
      ctx.font = `700 ${regSize}px "DM Sans", Arial, sans-serif`;
      ctx.fillText("®", regX, regY);
    }

    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = underlineColor;
    drawRoundedRect(
      ctx,
      Math.round(cx - width * 0.34),
      Math.round(cy + fontSize * 0.44),
      Math.round(width * 0.68),
      8,
      4
    );
    ctx.fill();
    ctx.restore();
  } else {
    // Official Uratex Logo PNG
    const officialImg = await loadImage(OFFICIAL_URATEX_LOGO_URL);
    const ratio = Math.min(
      width / officialImg.naturalWidth,
      height / officialImg.naturalHeight
    );
    const drawW = officialImg.naturalWidth * ratio;
    const drawH = officialImg.naturalHeight * ratio;
    const drawX = x + (width - drawW) / 2;
    const drawY = y + (height - drawH) / 2;

    if (isMonochrome) {
      drawMonochromeTintedImage(
        ctx,
        officialImg,
        drawX,
        drawY,
        drawW,
        drawH,
        isDarkSurface ? "#FFFFFF" : "#0F172A"
      );
    } else {
      ctx.drawImage(officialImg, drawX, drawY, drawW, drawH);
    }

    if (config.variant === "heritage-accent") {
      ctx.fillStyle = isDarkSurface ? "#FFFFFF" : URATEX_COLORS.heritageRed;
      drawRoundedRect(ctx, Math.round(cx - 72), y + height + 18, 144, 7, 3.5);
      ctx.fill();
    }
  }

  // 3. Render Custom Brand-Compliant Text
  if (hasText && metrics.textBaselineY !== null) {
    const fontSize = Math.round(40 * config.textScale);

    if (config.textPlacement === "cobrand-lockup" && metrics.clearGapZone) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = config.textColor;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      const lineY = Math.round(
        metrics.clearGapZone.y + metrics.clearGapZone.height * 0.5
      );
      ctx.beginPath();
      ctx.moveTo(Math.round(500 - 96), lineY);
      ctx.lineTo(Math.round(500 + 96), lineY);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = config.textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 ${fontSize}px "${config.fontFamily}", "Segoe UI", Arial, sans-serif`;
    const spacing = config.textCase === "uppercase" ? 4.5 : 0.8;
    drawTextWithTracking(ctx, text, 500, metrics.textBaselineY, spacing);
  }

  ctx.restore();
  return canvas;
}

function drawTextWithTracking(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  letterSpacing: number
) {
  if (letterSpacing <= 0 || text.length <= 1) {
    ctx.fillText(text, centerX, y);
    return;
  }

  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + letterSpacing * (chars.length - 1);

  let cursorX = centerX - totalWidth / 2;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + letterSpacing;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Failed to encode ${mimeType}`));
      },
      mimeType,
      quality
    );
  });
}

async function encodeGifBlob(
  config: LogoConfig,
  size: number
): Promise<Blob> {
  const canvas = await renderConfigToCanvas(config, size, false);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to read GIF pixel buffer.");

  const { data } = ctx.getImageData(0, 0, size, size);
  const isTransparent = config.background === "transparent";

  const palette = quantize(data, 256, {
    format: isTransparent ? "rgba4444" : "rgb565",
    oneBitAlpha: isTransparent,
    clearAlpha: isTransparent,
    clearAlphaThreshold: 128,
  });

  const indexed = applyPalette(
    data,
    palette,
    isTransparent ? "rgba4444" : "rgb565"
  );

  const transparentIndex = isTransparent
    ? palette.findIndex((c) => (c[3] ?? 255) === 0)
    : -1;

  const gif = GIFEncoder();
  gif.writeFrame(indexed, size, size, {
    palette,
    transparent: transparentIndex >= 0,
    transparentIndex: transparentIndex >= 0 ? transparentIndex : 0,
    repeat: -1,
  });
  gif.finish();

  const bytes = gif.bytes();
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  return new Blob([safeCopy.buffer], { type: "image/gif" });
}

async function encodeFaviconIcoBlob(config: LogoConfig): Promise<Blob> {
  const frameSizes = [16, 32, 48, 128];
  const pngBuffers: { size: number; data: Uint8Array }[] = [];

  for (const frameSize of frameSizes) {
    const canvas = await renderConfigToCanvas(config, frameSize, false);
    const pngBlob = await canvasToBlob(canvas, "image/png");
    const buf = new Uint8Array(await pngBlob.arrayBuffer());
    pngBuffers.push({ size: frameSize, data: buf });
  }

  const count = pngBuffers.length;
  const headerSize = 6;
  const entrySize = 16;
  const totalDataSize = pngBuffers.reduce((acc, f) => acc + f.data.byteLength, 0);
  const totalBytes = headerSize + count * entrySize + totalDataSize;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, count, true);

  let offset = headerSize + count * entrySize;
  for (let i = 0; i < count; i++) {
    const frame = pngBuffers[i];
    const entryOffset = headerSize + i * entrySize;
    view.setUint8(entryOffset + 0, frame.size >= 256 ? 0 : frame.size);
    view.setUint8(entryOffset + 1, frame.size >= 256 ? 0 : frame.size);
    view.setUint8(entryOffset + 2, 0);
    view.setUint8(entryOffset + 3, 0);
    view.setUint16(entryOffset + 4, 1, true);
    view.setUint16(entryOffset + 6, 32, true);
    view.setUint32(entryOffset + 8, frame.data.byteLength, true);
    view.setUint32(entryOffset + 12, offset, true);

    out.set(frame.data, offset);
    offset += frame.data.byteLength;
  }

  return new Blob([buffer], { type: "image/x-icon" });
}

export function buildFilename(config: LogoConfig): string {
  const slug = formatCustomText(config)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const spec = EXPORT_FORMATS.find((f) => f.id === config.format);
  const ext = spec?.ext ?? config.format;
  const sizeTag =
    config.format === "ico" ? "favicon" : `${config.size}x${config.size}`;
  return slug
    ? `uratex-${config.variant}-${slug}-${sizeTag}.${ext}`
    : `uratex-${config.variant}-${sizeTag}.${ext}`;
}

export async function exportLogoAsset(config: LogoConfig): Promise<ExportResult> {
  const filename = buildFilename(config);
  const size = config.size;

  if (config.format === "svg") {
    const svgString = await buildSelfContainedUratexSvg(config, {
      outputSize: size,
    });
    const blob = new Blob([svgString], {
      type: "image/svg+xml;charset=utf-8",
    });
    return {
      blob,
      filename,
      byteSize: blob.size,
      width: size,
      height: size,
      mimeType: "image/svg+xml",
    };
  }

  if (config.format === "ico") {
    const blob = await encodeFaviconIcoBlob(config);
    return {
      blob,
      filename,
      byteSize: blob.size,
      width: 128,
      height: 128,
      mimeType: "image/x-icon",
    };
  }

  if (config.format === "gif") {
    const blob = await encodeGifBlob(config, size);
    return {
      blob,
      filename,
      byteSize: blob.size,
      width: size,
      height: size,
      mimeType: "image/gif",
    };
  }

  const forceSolid = config.format === "jpg";
  const canvas = await renderConfigToCanvas(config, size, forceSolid);
  const mimeType =
    config.format === "jpg"
      ? "image/jpeg"
      : config.format === "webp"
      ? "image/webp"
      : "image/png";

  const blob = await canvasToBlob(
    canvas,
    mimeType,
    config.format === "png" ? undefined : 0.95
  );

  return {
    blob,
    filename,
    byteSize: blob.size,
    width: size,
    height: size,
    mimeType,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
