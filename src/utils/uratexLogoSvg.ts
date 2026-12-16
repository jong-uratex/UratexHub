import { LogoConfig } from "../types/brand";
import { URATEX_COLORS } from "./brandGuidelines";

export const OFFICIAL_URATEX_LOGO_URL =
  "/assets/aistudio/Uratex-Logo-only_7881caeb.png";
export const OFFICIAL_LOGO_ASPECT = 459 / 805; // Native 805x459 aspect ratio

let cachedOfficialLogoDataUrl: string | null = null;

export async function getOfficialLogoDataUrl(): Promise<string> {
  if (cachedOfficialLogoDataUrl) return cachedOfficialLogoDataUrl;
  const response = await fetch(OFFICIAL_URATEX_LOGO_URL);
  if (!response.ok) {
    throw new Error("Failed to load official Uratex logo asset.");
  }
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to encode official logo."));
    };
    reader.onerror = () => reject(new Error("Failed to read official logo."));
    reader.readAsDataURL(blob);
  });
  cachedOfficialLogoDataUrl = dataUrl;
  return dataUrl;
}

export interface ArtboardLayoutMetrics {
  viewBoxSize: number;
  safeInset: number;
  logoBox: { x: number; y: number; width: number; height: number };
  textBaselineY: number | null;
  clearGapZone: { y: number; height: number } | null;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatCustomText(config: LogoConfig): string {
  const trimmed = config.customText.trim().slice(0, 48);
  if (!trimmed) return "";
  return config.textCase === "uppercase"
    ? trimmed.toUpperCase()
    : toTitleCase(trimmed);
}

export function computeLayoutMetrics(config: LogoConfig): ArtboardLayoutMetrics {
  const S = 1000;
  const safeInset = Math.round(
    S * Math.max(0.08, Math.min(0.18, config.safeMarginRatio))
  );
  const usable = S - safeInset * 2;
  const text = formatCustomText(config);
  const hasText = text.length > 0;

  const isWordmarkOnly =
    !config.customMasterDataUrl && config.variant === "wordmark-only";
  const baseLogoWidth = Math.min(usable, isWordmarkOnly ? 740 : 780);
  const baseLogoAspect = isWordmarkOnly ? 0.25 : OFFICIAL_LOGO_ASPECT;

  if (!hasText) {
    const width = baseLogoWidth;
    const height = Math.round(width * baseLogoAspect);
    return {
      viewBoxSize: S,
      safeInset,
      logoBox: {
        x: Math.round((S - width) / 2),
        y: Math.round((S - height) / 2),
        width,
        height,
      },
      textBaselineY: null,
      clearGapZone: null,
    };
  }

  const width = Math.round(baseLogoWidth * 0.9);
  const height = Math.round(width * baseLogoAspect);
  const clearGap = config.textPlacement === "cobrand-lockup" ? 86 : 64;
  const textFontSize = Math.round(40 * config.textScale);
  const totalHeight = height + clearGap + textFontSize;
  const startY = Math.round((S - totalHeight) / 2);

  if (config.textPlacement === "top-kicker") {
    const textBaselineY = startY + Math.round(textFontSize * 0.85);
    const logoY = startY + textFontSize + clearGap;
    return {
      viewBoxSize: S,
      safeInset,
      logoBox: {
        x: Math.round((S - width) / 2),
        y: logoY,
        width,
        height,
      },
      textBaselineY,
      clearGapZone: {
        y: startY + textFontSize,
        height: clearGap,
      },
    };
  }

  const logoY = startY;
  const textBaselineY =
    logoY + height + clearGap + Math.round(textFontSize * 0.78);
  return {
    viewBoxSize: S,
    safeInset,
    logoBox: {
      x: Math.round((S - width) / 2),
      y: logoY,
      width,
      height,
    },
    textBaselineY,
    clearGapZone: {
      y: logoY + height,
      height: clearGap,
    },
  };
}

export function buildUratexSvg(
  config: LogoConfig,
  options?: {
    outputSize?: number;
    forceSolidForJpg?: boolean;
    embeddedOfficialLogoDataUrl?: string;
  }
): string {
  const S = 1000;
  const outputSize = options?.outputSize ?? config.size;
  const metrics = computeLayoutMetrics(config);
  const text = formatCustomText(config);
  const hasText = text.length > 0;

  const isDarkSurface =
    config.background === "uratex-blue" || config.background === "deep-navy";

  let bgHex: string | null = null;
  if (config.background === "white") bgHex = "#FFFFFF";
  else if (config.background === "soft-slate") bgHex = "#F1F5F9";
  else if (config.background === "uratex-blue")
    bgHex = URATEX_COLORS.primaryBlue;
  else if (config.background === "deep-navy") bgHex = URATEX_COLORS.deepNavy;
  else if (options?.forceSolidForJpg) bgHex = "#FFFFFF";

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

  const officialHref =
    options?.embeddedOfficialLogoDataUrl ?? OFFICIAL_URATEX_LOGO_URL;

  let defsMarkup = "";
  let logoMarkup = "";

  if (config.customMasterDataUrl) {
    logoMarkup = `
      <image
        href="${escapeXml(config.customMasterDataUrl)}"
        x="${x}"
        y="${y}"
        width="${width}"
        height="${height}"
        preserveAspectRatio="xMidYMid meet"
      />
    `;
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

    logoMarkup = `
      <g>
        <text
          x="${cx}"
          y="${Math.round(cy + fontSize * 0.28)}"
          text-anchor="middle"
          fill="${wordmarkOnlyFill}"
          font-family="'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif"
          font-weight="800"
          font-style="italic"
          font-size="${fontSize}"
          letter-spacing="-4"
        >URATEX</text>
        ${
          config.showRegisteredMark
            ? `<text
                x="${regX}"
                y="${regY}"
                text-anchor="middle"
                fill="${wordmarkOnlyFill}"
                font-family="'DM Sans', Arial, sans-serif"
                font-weight="700"
                font-size="${regSize}"
              >&#174;</text>`
            : ""
        }
        <rect
          x="${Math.round(cx - width * 0.34)}"
          y="${Math.round(cy + fontSize * 0.44)}"
          width="${Math.round(width * 0.68)}"
          height="8"
          rx="4"
          fill="${underlineColor}"
          opacity="0.92"
        />
      </g>
    `;
  } else {
    // Official Uratex Logo (primary-oval, heritage-accent, or monochrome)
    if (isMonochrome) {
      const monoColor = isDarkSurface ? "#FFFFFF" : "#0F172A";
      defsMarkup = `
        <defs>
          <filter id="uratex-mono-filter" color-interpolation-filters="sRGB">
            <feFlood flood-color="${monoColor}" result="flood" />
            <feComposite in="flood" in2="SourceAlpha" operator="in" />
          </filter>
        </defs>
      `;
    }

    const heritageRule =
      config.variant === "heritage-accent"
        ? `<rect
            x="${Math.round(cx - 72)}"
            y="${y + height + 18}"
            width="144"
            height="7"
            rx="3.5"
            fill="${isDarkSurface ? "#FFFFFF" : URATEX_COLORS.heritageRed}"
          />`
        : "";

    logoMarkup = `
      <g>
        <image
          href="${escapeXml(officialHref)}"
          x="${x}"
          y="${y}"
          width="${width}"
          height="${height}"
          preserveAspectRatio="xMidYMid meet"
          ${isMonochrome ? 'filter="url(#uratex-mono-filter)"' : ""}
        />
        ${heritageRule}
      </g>
    `;
  }

  let textMarkup = "";
  if (hasText && metrics.textBaselineY !== null) {
    const fontSize = Math.round(40 * config.textScale);
    const letterSpacing = config.textCase === "uppercase" ? 4.5 : 0.8;

    const dividerLine =
      config.textPlacement === "cobrand-lockup" && metrics.clearGapZone
        ? `<line
            x1="${Math.round(S / 2 - 96)}"
            y1="${Math.round(
              metrics.clearGapZone.y + metrics.clearGapZone.height * 0.5
            )}"
            x2="${Math.round(S / 2 + 96)}"
            y2="${Math.round(
              metrics.clearGapZone.y + metrics.clearGapZone.height * 0.5
            )}"
            stroke="${escapeXml(config.textColor)}"
            stroke-width="3"
            stroke-linecap="round"
            opacity="0.55"
          />`
        : "";

    textMarkup = `
      ${dividerLine}
      <text
        x="500"
        y="${metrics.textBaselineY}"
        text-anchor="middle"
        fill="${escapeXml(config.textColor)}"
        font-family="'${escapeXml(
          config.fontFamily
        )}', 'Segoe UI', Arial, sans-serif"
        font-weight="700"
        font-size="${fontSize}"
        letter-spacing="${letterSpacing}"
      >${escapeXml(text)}</text>
    `;
  }

  const backgroundRect = bgHex
    ? `<rect x="0" y="0" width="${S}" height="${S}" fill="${bgHex}" />`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outputSize}" height="${outputSize}" viewBox="0 0 ${S} ${S}" role="img" aria-label="Uratex Brand Logo">
  <title>Uratex Brand Logo</title>
  ${defsMarkup}
  ${backgroundRect}
  ${logoMarkup}
  ${textMarkup}
</svg>`;
}

export async function buildSelfContainedUratexSvg(
  config: LogoConfig,
  options?: { outputSize?: number; forceSolidForJpg?: boolean }
): Promise<string> {
  const embeddedOfficialLogoDataUrl =
    !config.customMasterDataUrl && config.variant !== "wordmark-only"
      ? await getOfficialLogoDataUrl()
      : undefined;

  return buildUratexSvg(config, {
    ...options,
    embeddedOfficialLogoDataUrl,
  });
}
