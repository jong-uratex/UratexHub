export type ExportFormat = "png" | "jpg" | "svg" | "webp" | "gif" | "ico";

export type LogoVariant =
  | "primary-oval"
  | "heritage-accent"
  | "wordmark-only"
  | "monochrome";

export type CanvasBackground =
  | "transparent"
  | "white"
  | "soft-slate"
  | "uratex-blue"
  | "deep-navy";

export type TextPlacement = "bottom-tagline" | "top-kicker" | "cobrand-lockup";

export type TextCaseStyle = "uppercase" | "titlecase";

export type ApprovedFontFamily =
  | "Plus Jakarta Sans"
  | "DM Sans"
  | "Manrope"
  | "Outfit";

export type StudioBackdrop = "checker" | "white" | "slate" | "blue" | "dark";

export interface LogoConfig {
  variant: LogoVariant;
  background: CanvasBackground;
  size: number;
  format: ExportFormat;
  customText: string;
  textPlacement: TextPlacement;
  textColor: string;
  textCase: TextCaseStyle;
  textScale: number; // 0.75 to 1.15 within brand-approved bounds
  fontFamily: ApprovedFontFamily;
  showRegisteredMark: boolean;
  safeMarginRatio: number; // 0.08 to 0.16
  customMasterDataUrl: string | null;
  customMasterName: string | null;
}

export interface PdfRuleSummary {
  code: string;
  title: string;
  summary: string;
}

export interface TextSwatch {
  hex: string;
  label: string;
}

export interface PdfGuidelineProfile {
  id: string;
  isCustomPdf: boolean;
  brandName: string;
  documentTitle: string;
  sourceFileName: string | null;
  rawFontNames: string[];
  allowedFonts: ApprovedFontFamily[];
  allowedTextColors: TextSwatch[];
  allowedBackgrounds: CanvasBackground[];
  allowedPlacements: TextPlacement[];
  allowedTextCases: TextCaseStyle[];
  maxTextLength: number;
  minSafeMarginRatio: number;
  minContrastRatio: number;
  requireRegisteredMark: boolean;
  extractedRules: PdfRuleSummary[];
}

export interface GuidelineCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  blocking: boolean;
}

export interface BrandComplianceReport {
  isCompliant: boolean;
  canExport: boolean;
  contrastRatio: number;
  clearSpacePx: number;
  checks: GuidelineCheck[];
  blockingReasons: string[];
  autoAdjustedNotes: string[];
}
