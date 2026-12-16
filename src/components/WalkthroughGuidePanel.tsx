import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Download,
  FileText,
  Grid3X3,
  Layers,
  ShieldCheck,
  Sliders,
  Type,
} from "lucide-react";

export type TourTarget = "policy" | "format" | "text" | "logo" | "preview" | "export";

interface WalkthroughGuidePanelProps {
  onOpenStudio: (tourStep?: TourTarget, enableGuides?: boolean) => void;
  onOpenGuidelines: () => void;
  onOpenMatrix: () => void;
}

interface GuideStep {
  number: string;
  title: string;
  summary: string;
  instructions: string[];
  tip: string;
  tourTarget: TourTarget;
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    number: "01",
    title: "Load or Review Brand Guidelines (PDF)",
    summary:
      "The studio starts with the official Uratex corporate identity rules active. You can also upload a specific campaign or sub-brand PDF to enforce custom limits.",
    instructions: [
      "Open the Brand Guidelines tab in the top navigation bar to inspect the active rules or upload a PDF.",
      "The validation engine automatically extracts permitted fonts, ink hex colors, clear-space percentages, and text length limits from your PDF.",
      "Any font, color, placement, or background disallowed by the PDF is locked automatically so assets stay on-brand.",
    ],
    tip: "Click Restore Uratex Defaults at any time inside Brand Guidelines to return to the core corporate policy.",
    tourTarget: "format",
    actionLabel: "Open Studio Controls",
    icon: ShieldCheck,
  },
  {
    number: "02",
    title: "Select File Format & 1:1 Square Dimensions",
    summary:
      "Every download stays locked to an exact 1:1 square aspect ratio (Width = Height) across six web, print, and icon formats.",
    instructions: [
      "Choose your target format in Section 01: PNG, SVG, JPG, WEBP, GIF, or Favicon (.ico).",
      "Pick a preset square size (from 64 × 64 px up to 2048 × 2048 px) or enter any custom square dimension between 32 and 4096 px.",
      "Note: JPG automatically applies a Pure White background if Transparent was selected, and Favicon (.ico) bundles 16, 32, 48, and 128 px frames.",
    ],
    tip: "Use the Scale slider beneath the preview canvas to resize dimensions dynamically while watching the live file size readout.",
    tourTarget: "format",
    actionLabel: "Jump to Format & Size",
    icon: Sliders,
  },
  {
    number: "03",
    title: "Add Brand-Compliant Custom Text",
    summary:
      "Add a tagline, branch name, or series label without ever overlapping the Uratex oval or breaking contrast standards.",
    instructions: [
      "Type your custom phrase (e.g., YOUR COMFORT PARTNER or CEBU SHOWROOM) or click a suggested tagline button in Section 02.",
      "Choose an approved lockup position: Bottom, Divider (co-brand rule), or Top Kicker.",
      "Pick from the approved high-contrast ink swatches, allowed font family, text case (CAPS or Title), and proportion slider.",
    ],
    tip: "Turn on Guides in the top-right corner of the preview canvas to inspect the perimeter safe margin and clear-space exclusion zone.",
    tourTarget: "text",
    actionLabel: "Inspect Text & Safe Guides",
    icon: Type,
  },
  {
    number: "04",
    title: "Pick the Logo Style & Canvas Surface",
    summary:
      "Switch between official Uratex logo treatments and preview contrast across light, dark, and transparent backdrops.",
    instructions: [
      "Select Official Uratex Logo, Official + Heritage Rule, Official Monochrome, or Compact Wordmark in Section 03.",
      "Choose the exported canvas surface (Transparent, Pure White, Soft Canvas, Uratex Blue, or Deep Navy).",
      "Use the Proof switcher below the canvas (Checker, White, Slate, Blue, Dark) to test how a transparent asset looks on different surfaces.",
    ],
    tip: "Keep the ® trademark checkbox enabled whenever required by your active PDF policy.",
    tourTarget: "logo",
    actionLabel: "Show Logo & Surface Controls",
    icon: Layers,
  },
  {
    number: "05",
    title: "Preview Real Output & Export Instantly",
    summary:
      "Verify the exact converted pixels and compliance audit before downloading a single asset or all six formats together.",
    instructions: [
      "Toggle between Live Vector and Format Output on the preview toolbar to inspect the actual converted PNG, JPG, GIF, WEBP, SVG, or ICO bytes.",
      "Check the Brand Guideline Validation Bar below the canvas. If any rule fails, click Fix & Conform to resolve it in one click.",
      "Click Download in the header, Export 1:1 in the inspector, Copy SVG Code, or open Export Matrix to download all 6 formats at once.",
    ],
    tip: "Self-contained SVG exports embed the official Uratex mark directly so downloaded .svg files open cleanly offline.",
    tourTarget: "export",
    actionLabel: "Go to Export Controls",
    icon: Download,
  },
];

const QUICK_REFERENCE = [
  {
    format: "PNG / WEBP",
    bestFor: "Social avatars, websites, and transparent overlays",
    recommended: "512 × 512 px or 1024 × 1024 px",
  },
  {
    format: "SVG",
    bestFor: "Print banners, vector design tools, and crisp responsive web headers",
    recommended: "Any square viewBox (infinite resolution)",
  },
  {
    format: "JPG",
    bestFor: "Email newsletters, slides, and systems requiring solid white backgrounds",
    recommended: "1024 × 1024 px or 2048 × 2048 px",
  },
  {
    format: "GIF",
    bestFor: "Legacy web portals and email templates with 256-color palette support",
    recommended: "512 × 512 px",
  },
  {
    format: "Favicon (.ico)",
    bestFor: "Browser tabs, bookmarks, and desktop web shortcuts",
    recommended: "Multi-size bundle (16, 32, 48, 128 px)",
  },
];

export const WalkthroughGuidePanel: React.FC<WalkthroughGuidePanelProps> = ({
  onOpenStudio,
  onOpenGuidelines,
  onOpenMatrix,
}) => {
  const [selectedStep, setSelectedStep] = useState<string>("01");

  const activeStep =
    GUIDE_STEPS.find((s) => s.number === selectedStep) ?? GUIDE_STEPS[0];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-[#004A99] mb-1">
            <Compass className="w-4 h-4" />
            <span>Step-by-Step Walkthrough</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            How to Customize & Export the Uratex Logo
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Follow these five steps to customize text, enforce PDF brand
            guidelines, preview real 1:1 output, and export production-ready
            assets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenStudio("format", false)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#004A99] hover:bg-[#003B7A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Start Guided Studio Tour</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 5-Step Walkthrough Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Step Selector Rail */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {GUIDE_STEPS.map((step) => {
            const Icon = step.icon;
            const isActive = step.number === activeStep.number;
            return (
              <button
                key={step.number}
                type="button"
                onClick={() => setSelectedStep(step.number)}
                className={`w-full text-left p-4 flex items-start gap-3.5 transition-colors cursor-pointer ${
                  isActive ? "bg-blue-50/70" : "hover:bg-slate-50"
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-mono font-semibold shrink-0 ${
                    isActive
                      ? "bg-[#004A99] text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {step.number}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        isActive ? "text-[#004A99]" : "text-slate-900"
                      }`}
                    >
                      {step.title}
                    </span>
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-[#004A99]" : "text-slate-400"
                      }`}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                    {step.summary}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Step Detail Card */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-sm font-semibold text-[#004A99]">
                Step {activeStep.number} of 05
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <h3 className="text-lg font-bold text-slate-900">
                {activeStep.title}
              </h3>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            {activeStep.summary}
          </p>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-slate-900">
              What to do
            </div>
            <ol className="space-y-3">
              {activeStep.instructions.map((item, idx) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#004A99] shrink-0 mt-0.5" />
                  <span>
                    <span className="font-mono text-xs text-slate-400 mr-1.5">
                      {idx + 1}.
                    </span>
                    {item}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-slate-900">Studio tip: </span>
            {activeStep.tip}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={activeStep.number === "01"}
                onClick={() => {
                  const prevIdx = Math.max(
                    0,
                    GUIDE_STEPS.findIndex((s) => s.number === activeStep.number) -
                      1
                  );
                  setSelectedStep(GUIDE_STEPS[prevIdx].number);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={activeStep.number === "05"}
                onClick={() => {
                  const nextIdx = Math.min(
                    GUIDE_STEPS.length - 1,
                    GUIDE_STEPS.findIndex((s) => s.number === activeStep.number) +
                      1
                  );
                  setSelectedStep(GUIDE_STEPS[nextIdx].number);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
              >
                Next Step
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenStudio(
                  activeStep.tourTarget,
                  activeStep.tourTarget === "text"
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#004A99] hover:bg-[#003B7A] rounded-lg transition-colors cursor-pointer"
            >
              <span>{activeStep.actionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Format Selection Cheat Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Recommended Format & Size Cheat Sheet
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Quick guide for picking the right 1:1 export format per channel
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenGuidelines}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#004A99] hover:underline cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Brand Guidelines</span>
            </button>
            <button
              type="button"
              onClick={onOpenMatrix}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#004A99] hover:underline cursor-pointer"
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>Export Matrix</span>
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">Best Used For</th>
                <th className="py-3 px-4 text-right">Recommended 1:1 Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {QUICK_REFERENCE.map((row) => (
                <tr key={row.format} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    {row.format}
                  </td>
                  <td className="py-3 px-4 text-slate-600 text-xs sm:text-sm">
                    {row.bestFor}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                    {row.recommended}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
