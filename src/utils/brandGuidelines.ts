import {
  ApprovedFontFamily,
  BrandComplianceReport,
  CanvasBackground,
  ExportFormat,
  GuidelineCheck,
  LogoConfig,
  LogoVariant,
  PdfGuidelineProfile,
  TextCaseStyle,
  TextPlacement,
  TextSwatch,
} from "../types/brand";

export const URATEX_COLORS = {
  primaryBlue: "#004A99",
  royalBlue: "#003370",
  skyTint: "#EBF3FC",
  heritageRed: "#B91C1C",
  white: "#FFFFFF",
  deepNavy: "#0F172A",
  slateInk: "#334155",
  softSlate: "#F1F5F9",
} as const;

export interface FormatSpec {
  id: ExportFormat;
  label: string;
  ext: string;
  mime: string;
  supportsTransparency: boolean;
  summary: string;
  recommendedSize: number;
}

export const EXPORT_FORMATS: FormatSpec[] = [
  {
    id: "png",
    label: "PNG",
    ext: "png",
    mime: "image/png",
    supportsTransparency: true,
    summary: "Lossless raster with transparent background support",
    recommendedSize: 1024,
  },
  {
    id: "svg",
    label: "SVG",
    ext: "svg",
    mime: "image/svg+xml",
    supportsTransparency: true,
    summary: "Infinite crisp vector artwork in 1:1 viewBox",
    recommendedSize: 512,
  },
  {
    id: "jpg",
    label: "JPG",
    ext: "jpg",
    mime: "image/jpeg",
    supportsTransparency: false,
    summary: "Compressed web & print raster on solid backdrop",
    recommendedSize: 1024,
  },
  {
    id: "webp",
    label: "WEBP",
    ext: "webp",
    mime: "image/webp",
    supportsTransparency: true,
    summary: "Modern lightweight web asset with alpha channel",
    recommendedSize: 512,
  },
  {
    id: "gif",
    label: "GIF",
    ext: "gif",
    mime: "image/gif",
    supportsTransparency: true,
    summary: "Universal GIF89a graphic for email & legacy web",
    recommendedSize: 512,
  },
  {
    id: "ico",
    label: "Favicon",
    ext: "ico",
    mime: "image/x-icon",
    supportsTransparency: true,
    summary: "Multi-resolution ICO bundle (16, 32, 48, 128 px)",
    recommendedSize: 64,
  },
];

export function getFormatLabel(format: ExportFormat): string {
  return (
    EXPORT_FORMATS.find((f) => f.id === format)?.label ?? format.toUpperCase()
  );
}

export const SQUARE_SIZE_PRESETS = [
  { size: 64, label: "64 × 64", useCase: "Favicon" },
  { size: 128, label: "128 × 128", useCase: "App Icon" },
  { size: 256, label: "256 × 256", useCase: "Web Badge" },
  { size: 512, label: "512 × 512", useCase: "Social Avatar" },
  { size: 1024, label: "1024 × 1024", useCase: "HD Digital" },
  { size: 2048, label: "2048 × 2048", useCase: "Print Master" },
] as const;

export const LOGO_VARIANTS: {
  id: LogoVariant;
  name: string;
  description: string;
}[] = [
  {
    id: "primary-oval",
    name: "Official Uratex Logo",
    description:
      "Official full-color Uratex Foam royal blue oval trademark",
  },
  {
    id: "heritage-accent",
    name: "Official + Heritage Rule",
    description:
      "Official Uratex logo paired with classic crimson accent bar",
  },
  {
    id: "monochrome",
    name: "Official Monochrome",
    description:
      "Single-ink high-contrast version of the official Uratex mark",
  },
  {
    id: "wordmark-only",
    name: "Compact Wordmark",
    description:
      "Minimal vector URATEX typography for micro badges and favicons",
  },
];

export const BACKGROUND_OPTIONS: {
  id: CanvasBackground;
  label: string;
  hex: string | null;
}[] = [
  { id: "transparent", label: "Transparent", hex: null },
  { id: "white", label: "Pure White", hex: "#FFFFFF" },
  { id: "soft-slate", label: "Soft Canvas", hex: "#F1F5F9" },
  { id: "uratex-blue", label: "Uratex Blue", hex: "#004A99" },
  { id: "deep-navy", label: "Deep Navy", hex: "#0F172A" },
];

export const ALL_APPROVED_FONTS: { id: ApprovedFontFamily; label: string }[] = [
  { id: "Plus Jakarta Sans", label: "Plus Jakarta Sans (Display)" },
  { id: "DM Sans", label: "DM Sans (Clean Body)" },
  { id: "Manrope", label: "Manrope (Geometric Sans)" },
  { id: "Outfit", label: "Outfit (Modern Neo-Sans)" },
];

export const SUGGESTED_TAGLINES = [
  "YOUR COMFORT PARTNER",
  "THE SLEEP SPECIALIST",
  "SINCE 1968",
  "ORTHOCARE SERIES",
  "OFFICIAL DEALER",
  "SHOWROOM MANILA",
];

export const DEFAULT_URATEX_GUIDELINE_PROFILE: PdfGuidelineProfile = {
  id: "uratex-default",
  isCustomPdf: false,
  brandName: "Uratex Philippines",
  documentTitle: "Uratex Corporate Brand Identity Standards",
  sourceFileName: null,
  rawFontNames: ["Plus Jakarta Sans", "DM Sans"],
  allowedFonts: ["Plus Jakarta Sans", "DM Sans"],
  allowedTextColors: [
    { hex: "#004A99", label: "Uratex Blue" },
    { hex: "#0F172A", label: "Deep Navy" },
    { hex: "#334155", label: "Slate Ink" },
    { hex: "#B91C1C", label: "Heritage Red" },
    { hex: "#FFFFFF", label: "Pure White" },
    { hex: "#EBF3FC", label: "Ice Blue" },
  ],
  allowedBackgrounds: [
    "transparent",
    "white",
    "soft-slate",
    "uratex-blue",
    "deep-navy",
  ],
  allowedPlacements: ["bottom-tagline", "top-kicker", "cobrand-lockup"],
  allowedTextCases: ["uppercase", "titlecase"],
  maxTextLength: 32,
  minSafeMarginRatio: 0.08,
  minContrastRatio: 4.5,
  requireRegisteredMark: false,
  extractedRules: [
    {
      code: "01",
      title: "Square 1:1 Artboard & Clear Space",
      summary:
        "All exported marks maintain an exact 1:1 square bounding box with at least 8%–12% perimeter breathing room. Custom sub-brand or dealer text is locked outside a mandatory 0.20× logo height exclusion zone.",
    },
    {
      code: "02",
      title: "Approved Corporate Color System",
      summary:
        "Use Uratex Corporate Blue (#004A99) on white or light neutral backdrops, and Reversed Crisp White (#FFFFFF) on Uratex Blue or Deep Navy (#0F172A). Heritage Crimson (#B91C1C) is restricted to accent rules and heritage taglines.",
    },
    {
      code: "03",
      title: "Co-Branding & Custom Text Rules",
      summary:
        "Secondary text (taglines, branch names, or product tiers) is capped at 32 characters in Plus Jakarta Sans or DM Sans, never exceeding 36% of the primary oval height so the URATEX wordmark remains the unmistakable anchor.",
    },
    {
      code: "04",
      title: "Prohibited Modifications",
      summary:
        "Never stretch or skew the 1:1 proportions, place unapproved neon colors on the mark, overlap text onto the oval perimeter, or export JPG assets with dark unpadded transparent corners.",
    },
  ],
};

function normalizeHex(hex: string): string | null {
  const cleaned = hex.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(cleaned)) return cleaned;
  if (/^[0-9A-F]{6}$/.test(cleaned)) return `#${cleaned}`;
  if (/^#[0-9A-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned.split("");
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

export function sanitizeParsedPdfProfile(
  raw: Record<string, unknown>,
  fileName: string
): PdfGuidelineProfile {
  const validFonts: ApprovedFontFamily[] = [
    "Plus Jakarta Sans",
    "DM Sans",
    "Manrope",
    "Outfit",
  ];
  const rawAllowedFonts = Array.isArray(raw.allowedFonts)
    ? raw.allowedFonts.filter(
        (f): f is ApprovedFontFamily =>
          typeof f === "string" &&
          validFonts.includes(f as ApprovedFontFamily)
      )
    : [];
  const allowedFonts: ApprovedFontFamily[] =
    rawAllowedFonts.length > 0 ? rawAllowedFonts : ["Plus Jakarta Sans", "DM Sans"];

  const rawColors = Array.isArray(raw.allowedTextColors)
    ? raw.allowedTextColors
    : [];
  const parsedColors: TextSwatch[] = [];
  for (const item of rawColors) {
    if (
      item &&
      typeof item === "object" &&
      "hex" in item &&
      typeof item.hex === "string"
    ) {
      const hex = normalizeHex(item.hex);
      if (hex && !parsedColors.some((c) => c.hex === hex)) {
        const label =
          "label" in item && typeof item.label === "string" && item.label.trim()
            ? item.label.trim()
            : hex;
        parsedColors.push({ hex, label });
      }
    }
  }
  const allowedTextColors =
    parsedColors.length > 0
      ? parsedColors
      : DEFAULT_URATEX_GUIDELINE_PROFILE.allowedTextColors;

  const validBackgrounds: CanvasBackground[] = [
    "transparent",
    "white",
    "soft-slate",
    "uratex-blue",
    "deep-navy",
  ];
  const rawBackgrounds = Array.isArray(raw.allowedBackgrounds)
    ? raw.allowedBackgrounds.filter(
        (b): b is CanvasBackground =>
          typeof b === "string" &&
          validBackgrounds.includes(b as CanvasBackground)
      )
    : [];
  const allowedBackgrounds: CanvasBackground[] =
    rawBackgrounds.length > 0
      ? rawBackgrounds
      : DEFAULT_URATEX_GUIDELINE_PROFILE.allowedBackgrounds;

  const validPlacements: TextPlacement[] = [
    "bottom-tagline",
    "top-kicker",
    "cobrand-lockup",
  ];
  const rawPlacements = Array.isArray(raw.allowedPlacements)
    ? raw.allowedPlacements.filter(
        (p): p is TextPlacement =>
          typeof p === "string" &&
          validPlacements.includes(p as TextPlacement)
      )
    : [];
  const allowedPlacements: TextPlacement[] =
    rawPlacements.length > 0
      ? rawPlacements
      : DEFAULT_URATEX_GUIDELINE_PROFILE.allowedPlacements;

  const validCases: TextCaseStyle[] = ["uppercase", "titlecase"];
  const rawCases = Array.isArray(raw.allowedTextCases)
    ? raw.allowedTextCases.filter(
        (c): c is TextCaseStyle =>
          typeof c === "string" && validCases.includes(c as TextCaseStyle)
      )
    : [];
  const allowedTextCases: TextCaseStyle[] =
    rawCases.length > 0
      ? rawCases
      : DEFAULT_URATEX_GUIDELINE_PROFILE.allowedTextCases;

  const maxTextLength =
    typeof raw.maxTextLength === "number" &&
    raw.maxTextLength >= 8 &&
    raw.maxTextLength <= 48
      ? Math.round(raw.maxTextLength)
      : 32;

  const minSafeMarginRatio =
    typeof raw.minSafeMarginRatio === "number" &&
    raw.minSafeMarginRatio >= 0.06 &&
    raw.minSafeMarginRatio <= 0.16
      ? Number(raw.minSafeMarginRatio.toFixed(2))
      : 0.08;

  const minContrastRatio =
    typeof raw.minContrastRatio === "number" &&
    raw.minContrastRatio >= 3.0 &&
    raw.minContrastRatio <= 7.0
      ? Number(raw.minContrastRatio.toFixed(1))
      : 4.5;

  const requireRegisteredMark = Boolean(raw.requireRegisteredMark);

  const rawFontNames = Array.isArray(raw.rawFontNames)
    ? raw.rawFontNames.filter((x): x is string => typeof x === "string")
    : allowedFonts;

  const extractedRules = Array.isArray(raw.extractedRules)
    ? raw.extractedRules
        .filter(
          (r): r is { code: string; title: string; summary: string } =>
            Boolean(r) &&
            typeof r === "object" &&
            typeof (r as { title?: unknown }).title === "string" &&
            typeof (r as { summary?: unknown }).summary === "string"
        )
        .map((r, idx) => ({
          code:
            typeof r.code === "string" && r.code.trim()
              ? r.code.trim()
              : String(idx + 1).padStart(2, "0"),
          title: r.title.trim(),
          summary: r.summary.trim(),
        }))
    : DEFAULT_URATEX_GUIDELINE_PROFILE.extractedRules;

  return {
    id: `pdf-${Date.now()}`,
    isCustomPdf: true,
    brandName:
      typeof raw.brandName === "string" && raw.brandName.trim()
        ? raw.brandName.trim()
        : "Uploaded Brand PDF",
    documentTitle:
      typeof raw.documentTitle === "string" && raw.documentTitle.trim()
        ? raw.documentTitle.trim()
        : fileName,
    sourceFileName: fileName,
    rawFontNames,
    allowedFonts,
    allowedTextColors,
    allowedBackgrounds,
    allowedPlacements,
    allowedTextCases,
    maxTextLength,
    minSafeMarginRatio,
    minContrastRatio,
    requireRegisteredMark,
    extractedRules:
      extractedRules.length > 0
        ? extractedRules
        : DEFAULT_URATEX_GUIDELINE_PROFILE.extractedRules,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function calculateContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return Number(((bright + 0.05) / (dark + 0.05)).toFixed(2));
}

export function getEffectiveBackgroundHex(config: LogoConfig): string {
  const found = BACKGROUND_OPTIONS.find((b) => b.id === config.background);
  if (found?.hex) return found.hex;
  return "#FFFFFF";
}

export function getApprovedTextSwatches(
  background: CanvasBackground,
  effectiveFormat?: ExportFormat,
  profile: PdfGuidelineProfile = DEFAULT_URATEX_GUIDELINE_PROFILE
): TextSwatch[] {
  const resolvedBg =
    background === "transparent" && effectiveFormat === "jpg"
      ? "white"
      : background;
  const bgHex =
    BACKGROUND_OPTIONS.find((b) => b.id === resolvedBg)?.hex ?? "#FFFFFF";

  // Filter profile's PDF colors by contrast against the active background
  const highContrastMatches = profile.allowedTextColors.filter(
    (swatch) =>
      calculateContrastRatio(bgHex, swatch.hex) >= profile.minContrastRatio
  );

  if (highContrastMatches.length > 0) {
    return highContrastMatches;
  }

  // If custom PDF colors didn't include a dark/light inverse for this surface, offer highest-contrast safe fallback
  if (resolvedBg === "uratex-blue" || resolvedBg === "deep-navy") {
    return [{ hex: "#FFFFFF", label: "Pure White (Contrast Safe)" }];
  }
  return [
    profile.allowedTextColors[0] ?? { hex: "#004A99", label: "Uratex Blue" },
  ];
}

export function getDefaultTextColorForBackground(
  background: CanvasBackground,
  profile: PdfGuidelineProfile = DEFAULT_URATEX_GUIDELINE_PROFILE
): string {
  const swatches = getApprovedTextSwatches(background, undefined, profile);
  return swatches[0]?.hex ?? "#004A99";
}

export function conformConfigToGuidelineProfile(
  config: LogoConfig,
  profile: PdfGuidelineProfile
): LogoConfig {
  const nextBackground = profile.allowedBackgrounds.includes(config.background)
    ? config.background
    : profile.allowedBackgrounds[0] ?? "white";

  const nextFont = profile.allowedFonts.includes(config.fontFamily)
    ? config.fontFamily
    : profile.allowedFonts[0] ?? "Plus Jakarta Sans";

  const nextPlacement = profile.allowedPlacements.includes(config.textPlacement)
    ? config.textPlacement
    : profile.allowedPlacements[0] ?? "bottom-tagline";

  const nextCase = profile.allowedTextCases.includes(config.textCase)
    ? config.textCase
    : profile.allowedTextCases[0] ?? "uppercase";

  const swatches = getApprovedTextSwatches(
    nextBackground,
    config.format,
    profile
  );
  const isColorApproved = swatches.some(
    (s) => s.hex.toLowerCase() === config.textColor.toLowerCase()
  );
  const nextTextColor = isColorApproved
    ? config.textColor
    : swatches[0]?.hex ?? getDefaultTextColorForBackground(nextBackground, profile);

  const nextSafeMargin = Math.max(
    config.safeMarginRatio,
    profile.minSafeMarginRatio
  );

  const nextText = config.customText.slice(0, profile.maxTextLength);
  const nextRegisteredMark = profile.requireRegisteredMark
    ? true
    : config.showRegisteredMark;

  const nextSize =
    config.format === "ico" && config.size > 256
      ? 64
      : Math.max(32, Math.min(4096, config.size));

  return {
    ...config,
    background: nextBackground,
    fontFamily: nextFont,
    textPlacement: nextPlacement,
    textCase: nextCase,
    textColor: nextTextColor,
    safeMarginRatio: nextSafeMargin,
    customText: nextText,
    showRegisteredMark: nextRegisteredMark,
    size: nextSize,
  };
}

export function evaluateBrandCompliance(
  config: LogoConfig,
  profile: PdfGuidelineProfile = DEFAULT_URATEX_GUIDELINE_PROFILE
): BrandComplianceReport {
  const bgHex =
    config.background === "transparent" && config.format === "jpg"
      ? "#FFFFFF"
      : getEffectiveBackgroundHex(config);

  const hasText = config.customText.trim().length > 0;
  const contrastTarget = hasText
    ? config.textColor
    : config.background === "uratex-blue" || config.background === "deep-navy"
    ? "#FFFFFF"
    : URATEX_COLORS.primaryBlue;

  const contrastRatio = calculateContrastRatio(bgHex, contrastTarget);
  const clearSpacePx = Math.round(config.size * config.safeMarginRatio);
  const autoAdjustedNotes: string[] = [];

  if (config.background === "transparent" && config.format === "jpg") {
    autoAdjustedNotes.push(
      "JPG does not support alpha transparency; Pure White (#FFFFFF) canvas is applied automatically on export."
    );
  }

  if (config.format === "ico" && config.size > 256) {
    autoAdjustedNotes.push(
      "Favicon (.ico) automatically bundles crisp 16×16, 32×32, 48×48, and 128×128 1:1 frames."
    );
  }

  const fontValid = profile.allowedFonts.includes(config.fontFamily);
  const backgroundValid = profile.allowedBackgrounds.includes(
    config.background
  );
  const placementValid =
    !hasText || profile.allowedPlacements.includes(config.textPlacement);
  const caseValid =
    !hasText || profile.allowedTextCases.includes(config.textCase);
  const lengthValid = config.customText.trim().length <= profile.maxTextLength;
  const approvedSwatchesForBg = getApprovedTextSwatches(
    config.background,
    config.format,
    profile
  );
  const colorPaletteValid =
    !hasText ||
    approvedSwatchesForBg.some(
      (s) => s.hex.toLowerCase() === config.textColor.toLowerCase()
    );
  const contrastValid = contrastRatio >= profile.minContrastRatio;
  const safeMarginValid = config.safeMarginRatio >= profile.minSafeMarginRatio;
  const registeredMarkValid =
    !profile.requireRegisteredMark || config.showRegisteredMark;
  const minSizeValid = config.format === "svg" || config.size >= 32;

  const checks: GuidelineCheck[] = [
    {
      id: "aspect-ratio",
      label: "1:1 Square Artboard Lock",
      passed: minSizeValid,
      blocking: true,
      detail: minSizeValid
        ? `Locked ${config.size} × ${config.size} px (1:1 aspect ratio)`
        : "Raster dimensions must be at least 32 × 32 px",
    },
    {
      id: "font-rule",
      label: "PDF Typography Policy",
      passed: fontValid && caseValid && lengthValid,
      blocking: true,
      detail: !fontValid
        ? `Font "${config.fontFamily}" is restricted by ${profile.documentTitle}`
        : !caseValid
        ? `Text case "${config.textCase}" is disallowed by active PDF`
        : !lengthValid
        ? `Text exceeds PDF limit of ${profile.maxTextLength} characters`
        : `${config.fontFamily} · ${
            hasText
              ? `${config.customText.trim().length}/${profile.maxTextLength} chars`
              : "Mark only"
          }`,
    },
    {
      id: "color-contrast",
      label: "PDF Color & Contrast Gate",
      passed: colorPaletteValid && contrastValid && backgroundValid,
      blocking: true,
      detail: !backgroundValid
        ? `Background "${config.background}" is disallowed by active PDF`
        : !colorPaletteValid
        ? `Selected text ink ${config.textColor} is not in PDF palette for this backdrop`
        : !contrastValid
        ? `Contrast ${contrastRatio}:1 is below PDF minimum (${profile.minContrastRatio}:1)`
        : `${contrastRatio}:1 contrast (min ${profile.minContrastRatio}:1) · ${bgHex}`,
    },
    {
      id: "placement-clearspace",
      label: "Positioning & Clear Space",
      passed: placementValid && safeMarginValid,
      blocking: true,
      detail: !placementValid
        ? `Placement "${config.textPlacement}" is disallowed by active PDF`
        : !safeMarginValid
        ? `Clear space ${Math.round(
            config.safeMarginRatio * 100
          )}% is below PDF minimum (${Math.round(
            profile.minSafeMarginRatio * 100
          )}%)`
        : `${Math.round(config.safeMarginRatio * 100)}% safe zone (${clearSpacePx} px)`,
    },
    {
      id: "trademark-rule",
      label: "Trademark ® Compliance",
      passed: registeredMarkValid,
      blocking: true,
      detail: registeredMarkValid
        ? config.showRegisteredMark
          ? "Registered ® trademark mark preserved"
          : "Trademark mark optional per active PDF"
        : "Active PDF mandates including the ® trademark symbol",
    },
  ];

  const blockingReasons = checks
    .filter((c) => !c.passed && c.blocking)
    .map((c) => c.detail);

  return {
    isCompliant: checks.every((c) => c.passed),
    canExport: blockingReasons.length === 0,
    contrastRatio,
    clearSpacePx,
    checks,
    blockingReasons,
    autoAdjustedNotes,
  };
}

export const BRAND_GUIDELINE_SECTIONS =
  DEFAULT_URATEX_GUIDELINE_PROFILE.extractedRules;
