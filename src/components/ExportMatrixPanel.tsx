import React, { useState } from 'react';
import { AlertTriangle, Check, Download, Loader2 } from 'lucide-react';
import {
  BrandComplianceReport,
  ExportFormat,
  LogoConfig,
} from '../types/brand';
import {
  exportLogoAsset,
  formatBytes,
  triggerBlobDownload,
} from '../utils/assetExporter';
import { EXPORT_FORMATS } from '../utils/brandGuidelines';

interface ExportMatrixPanelProps {
  config: LogoConfig;
  compliance: BrandComplianceReport;
  onAutoConform: () => void;
  onSelectFormatAndSize: (format: ExportFormat, size: number) => void;
  onExportSuccess?: (filename: string, detail: string) => void;
}

export const ExportMatrixPanel: React.FC<ExportMatrixPanelProps> = ({
  config,
  compliance,
  onAutoConform,
  onSelectFormatAndSize,
  onExportSuccess,
}) => {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [recentSizes, setRecentSizes] = useState<Record<string, string>>({});
  const [batchDownloading, setBatchDownloading] = useState(false);

  const handleInstantFormatDownload = async (
    format: ExportFormat,
    size: number
  ) => {
    if (!compliance.canExport) return;
    const key = `${format}-${size}`;
    setDownloadingId(key);
    try {
      const result = await exportLogoAsset({ ...config, format, size });
      setRecentSizes((prev) => ({
        ...prev,
        [key]: formatBytes(result.byteSize),
      }));
      triggerBlobDownload(result.blob, result.filename);
      onExportSuccess?.(
        result.filename,
        `${format.toUpperCase()} · ${size}×${size}px`
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadStarterKit = async () => {
    if (!compliance.canExport) return;
    setBatchDownloading(true);
    try {
      const bundle: { format: ExportFormat; size: number }[] = [
        { format: 'svg', size: 512 },
        { format: 'png', size: 1024 },
        { format: 'jpg', size: 1024 },
        { format: 'webp', size: 512 },
        { format: 'gif', size: 512 },
        { format: 'ico', size: 64 },
      ];
      for (const item of bundle) {
        const result = await exportLogoAsset({
          ...config,
          format: item.format,
          size: item.size,
        });
        triggerBlobDownload(result.blob, result.filename);
        await new Promise((r) => setTimeout(r, 140));
      }
      onExportSuccess?.(
        'Uratex 6-Format Batch Kit',
        'SVG · PNG · JPG · WEBP · GIF · ICO'
      );
    } finally {
      setBatchDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="max-w-2xl">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            1:1 Export Specifications &amp; Batch Kit
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Download your customized logo artwork across every web, print, and
            browser icon format in exact 1:1 square proportions.
          </p>
        </div>

        <button
          type="button"
          disabled={batchDownloading || !compliance.canExport}
          onClick={handleDownloadStarterKit}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#004A99] hover:bg-[#003B7A] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {batchDownloading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span>
            {batchDownloading
              ? 'Exporting All 6 Formats…'
              : 'Download All 6 Formats'}
          </span>
        </button>
      </div>

      {!compliance.canExport && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-red-900 dark:text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">
                Exports locked by Brand Guideline Validation Engine:
              </span>{' '}
              {compliance.blockingReasons[0]}
            </div>
          </div>
          <button
            type="button"
            onClick={onAutoConform}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Auto-Conform to PDF
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">Specification</th>
                <th className="py-3 px-4">Alpha</th>
                <th className="py-3 px-4 text-right">Target Size (1:1)</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800 text-sm">
              {EXPORT_FORMATS.map((spec) => {
                const targetSize =
                  spec.id === 'ico' ? 64 : config.size || spec.recommendedSize;
                const key = `${spec.id}-${targetSize}`;
                const isBusy = downloadingId === key;
                const byteLabel = recentSizes[key];
                return (
                  <tr
                    key={spec.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectFormatAndSize(spec.id, targetSize)
                        }
                        className="text-left hover:text-[#004A99] dark:hover:text-blue-400 transition-colors cursor-pointer"
                      >
                        <span className="font-semibold">{spec.label}</span>
                        <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                          .{spec.ext}
                        </span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-xs sm:text-sm">
                      {spec.summary}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      {spec.supportsTransparency ? (
                        <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          Supported
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Solid White
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {spec.id === 'ico'
                        ? '16 / 32 / 48 / 128 px'
                        : `${targetSize} × ${targetSize} px`}
                      {byteLabel && (
                        <span className="ml-2 text-slate-400">
                          ({byteLabel})
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isBusy || !compliance.canExport}
                        onClick={() =>
                          handleInstantFormatDownload(spec.id, targetSize)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-[#004A99] dark:text-blue-400" />
                        )}
                        <span>Download</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
