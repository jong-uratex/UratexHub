import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Grid3X3,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { ArtboardPreview } from '../components/ArtboardPreview';
import { BrandGuidelinesPanel } from '../components/BrandGuidelinesPanel';
import { ExportMatrixPanel } from '../components/ExportMatrixPanel';
import {
  ApprovedFontFamily,
  CanvasBackground,
  ExportFormat,
  LogoConfig,
  StudioBackdrop,
  TextPlacement,
} from '../types/brand';
import {
  exportLogoAsset,
  formatBytes,
  triggerBlobDownload,
} from '../utils/assetExporter';
import {
  ALL_APPROVED_FONTS,
  BACKGROUND_OPTIONS,
  conformConfigToGuidelineProfile,
  DEFAULT_URATEX_GUIDELINE_PROFILE,
  evaluateBrandCompliance,
  EXPORT_FORMATS,
  getApprovedTextSwatches,
  getDefaultTextColorForBackground,
  getFormatLabel,
  LOGO_VARIANTS,
  SQUARE_SIZE_PRESETS,
  SUGGESTED_TAGLINES,
} from '../utils/brandGuidelines';
import { buildSelfContainedUratexSvg } from '../utils/uratexLogoSvg';

interface LogoDownloaderViewProps {
  onExported: (action: string, detail: string) => void;
}

type StudioTab = 'studio' | 'guidelines' | 'matrix';

const DEFAULT_CONFIG: LogoConfig = {
  variant: 'primary-oval',
  background: 'transparent',
  size: 512,
  format: 'png',
  customText: '',
  textPlacement: 'bottom-tagline',
  textColor: '#004A99',
  textCase: 'uppercase',
  textScale: 0.95,
  fontFamily: 'Plus Jakarta Sans',
  showRegisteredMark: true,
  safeMarginRatio: 0.1,
  customMasterDataUrl: null,
  customMasterName: null,
};

export const LogoDownloaderView: React.FC<LogoDownloaderViewProps> = ({
  onExported,
}) => {
  const guidelineProfile = DEFAULT_URATEX_GUIDELINE_PROFILE;

  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const [config, setConfig] = useState<LogoConfig>(DEFAULT_CONFIG);
  const [backdrop, setBackdrop] = useState<StudioBackdrop>('checker');
  const [showGuides, setShowGuides] = useState<boolean>(false);
  const [customSizeInput, setCustomSizeInput] = useState<string>('512');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [copiedSvg, setCopiedSvg] = useState<boolean>(false);
  const [lastExportNotice, setLastExportNotice] = useState<string | null>(null);

  const compliance = useMemo(
    () => evaluateBrandCompliance(config, guidelineProfile),
    [config, guidelineProfile]
  );

  const approvedSwatches = useMemo(
    () =>
      getApprovedTextSwatches(
        config.background,
        config.format,
        guidelineProfile
      ),
    [config.background, config.format, guidelineProfile]
  );

  const syncBackdropToBackground = (bg: CanvasBackground) => {
    if (bg === 'uratex-blue') setBackdrop('blue');
    else if (bg === 'deep-navy') setBackdrop('dark');
    else if (bg === 'white') setBackdrop('white');
    else if (bg === 'soft-slate') setBackdrop('slate');
    else setBackdrop('checker');
  };

  const updateBackground = (bg: CanvasBackground) => {
    if (!guidelineProfile.allowedBackgrounds.includes(bg)) return;
    setConfig((prev) => {
      const nextSwatches = getApprovedTextSwatches(
        bg,
        prev.format,
        guidelineProfile
      );
      const isCurrentStillApproved = nextSwatches.some(
        (s) => s.hex.toLowerCase() === prev.textColor.toLowerCase()
      );
      return {
        ...prev,
        background: bg,
        textColor: isCurrentStillApproved
          ? prev.textColor
          : getDefaultTextColorForBackground(bg, guidelineProfile),
      };
    });
    syncBackdropToBackground(bg);
  };

  const updateFormat = (format: ExportFormat) => {
    setConfig((prev) => {
      const nextSwatches = getApprovedTextSwatches(
        prev.background,
        format,
        guidelineProfile
      );
      const isStillApproved = nextSwatches.some(
        (s) => s.hex.toLowerCase() === prev.textColor.toLowerCase()
      );
      const nextSize = format === 'ico' && prev.size > 256 ? 64 : prev.size;
      if (nextSize !== prev.size) {
        setCustomSizeInput(String(nextSize));
      }
      return {
        ...prev,
        format,
        size: nextSize,
        textColor: isStillApproved
          ? prev.textColor
          : nextSwatches[0]?.hex ?? prev.textColor,
      };
    });
  };

  const handleSelectSize = (size: number) => {
    const maxAllowed = config.format === 'ico' ? 256 : 4096;
    const clamped = Math.max(32, Math.min(maxAllowed, Math.round(size)));
    setConfig((prev) => ({ ...prev, size: clamped }));
    setCustomSizeInput(String(clamped));
  };

  const handleCustomSizeChange = (raw: string) => {
    setCustomSizeInput(raw);
    const parsed = parseInt(raw, 10);
    const maxAllowed = config.format === 'ico' ? 256 : 4096;
    if (!Number.isNaN(parsed) && parsed >= 32 && parsed <= maxAllowed) {
      setConfig((prev) => ({ ...prev, size: parsed }));
    }
  };

  const handleCustomMasterUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setConfig((prev) => ({
          ...prev,
          customMasterDataUrl: reader.result as string,
          customMasterName: file.name,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAutoConform = () => {
    setConfig((prev) => {
      const conformed = conformConfigToGuidelineProfile(prev, guidelineProfile);
      syncBackdropToBackground(conformed.background);
      setCustomSizeInput(String(conformed.size));
      return conformed;
    });
  };

  const handleReset = () => {
    const conformedDefault = conformConfigToGuidelineProfile(
      DEFAULT_CONFIG,
      guidelineProfile
    );
    setConfig(conformedDefault);
    setCustomSizeInput(String(conformedDefault.size));
    syncBackdropToBackground(conformedDefault.background);
    setShowGuides(false);
    setLastExportNotice(null);
  };

  const handleDownload = async () => {
    if (!compliance.canExport) return;
    setIsExporting(true);
    try {
      const result = await exportLogoAsset(config);
      triggerBlobDownload(result.blob, result.filename);
      setLastExportNotice(
        `Exported ${result.filename} (${formatBytes(result.byteSize)})`
      );
      onExported(
        `Downloaded ${result.filename}`,
        `${getFormatLabel(config.format)} · ${result.width}×${result.height}px`
      );
      setTimeout(() => setLastExportNotice(null), 4000);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopySvg = async () => {
    if (!compliance.canExport) return;
    try {
      const svg = await buildSelfContainedUratexSvg(config);
      await navigator.clipboard.writeText(svg);
      setCopiedSvg(true);
      setTimeout(() => setCopiedSvg(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const hasCustomText = config.customText.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Simplified Header & 3-Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Uratex Logo Kit
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Customize square Uratex logos, preview contrast on any surface, and export ready-to-use brand files.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg self-start md:self-auto overflow-x-auto">
          {(
            [
              { id: 'studio', label: 'Logo Studio', icon: null },
              { id: 'guidelines', label: 'Brand Guidelines', icon: ShieldCheck },
              { id: 'matrix', label: 'Batch Export', icon: Grid3X3 },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#004A99] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: 1:1 Artboard Stage + Clean Status Readout */}
          <div className="lg:col-span-7 space-y-3 lg:sticky lg:top-[76px]">
            <ArtboardPreview
              config={config}
              backdrop={backdrop}
              onBackdropChange={setBackdrop}
              showGuides={showGuides}
              onToggleGuides={() => setShowGuides((s) => !s)}
            />

            {/* Single-Line Validation Summary */}
            <div
              className={`border rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                compliance.canExport
                  ? 'bg-white dark:bg-[#161b22] border-[#dee2e6] dark:border-slate-800'
                  : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900'
              }`}
            >
              <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                {compliance.canExport ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
                <span
                  className={`font-semibold ${
                    compliance.canExport
                      ? 'text-slate-900 dark:text-white'
                      : 'text-red-900 dark:text-red-200'
                  }`}
                >
                  {compliance.canExport
                    ? 'Brand Rules Passed'
                    : 'Brand Rule Violation'}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                  Contrast {compliance.contrastRatio}:1 · Clear space {compliance.clearSpacePx}px
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {!compliance.canExport && (
                  <button
                    type="button"
                    onClick={handleAutoConform}
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    Fix Automatically
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('guidelines')}
                  className="text-xs font-medium text-[#004A99] dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  View Rules
                </button>
              </div>
            </div>

            {lastExportNotice && (
              <div
                role="status"
                className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 rounded-lg px-4 py-2.5 text-xs font-medium flex items-center gap-2"
              >
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span className="truncate">{lastExportNotice}</span>
              </div>
            )}
          </div>

          {/* Right Column: Clean 3-Step Customization Panel */}
          <aside className="lg:col-span-5 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg divide-y divide-[#dee2e6] dark:divide-slate-800">
            {/* Step 1: Logo Style & Background Surface */}
            <section className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  1. Logo &amp; Background
                </h2>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {LOGO_VARIANTS.map((v) => {
                  const active =
                    !config.customMasterDataUrl && config.variant === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          variant: v.id,
                          customMasterDataUrl: null,
                          customMasterName: null,
                        }))
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#004A99] bg-blue-50/70 dark:bg-blue-950/40 text-[#004A99] dark:text-blue-300'
                          : 'border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-semibold leading-snug">
                        {v.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Canvas Surface
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {BACKGROUND_OPTIONS.map((bg) => {
                    const allowed =
                      guidelineProfile.allowedBackgrounds.includes(bg.id);
                    const active = config.background === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        disabled={!allowed}
                        onClick={() => updateBackground(bg.id)}
                        title={bg.label}
                        className={`p-1.5 rounded-md border text-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${
                          active
                            ? 'border-[#004A99] ring-1 ring-[#004A99]'
                            : 'border-[#dee2e6] dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <div
                          className={`h-5 w-full rounded border border-slate-200 dark:border-slate-700 ${
                            bg.id === 'transparent' ? 'transparency-grid' : ''
                          }`}
                          style={bg.hex ? { backgroundColor: bg.hex } : undefined}
                        />
                        <div className="mt-1 text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate">
                          {bg.label.split(' ')[0]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label
                  htmlFor="safe-margin-range"
                  className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap"
                >
                  Clear Space
                </label>
                <input
                  id="safe-margin-range"
                  type="range"
                  min={guidelineProfile.minSafeMarginRatio}
                  max={0.18}
                  step={0.02}
                  value={config.safeMarginRatio}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      safeMarginRatio: parseFloat(e.target.value),
                    }))
                  }
                  className="flex-1 accent-[#004A99]"
                />
                <span className="text-xs font-mono text-slate-600 dark:text-slate-400 w-9 text-right tabular-nums">
                  {Math.round(config.safeMarginRatio * 100)}%
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.showRegisteredMark}
                    disabled={guidelineProfile.requireRegisteredMark}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        showRegisteredMark: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-[#004A99] focus:ring-[#004A99]"
                  />
                  <span>Include ® mark</span>
                </label>

                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#004A99] dark:text-blue-400 hover:underline cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {config.customMasterName
                      ? 'Replace SVG/PNG'
                      : 'Use custom SVG/PNG'}
                  </span>
                  <input
                    type="file"
                    accept="image/svg+xml,image/png,image/jpeg,image/webp"
                    onChange={handleCustomMasterUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {config.customMasterName && (
                <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-900 border border-[#dee2e6] dark:border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300">
                  <span className="truncate">
                    Custom: {config.customMasterName}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        customMasterDataUrl: null,
                        customMasterName: null,
                      }))
                    }
                    className="text-slate-500 hover:text-slate-900 dark:hover:text-white ml-2 shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </section>

            {/* Step 2: Optional Tagline / Text Lockup */}
            <section className="p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  2. Optional Tagline
                </h2>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    config.customText.trim().length >
                    guidelineProfile.maxTextLength
                      ? 'text-red-700 dark:text-red-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {config.customText.trim().length}/{guidelineProfile.maxTextLength}
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  id="brand-text-input"
                  type="text"
                  maxLength={48}
                  value={config.customText}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      customText: e.target.value,
                    }))
                  }
                  placeholder="Optional text (e.g., CEBU SHOWROOM)"
                  className={`flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-900 border rounded-md focus:outline-none focus:ring-2 placeholder:text-slate-400 ${
                    config.customText.trim().length >
                    guidelineProfile.maxTextLength
                      ? 'border-red-400 focus:ring-red-600'
                      : 'border-[#dee2e6] dark:border-slate-700 focus:ring-[#004A99]'
                  }`}
                />
                {config.customText.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, customText: '' }))
                    }
                    className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-[#dee2e6] dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_TAGLINES.filter(
                  (t) => t.length <= guidelineProfile.maxTextLength
                ).map((tagline) => (
                  <button
                    key={tagline}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        customText: tagline,
                      }))
                    }
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white rounded transition-colors cursor-pointer"
                  >
                    {tagline}
                  </button>
                ))}
              </div>

              {/* Progressive Disclosure: Show text styling only when text is active */}
              {hasCustomText && (
                <div className="pt-2 space-y-3 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                    {(
                      [
                        { id: 'bottom-tagline', label: 'Bottom' },
                        { id: 'cobrand-lockup', label: 'Divider' },
                        { id: 'top-kicker', label: 'Top Kicker' },
                      ] as { id: TextPlacement; label: string }[]
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            textPlacement: pos.id,
                          }))
                        }
                        className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                          config.textPlacement === pos.id
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Text Ink
                    </span>
                    <div className="flex items-center gap-2">
                      {approvedSwatches.map((swatch) => {
                        const selected =
                          config.textColor.toLowerCase() ===
                          swatch.hex.toLowerCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            title={`${swatch.label} (${swatch.hex})`}
                            aria-label={`Set text color to ${swatch.label}`}
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                textColor: swatch.hex,
                              }))
                            }
                            className={`w-6 h-6 rounded border flex items-center justify-center transition-transform cursor-pointer ${
                              selected
                                ? 'ring-2 ring-offset-1 ring-[#004A99] border-slate-400 scale-105'
                                : 'border-slate-300 dark:border-slate-600 hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          >
                            {selected && (
                              <Check
                                className={`w-3 h-3 ${
                                  swatch.hex.toUpperCase() === '#FFFFFF' ||
                                  swatch.hex.toUpperCase() === '#EBF3FC'
                                    ? 'text-slate-900'
                                    : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Approved font family"
                      value={config.fontFamily}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          fontFamily: e.target.value as ApprovedFontFamily,
                        }))
                      }
                      className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#dee2e6] dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#004A99]"
                    >
                      {ALL_APPROVED_FONTS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            textCase: 'uppercase',
                          }))
                        }
                        className={`text-xs font-medium rounded py-1 transition-colors cursor-pointer ${
                          config.textCase === 'uppercase'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        CAPS
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            textCase: 'titlecase',
                          }))
                        }
                        className={`text-xs font-medium rounded py-1 transition-colors cursor-pointer ${
                          config.textCase === 'titlecase'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Title
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="text-scale-range"
                      className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap"
                    >
                      Text Scale
                    </label>
                    <input
                      id="text-scale-range"
                      type="range"
                      min={0.75}
                      max={1.15}
                      step={0.05}
                      value={config.textScale}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          textScale: parseFloat(e.target.value),
                        }))
                      }
                      className="flex-1 accent-[#004A99]"
                    />
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-400 w-9 text-right tabular-nums">
                      {Math.round(config.textScale * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Step 3: Format, Size & Export */}
            <section className="p-5 space-y-4 bg-slate-50/50 dark:bg-slate-900/30 rounded-b-lg">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  3. Format &amp; Size
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {config.format === 'ico'
                    ? '16–128 px'
                    : `${config.size} × ${config.size} px`}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {EXPORT_FORMATS.map((fmt) => {
                  const active = config.format === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => updateFormat(fmt.id)}
                      className={`px-3 py-2 rounded-md border text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#004A99] text-white border-[#004A99]'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs font-semibold">{fmt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {SQUARE_SIZE_PRESETS.map((preset) => {
                  const active = config.size === preset.size;
                  return (
                    <button
                      key={preset.size}
                      type="button"
                      disabled={config.format === 'ico' && preset.size > 256}
                      onClick={() => handleSelectSize(preset.size)}
                      className={`px-2.5 py-1.5 rounded-md border text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                        active
                          ? 'border-[#004A99] bg-blue-50/70 dark:bg-blue-950/40 text-[#004A99] dark:text-blue-300'
                          : 'border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-mono font-semibold tabular-nums">
                        {preset.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {preset.useCase}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="custom-square-size"
                  type="number"
                  min={32}
                  max={config.format === 'ico' ? 256 : 4096}
                  step={16}
                  value={customSizeInput}
                  onChange={(e) => handleCustomSizeChange(e.target.value)}
                  className="w-24 px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-[#dee2e6] dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#004A99]"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Custom square size (32–{config.format === 'ico' ? '256' : '4096'} px)
                </span>
              </div>

              {!compliance.canExport && (
                <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-md p-3 space-y-2">
                  <div className="text-xs font-semibold text-red-900 dark:text-red-200 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>Resolve rule issue before exporting</span>
                  </div>
                  <ul className="space-y-1 text-[11px] text-red-800 dark:text-red-300 list-disc list-inside">
                    {compliance.blockingReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={handleAutoConform}
                    className="w-full py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors cursor-pointer"
                  >
                    Fix Automatically
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={isExporting || !compliance.canExport}
                onClick={handleDownload}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#004A99] hover:bg-[#003B7A] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : !compliance.canExport ? (
                  <Lock className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {compliance.canExport
                    ? `Export 1:1 ${getFormatLabel(config.format)} (${
                        config.format === 'ico'
                          ? 'Favicon .ico'
                          : `${config.size} × ${config.size} px`
                      })`
                    : 'Export Locked by Brand Rules'}
                </span>
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!compliance.canExport}
                  onClick={handleCopySvg}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
                >
                  {copiedSvg ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>SVG Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Copy SVG Code</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('matrix')}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
                >
                  Batch Export All
                </button>
              </div>
            </section>
          </aside>
        </div>
      )}

      {activeTab === 'guidelines' && (
        <BrandGuidelinesPanel
          compliance={compliance}
          profile={guidelineProfile}
          onAutoConform={handleAutoConform}
        />
      )}

      {activeTab === 'matrix' && (
        <ExportMatrixPanel
          config={config}
          compliance={compliance}
          onAutoConform={handleAutoConform}
          onSelectFormatAndSize={(format, size) => {
            updateFormat(format);
            handleSelectSize(size);
            setActiveTab('studio');
          }}
          onExportSuccess={(filename, detail) =>
            onExported(`Downloaded ${filename}`, detail)
          }
        />
      )}
    </div>
  );
};
