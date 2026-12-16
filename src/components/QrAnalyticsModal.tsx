import React, { useEffect } from 'react';
import { BarChart3, Maximize2, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
} from '../types/suite';
import { QrAnalyticsPanel } from './QrAnalyticsPanel';

interface QrAnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFullDashboard?: () => void;
  presets: SavedQrItem[];
  shortLinks: ShortenedLinkItem[];
  selectedPresetId: string | 'all';
  onSelectPresetId: (id: string | 'all') => void;
  onFetchPresetScans: (presetId: string) => Promise<QrScanEvent[]>;
  onFetchLinkEvents: (linkId: string) => Promise<ShortLinkClickEvent[]>;
  onRecordScan: (
    preset: SavedQrItem,
    channel?: string
  ) => Promise<QrScanEvent | null>;
  onLoadPresetInStudio: (preset: SavedQrItem) => void;
  onShortenPresetUrl?: (preset: SavedQrItem) => Promise<void>;
}

export const QrAnalyticsModal: React.FC<QrAnalyticsModalProps> = ({
  isOpen,
  onClose,
  onOpenFullDashboard,
  presets,
  shortLinks,
  selectedPresetId,
  onSelectPresetId,
  onFetchPresetScans,
  onFetchLinkEvents,
  onRecordScan,
  onLoadPresetInStudio,
  onShortenPresetUrl,
}) => {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activePreset =
    selectedPresetId === 'all'
      ? null
      : presets.find((p) => p.id === selectedPresetId) || null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="qr-analytics-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={
            activePreset
              ? `QR scan analytics for ${activePreset.label}`
              : 'QR Code Scan Analytics'
          }
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            key="qr-analytics-dialog"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-5xl max-h-[92vh] bg-[#f8fafc] dark:bg-[#0d1117] border border-[#dee2e6] dark:border-slate-800 rounded-xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-white dark:bg-[#161b22] border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2 truncate">
                  <BarChart3 className="w-4 h-4 text-[#0054A6] dark:text-blue-400 shrink-0" />
                  <span className="truncate">
                    {activePreset
                      ? `${activePreset.label} — Scan Analytics`
                      : 'QR Code Scan Analytics'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  Real-time scans over time, top locations, OS/device breakdown, and UTM channels.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onOpenFullDashboard && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFullDashboard();
                    }}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Full View</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Close QR analytics modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <QrAnalyticsPanel
                presets={presets}
                shortLinks={shortLinks}
                selectedPresetId={selectedPresetId}
                onSelectPresetId={onSelectPresetId}
                onFetchPresetScans={onFetchPresetScans}
                onFetchLinkEvents={onFetchLinkEvents}
                onRecordScan={onRecordScan}
                onOpenStudio={onClose}
                onLoadPresetInStudio={(preset) => {
                  onLoadPresetInStudio(preset);
                  onClose();
                }}
                onShortenPresetUrl={onShortenPresetUrl}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
