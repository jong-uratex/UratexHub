import React, { useState } from "react";
import { AlertTriangle, Check, Copy, ShieldCheck } from "lucide-react";
import { BrandComplianceReport, PdfGuidelineProfile } from "../types/brand";

interface BrandGuidelinesPanelProps {
  compliance: BrandComplianceReport;
  profile: PdfGuidelineProfile;
  onAutoConform: () => void;
}

export const BrandGuidelinesPanel: React.FC<BrandGuidelinesPanelProps> = ({
  compliance,
  profile,
  onAutoConform,
}) => {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dee2e6] dark:border-slate-800 pb-5">
        <div className="flex items-center gap-2 text-xs font-medium text-[#004A99] dark:text-blue-400 mb-1">
          <ShieldCheck className="w-4 h-4" />
          <span>Corporate Identity Policy · Uratex Standard</span>
        </div>
        <h2 className="text-xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
          {profile.documentTitle}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
          Official typography, approved ink swatches, clear-space ratios, and positioning rules enforced automatically before every export.
        </p>
      </div>

      {/* Key Rules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {profile.extractedRules.map((section) => (
          <div
            key={section.code + section.title}
            className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5"
          >
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-xs font-semibold text-[#004A99] dark:text-blue-400">
                {section.code}.
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {section.title}
              </h3>
            </div>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {section.summary}
            </p>
          </div>
        ))}
      </div>

      {/* Approved Swatch Palette */}
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Approved Brand Colors
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click any swatch to copy hex
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          {profile.allowedTextColors.map((swatch) => {
            const isCopied = copiedHex === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => handleCopyHex(swatch.hex)}
                className="group text-left bg-slate-50 dark:bg-slate-900 border border-[#dee2e6] dark:border-slate-700 rounded-md overflow-hidden hover:border-slate-400 dark:hover:border-slate-500 transition-colors cursor-pointer"
              >
                <div
                  className="h-12 w-full border-b border-[#dee2e6] dark:border-slate-700"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="p-2.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {swatch.label}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>{isCopied ? "Copied" : swatch.hex}</span>
                    {isCopied ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Configuration Audit */}
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Current Artwork Check
          </h3>
          <div className="flex items-center gap-3">
            {!compliance.canExport && (
              <button
                type="button"
                onClick={onAutoConform}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#004A99] hover:bg-[#003B7A] rounded-md cursor-pointer"
              >
                Fix Automatically
              </button>
            )}
            <span
              className={`text-xs font-medium ${
                compliance.canExport
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-red-700 dark:text-red-400"
              }`}
            >
              {compliance.canExport
                ? "All checks passed · Ready to export"
                : `${compliance.blockingReasons.length} issue(s) need attention`}
            </span>
          </div>
        </div>
        <div className="divide-y divide-[#dee2e6] dark:divide-slate-800">
          {compliance.checks.map((check) => (
            <div
              key={check.id}
              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                {check.passed ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
                <span>{check.label}</span>
              </div>
              <span
                className={`text-xs font-mono pl-6 sm:pl-0 ${
                  check.passed
                    ? "text-slate-500 dark:text-slate-400"
                    : "text-red-700 dark:text-red-400"
                }`}
              >
                {check.detail}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
