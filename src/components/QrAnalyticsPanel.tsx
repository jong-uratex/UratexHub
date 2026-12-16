import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  Monitor,
  QrCode,
  RefreshCw,
  ScanLine,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipContentProps } from 'recharts';
import {
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
} from '../types/suite';
import {
  buildBrowserDistribution,
  buildDailyScanTrend,
  buildDeviceDistribution,
  buildGeoDistribution,
  buildOsDistribution,
  buildQrChannelDistribution,
} from '../utils/linkAnalytics';

interface QrAnalyticsPanelProps {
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
  onOpenStudio: () => void;
  onLoadPresetInStudio: (preset: SavedQrItem) => void;
  onShortenPresetUrl?: (preset: SavedQrItem) => Promise<void>;
}

type TimeframeOption = '7d' | '30d' | 'all';
type TrendChartMode = 'area' | 'bar';

const TECH_CHART_COLORS = [
  '#0F766E',
  '#0054A6',
  '#D97706',
  '#475569',
  '#0284C7',
  '#64748B',
];

function truncateChartLabel(text: string, max = 16): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function isSafeHttpOrMailtoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

interface TrendDatum {
  dateKey: string;
  label: string;
  count: number;
  sharePct: number;
}

interface HorizontalBarDatum {
  key: string;
  label: string;
  shortLabel: string;
  sublabel?: string;
  count: number;
  percentage?: number;
  valueText: string;
  presetId?: string;
  linkedShortUrl?: string;
}

function renderTrendTooltip(props: TooltipContentProps) {
  if (!props.active || !props.payload || props.payload.length === 0) return null;
  const datum = props.payload[0]?.payload as TrendDatum | undefined;
  if (!datum) return null;
  return (
    <div className="rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-[#0d1117] px-3 py-2 shadow-lg text-xs">
      <div className="font-semibold text-slate-900 dark:text-white">{datum.label}</div>
      <div className="mt-1 flex items-center gap-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-[#0054A6] dark:bg-blue-400 shrink-0" />
          <strong className="text-slate-900 dark:text-white">{datum.count}</strong>
          <span>{datum.count === 1 ? 'scan' : 'scans'}</span>
        </span>
        {datum.sharePct > 0 && (
          <span className="text-slate-400 dark:text-slate-500">
            {datum.sharePct}% of window
          </span>
        )}
      </div>
    </div>
  );
}

function renderHorizontalBarTooltip(
  props: TooltipContentProps,
  accentColor: string,
  unitLabel: string,
  hintText?: string
) {
  if (!props.active || !props.payload || props.payload.length === 0) return null;
  const datum = props.payload[0]?.payload as HorizontalBarDatum | undefined;
  if (!datum) return null;
  return (
    <div className="rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-[#0d1117] px-3 py-2 shadow-lg text-xs max-w-[240px]">
      <div className="font-semibold text-slate-900 dark:text-white truncate">
        {datum.label}
      </div>
      {datum.sublabel && (
        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
          {datum.sublabel}
        </div>
      )}
      {datum.linkedShortUrl && (
        <div className="text-[11px] font-mono text-[#0054A6] dark:text-blue-400 truncate mt-0.5">
          {datum.linkedShortUrl}
        </div>
      )}
      <div className="mt-1 flex items-center gap-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <span
          className="w-2 h-2 rounded-xs shrink-0"
          style={{ backgroundColor: accentColor }}
        />
        <strong className="text-slate-900 dark:text-white">{datum.count}</strong>
        <span>{datum.count === 1 ? unitLabel : `${unitLabel}s`}</span>
        {typeof datum.percentage === 'number' && (
          <span className="text-slate-400 dark:text-slate-500">· {datum.percentage}%</span>
        )}
      </div>
      {hintText && (
        <div className="mt-1 text-[10px] text-[#0054A6] dark:text-blue-400 font-medium">
          {hintText}
        </div>
      )}
    </div>
  );
}

function renderPieTooltip(props: TooltipContentProps) {
  if (!props.active || !props.payload || props.payload.length === 0) return null;
  const entry = props.payload[0];
  const datum = entry?.payload as
    | { label: string; count: number; percentage: number; color: string }
    | undefined;
  if (!datum) return null;
  return (
    <div className="rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-[#0d1117] px-3 py-2 shadow-lg text-xs">
      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
        <span
          className="w-2.5 h-2.5 rounded-xs shrink-0"
          style={{ backgroundColor: datum.color }}
        />
        <span>{datum.label}</span>
      </div>
      <div className="mt-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <strong className="text-slate-900 dark:text-white">{datum.count}</strong>{' '}
        {datum.count === 1 ? 'scan' : 'scans'} · {datum.percentage}%
      </div>
    </div>
  );
}

export const QrAnalyticsPanel: React.FC<QrAnalyticsPanelProps> = ({
  presets,
  shortLinks,
  selectedPresetId,
  onSelectPresetId,
  onFetchPresetScans,
  onFetchLinkEvents,
  onRecordScan,
  onOpenStudio,
  onLoadPresetInStudio,
  onShortenPresetUrl,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [timeframe, setTimeframe] = useState<TimeframeOption>('30d');
  const [trendChartMode, setTrendChartMode] = useState<TrendChartMode>('area');
  const [geoMode, setGeoMode] = useState<'country' | 'city'>('country');
  const [techMode, setTechMode] = useState<'os' | 'device' | 'browser'>('os');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [linkingShort, setLinkingShort] = useState(false);
  const [recordingTest, setRecordingTest] = useState(false);
  const [copiedShortUrl, setCopiedShortUrl] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [scanMap, setScanMap] = useState<Record<string, QrScanEvent[]>>({});

  const targetPresets = useMemo(() => {
    if (selectedPresetId === 'all') return presets;
    const match = presets.find((p) => p.id === selectedPresetId);
    return match ? [match] : [];
  }, [presets, selectedPresetId]);

  const selectedPreset = useMemo(
    () =>
      selectedPresetId === 'all'
        ? null
        : presets.find((p) => p.id === selectedPresetId) || null,
    [presets, selectedPresetId]
  );

  // Match any ShortenedLinkItem connected by ID, shortUrl, or destination URL
  const findLinkedShortLink = useCallback(
    (preset: SavedQrItem): ShortenedLinkItem | undefined => {
      if (preset.shortLinkId) {
        const byId = shortLinks.find((l) => l.id === preset.shortLinkId);
        if (byId) return byId;
      }
      if (preset.shortUrl) {
        const byShort = shortLinks.find((l) => l.shortUrl === preset.shortUrl);
        if (byShort) return byShort;
      }
      if (preset.type === 'url') {
        return shortLinks.find(
          (l) => l.shortUrl === preset.payload || l.originalUrl === preset.payload
        );
      }
      return undefined;
    },
    [shortLinks]
  );

  const loadAnalytics = useCallback(
    async (manual = false) => {
      if (targetPresets.length === 0) {
        setScanMap({});
        return;
      }

      if (manual) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);

      try {
        const nextScanMap: Record<string, QrScanEvent[]> = {};

        await Promise.all(
          targetPresets.map(async (preset) => {
            const linkedShort = findLinkedShortLink(preset);
            const [qrScans, linkClicks] = await Promise.all([
              onFetchPresetScans(preset.id),
              linkedShort ? onFetchLinkEvents(linkedShort.id) : Promise.resolve([]),
            ]);

            // Merge QR-specific scans with any linked short link click events into unified scan records
            const mappedLinkScans: QrScanEvent[] = linkClicks.map((ev) => ({
              id: `lnk-${ev.id}`,
              presetId: preset.id,
              country: ev.country,
              countryCode: ev.countryCode,
              region: ev.region,
              city: ev.city,
              timezone: ev.timezone,
              os: 'Other',
              browser: 'Short Link',
              device: ev.device,
              channel: ev.source || 'Tracked Short Link',
              scannedAt: ev.clickedAt,
            }));

            nextScanMap[preset.id] = [...qrScans, ...mappedLinkScans].sort((a, b) =>
              b.scannedAt.localeCompare(a.scannedAt)
            );
          })
        );

        setScanMap(nextScanMap);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load QR scan analytics right now.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetPresets, findLinkedShortLink, onFetchPresetScans, onFetchLinkEvents]
  );

  useEffect(() => {
    void loadAnalytics(false);
  }, [loadAnalytics]);

  const allEventsInScope = useMemo(() => {
    const merged: QrScanEvent[] = [];
    for (const preset of targetPresets) {
      const list = scanMap[preset.id];
      if (list) merged.push(...list);
    }
    return merged.sort((a, b) => b.scannedAt.localeCompare(a.scannedAt));
  }, [targetPresets, scanMap]);

  const filteredEvents = useMemo(() => {
    if (timeframe === 'all') return allEventsInScope;
    const days = timeframe === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return allEventsInScope.filter((ev) => {
      const ts = new Date(ev.scannedAt).getTime();
      return !Number.isNaN(ts) && ts >= cutoff;
    });
  }, [allEventsInScope, timeframe]);

  // Compute accurate total scans combining recorded events + preset counters + linked short link clicks
  const totalSummary = useMemo(() => {
    let aggregateTotal = 0;
    let trackedLinksCount = 0;

    for (const preset of targetPresets) {
      const linked = findLinkedShortLink(preset);
      const recordedCount = (scanMap[preset.id] || []).length;
      const presetBest = Math.max(
        preset.scans || 0,
        linked?.clicks || 0,
        recordedCount
      );
      aggregateTotal += presetBest;
      if (linked || preset.shortUrl) trackedLinksCount += 1;
    }

    return { aggregateTotal, trackedLinksCount };
  }, [targetPresets, findLinkedShortLink, scanMap]);

  const geoRows = useMemo(
    () => buildGeoDistribution(filteredEvents, geoMode),
    [filteredEvents, geoMode]
  );
  const countryRows = useMemo(
    () => buildGeoDistribution(filteredEvents, 'country'),
    [filteredEvents]
  );
  const osRows = useMemo(() => buildOsDistribution(filteredEvents), [filteredEvents]);
  const deviceRows = useMemo(() => buildDeviceDistribution(filteredEvents), [filteredEvents]);
  const browserRows = useMemo(() => buildBrowserDistribution(filteredEvents), [filteredEvents]);
  const channelRows = useMemo(() => buildQrChannelDistribution(filteredEvents), [filteredEvents]);

  const trendDays = timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 14;
  const dailyTrend = useMemo(
    () => buildDailyScanTrend(filteredEvents, trendDays),
    [filteredEvents, trendDays]
  );
  const maxDailyCount = useMemo(
    () => Math.max(1, ...dailyTrend.map((d) => d.count)),
    [dailyTrend]
  );

  const trendChartData: TrendDatum[] = useMemo(() => {
    const windowTotal = filteredEvents.length;
    return dailyTrend.map((d) => ({
      ...d,
      sharePct: windowTotal > 0 ? Math.round((d.count / windowTotal) * 100) : 0,
    }));
  }, [dailyTrend, filteredEvents.length]);

  // Per-QR ranking when viewing "All Saved QR Codes"
  const qrRankingRows = useMemo(() => {
    const rows = targetPresets.map((preset) => {
      const linked = findLinkedShortLink(preset);
      const periodEvents = filteredEvents.filter((e) => e.presetId === preset.id).length;
      const total = Math.max(
        preset.scans || 0,
        linked?.clicks || 0,
        periodEvents
      );
      return {
        preset,
        total,
        periodEvents,
        linkedShortUrl: linked?.shortUrl || preset.shortUrl,
      };
    });
    const maxVal = Math.max(1, ...rows.map((r) => r.total));
    return rows
      .map((r) => ({
        ...r,
        barPct: Math.round((r.total / maxVal) * 100),
      }))
      .sort((a, b) => b.total - a.total || a.preset.label.localeCompare(b.preset.label));
  }, [targetPresets, findLinkedShortLink, filteredEvents]);

  const geoChartData: HorizontalBarDatum[] = useMemo(
    () =>
      geoRows.slice(0, 6).map((row) => ({
        key: row.key,
        label: row.label,
        shortLabel: truncateChartLabel(row.label, 14),
        sublabel: row.sublabel,
        count: row.count,
        percentage: row.percentage,
        valueText: `${row.count} · ${row.percentage}%`,
      })),
    [geoRows]
  );

  const activeTechRows =
    techMode === 'os' ? osRows : techMode === 'device' ? deviceRows : browserRows;

  const techChartData = useMemo(
    () =>
      activeTechRows.slice(0, 6).map((row, idx) => ({
        ...row,
        color: TECH_CHART_COLORS[idx % TECH_CHART_COLORS.length],
      })),
    [activeTechRows]
  );

  const performanceChartData: HorizontalBarDatum[] = useMemo(() => {
    if (selectedPresetId === 'all') {
      return qrRankingRows.slice(0, 6).map((row) => ({
        key: row.preset.id,
        label: row.preset.label,
        shortLabel: truncateChartLabel(row.preset.label, 15),
        sublabel: `${row.preset.type.toUpperCase()} QR`,
        count: row.total,
        valueText: `${row.total}`,
        presetId: row.preset.id,
        linkedShortUrl: row.linkedShortUrl,
      }));
    }
    return channelRows.slice(0, 6).map((row) => ({
      key: row.key,
      label: row.label,
      shortLabel: truncateChartLabel(row.label, 15),
      count: row.count,
      percentage: row.percentage,
      valueText: `${row.count} · ${row.percentage}%`,
    }));
  }, [selectedPresetId, qrRankingRows, channelRows]);

  const presetLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    presets.forEach((p) => map.set(p.id, p.label));
    return map;
  }, [presets]);

  const topCountry = countryRows[0];
  const topOs = osRows[0];

  const handleTestScanAndOpen = async (preset: SavedQrItem) => {
    setRecordingTest(true);
    try {
      const recorded = await onRecordScan(preset);
      if (recorded) {
        setScanMap((prev) => ({
          ...prev,
          [preset.id]: [recorded, ...(prev[preset.id] || [])],
        }));
      }
      const target = preset.shortUrl || preset.payload;
      if (isSafeHttpOrMailtoUrl(target)) {
        window.open(target, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setRecordingTest(false);
    }
  };

  const handleShortenPreset = async (preset: SavedQrItem) => {
    if (!onShortenPresetUrl) return;
    setLinkingShort(true);
    setErrorMsg(null);
    try {
      await onShortenPresetUrl(preset);
      await loadAnalytics(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create a trackable short link.'
      );
    } finally {
      setLinkingShort(false);
    }
  };

  const handleCopyShort = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShortUrl(true);
      window.setTimeout(() => setCopiedShortUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportCsv = () => {
    if (filteredEvents.length === 0) return;
    const header = [
      'Scanned At',
      'QR Label',
      'Country',
      'City',
      'OS',
      'Browser',
      'Device',
      'Channel',
    ];
    const rows = filteredEvents.map((ev) => [
      `"${ev.scannedAt}"`,
      `"${(presetLabelMap.get(ev.presetId) || ev.presetId).replace(/"/g, '""')}"`,
      `"${ev.country.replace(/"/g, '""')}"`,
      `"${(ev.city || ev.region).replace(/"/g, '""')}"`,
      `"${ev.os}"`,
      `"${ev.browser}"`,
      `"${ev.device}"`,
      `"${ev.channel.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uratex-qr-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (presets.length === 0) {
    return (
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0054A6] dark:text-blue-400 flex items-center justify-center mx-auto">
          <BarChart3 className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
            Save a QR Code to Track Scans
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Save any QR code in QR Studio (or enable a trackable /s/ short link) to measure scans over time, top locations, operating systems, and devices.
          </p>
        </div>
        <div className="pt-1">
          <button
            type="button"
            onClick={onOpenStudio}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Open QR Studio</span>
          </button>
        </div>
      </div>
    );
  }

  const selectedLinkedShort = selectedPreset ? findLinkedShortLink(selectedPreset) : undefined;
  const selectedTrackUrl = selectedLinkedShort?.shortUrl || selectedPreset?.shortUrl;
  const chartsAnimEnabled = !prefersReducedMotion;

  return (
    <div className="space-y-5">
      {/* Scope & Timeframe Filter Bar */}
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="qr-analytics-scope" className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                QR Code:
              </label>
              <select
                id="qr-analytics-scope"
                value={selectedPresetId}
                onChange={(e) => onSelectPresetId(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 max-w-[260px]"
              >
                <option value="all">All Saved QR Codes ({presets.length})</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.type.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div
              className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md"
              role="tablist"
              aria-label="Scan Timeframe"
            >
              {(
                [
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                  { id: 'all', label: 'All Time' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={timeframe === opt.id}
                  onClick={() => setTimeframe(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    timeframe === opt.id
                      ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAnalytics(true)}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredEvents.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            {selectedPreset && (
              <button
                type="button"
                onClick={() => void handleTestScanAndOpen(selectedPreset)}
                disabled={recordingTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>{recordingTest ? 'Recording...' : 'Test Scan & Open'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Selected QR Detail Strip */}
        {selectedPreset && (
          <div className="px-5 py-3 border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-white">
                {selectedPreset.label}
              </span>
              <span aria-hidden="true">·</span>
              <span>{selectedPreset.type.toUpperCase()} QR</span>
              <span aria-hidden="true">·</span>
              <span>Saved {formatShortDate(selectedPreset.createdAt)}</span>
              {selectedTrackUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#0054A6] dark:text-blue-400 truncate max-w-[240px]">
                    {selectedTrackUrl}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedTrackUrl ? (
                <button
                  type="button"
                  onClick={() => void handleCopyShort(selectedTrackUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {copiedShortUrl ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Tracked URL</span>
                    </>
                  )}
                </button>
              ) : (
                selectedPreset.type === 'url' &&
                onShortenPresetUrl && (
                  <button
                    type="button"
                    onClick={() => void handleShortenPreset(selectedPreset)}
                    disabled={linkingShort}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-[#0054A6]/30 text-[#0054A6] dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 disabled:opacity-50"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>{linkingShort ? 'Creating Short Link...' : 'Track via Short Link'}</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => {
                  onLoadPresetInStudio(selectedPreset);
                  onOpenStudio();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              >
                <QrCode className="w-3 h-3" />
                <span>Edit in Studio</span>
              </button>
            </div>
          </div>
        )}

        {/* 4-Column Bitly KPI Header Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#dee2e6] dark:divide-slate-800">
          <div className="px-5 py-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Scans
            </div>
            <div className="text-3xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {totalSummary.aggregateTotal}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {filteredEvents.length} detailed scan{filteredEvents.length === 1 ? '' : 's'} in range
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {selectedPreset ? 'Tracked Short Link' : 'Active QR Codes'}
            </div>
            <div className="text-3xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {selectedPreset
                ? selectedLinkedShort?.clicks ?? (selectedPreset.scans || 0)
                : targetPresets.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {selectedPreset
                ? selectedTrackUrl
                  ? 'Live /s/ redirect counter'
                  : 'Preset scan counter'
                : `${totalSummary.trackedLinksCount} linked to short URLs`}
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Top Location
            </div>
            <div className="text-lg font-display font-bold text-slate-900 dark:text-white mt-1 truncate">
              {topCountry ? topCountry.label : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
              {topCountry
                ? `${topCountry.count} scan${topCountry.count === 1 ? '' : 's'} · ${topCountry.percentage}%`
                : 'Awaiting scan telemetry'}
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Top Operating System
            </div>
            <div className="text-lg font-display font-bold text-slate-900 dark:text-white mt-1 truncate">
              {topOs ? topOs.label : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
              {topOs
                ? `${topOs.count} scan${topOs.count === 1 ? '' : 's'} · ${topOs.percentage}%`
                : 'Awaiting OS data'}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(true)}
            className="px-2.5 py-1 text-xs font-semibold rounded border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5" aria-busy="true">
          <div className="lg:col-span-12 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5 h-56 animate-pulse" />
          <div className="lg:col-span-4 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5 h-64 animate-pulse" />
          <div className="lg:col-span-4 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5 h-64 animate-pulse" />
          <div className="lg:col-span-4 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5 h-64 animate-pulse" />
        </div>
      ) : (
        <>
          {/* Scans Over Time Chart (Recharts Area / Bar with smooth draw & hover tooltip) */}
          <motion.section
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            aria-labelledby="scans-over-time-heading"
            className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="scans-over-time-heading"
                  className="text-sm font-display font-semibold text-slate-900 dark:text-white"
                >
                  Scans Over Time
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Daily QR scan activity over the last {trendDays} days
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  <span>{filteredEvents.length} in window</span>
                  <span aria-hidden="true">·</span>
                  <span>Peak {maxDailyCount}/day</span>
                </div>
                <div
                  role="tablist"
                  aria-label="Chart style"
                  className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={trendChartMode === 'area'}
                    onClick={() => setTrendChartMode('area')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      trendChartMode === 'area'
                        ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Area
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={trendChartMode === 'bar'}
                    onClick={() => setTrendChartMode('bar')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      trendChartMode === 'bar'
                        ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Bars
                  </button>
                </div>
              </div>
            </div>

            <div className="p-5">
              {filteredEvents.length === 0 ? (
                <div className="py-8 text-center space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
                    {totalSummary.aggregateTotal > 0
                      ? `${totalSummary.aggregateTotal} total scan${totalSummary.aggregateTotal === 1 ? '' : 's'} reported via short links or saved counters. Detailed daily timelines, locations, and OS breakdowns populate automatically as new tracked QR scans are recorded.`
                      : 'No scan events recorded in this timeframe yet. Test-scan a saved QR code or link it to a /s/ short URL to capture real scan analytics.'}
                  </p>
                  {selectedPreset ? (
                    <button
                      type="button"
                      onClick={() => void handleTestScanAndOpen(selectedPreset)}
                      disabled={recordingTest}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Test Scan & Record Telemetry</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectPresetId(presets[0].id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <ScanLine className="w-3.5 h-3.5" />
                      <span>Inspect {presets[0].label}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {trendChartMode === 'area' ? (
                      <AreaChart
                        key={`area-${selectedPresetId}-${timeframe}`}
                        data={trendChartData}
                        margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="qrScanAreaFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0054A6" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#0054A6" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="rgba(148, 163, 184, 0.22)"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={18}
                        />
                        <YAxis
                          allowDecimals={false}
                          width={34}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ stroke: '#0054A6', strokeWidth: 1, strokeDasharray: '4 4' }}
                          content={(props) => renderTrendTooltip(props)}
                        />
                        <Area
                          type="monotone"
                          dataKey="count"
                          stroke="#0054A6"
                          strokeWidth={2.25}
                          fill="url(#qrScanAreaFill)"
                          isAnimationActive={chartsAnimEnabled}
                          animationDuration={650}
                          animationEasing="ease-out"
                          activeDot={{
                            r: 5,
                            fill: '#0054A6',
                            stroke: '#FFFFFF',
                            strokeWidth: 2,
                          }}
                        />
                      </AreaChart>
                    ) : (
                      <BarChart
                        key={`bar-${selectedPresetId}-${timeframe}`}
                        data={trendChartData}
                        margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="rgba(148, 163, 184, 0.22)"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={18}
                        />
                        <YAxis
                          allowDecimals={false}
                          width={34}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(0, 84, 166, 0.08)' }}
                          content={(props) => renderTrendTooltip(props)}
                        />
                        <Bar
                          dataKey="count"
                          fill="#0054A6"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={28}
                          isAnimationActive={chartsAnimEnabled}
                          animationDuration={650}
                          animationEasing="ease-out"
                        />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </motion.section>

          {/* Bitly 3-Panel Recharts Breakdown Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* 1. Top Locations (Animated Recharts Horizontal BarChart) */}
            <motion.section
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              aria-labelledby="qr-locations-heading"
              className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
                <h3
                  id="qr-locations-heading"
                  className="text-xs font-display font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-[#0054A6] dark:text-blue-400" />
                  <span>Top Locations</span>
                </h3>
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                  <button
                    type="button"
                    onClick={() => setGeoMode('country')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                      geoMode === 'country'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Countries
                  </button>
                  <button
                    type="button"
                    onClick={() => setGeoMode('city')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                      geoMode === 'city'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Cities
                  </button>
                </div>
              </div>

              <div className="p-4">
                {geoChartData.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                    No location data yet.
                  </div>
                ) : (
                  <div
                    className="w-full"
                    style={{ height: Math.max(156, geoChartData.length * 36) }}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        key={`geo-${geoMode}-${selectedPresetId}-${timeframe}`}
                        layout="vertical"
                        data={geoChartData}
                        margin={{ top: 4, right: 62, left: 4, bottom: 4 }}
                      >
                        <XAxis type="number" hide domain={[0, 'dataMax']} />
                        <YAxis
                          type="category"
                          dataKey="shortLabel"
                          width={96}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(0, 84, 166, 0.06)' }}
                          content={(props) =>
                            renderHorizontalBarTooltip(props, '#0054A6', 'scan')
                          }
                        />
                        <Bar
                          dataKey="count"
                          fill="#0054A6"
                          barSize={14}
                          radius={[0, 4, 4, 0]}
                          background={{ fill: 'rgba(148, 163, 184, 0.14)', radius: 4 }}
                          isAnimationActive={chartsAnimEnabled}
                          animationDuration={600}
                          animationBegin={80}
                          animationEasing="ease-out"
                        >
                          <LabelList
                            dataKey="valueText"
                            position="right"
                            style={{
                              fontSize: 11,
                              fontFamily: 'ui-monospace, monospace',
                              fill: '#64748b',
                            }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </motion.section>

            {/* 2. OS, Devices & Browsers (Animated Recharts Donut PieChart + Legend) */}
            <motion.section
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              aria-labelledby="qr-tech-heading"
              className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
                <h3
                  id="qr-tech-heading"
                  className="text-xs font-display font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[#0F766E] dark:text-emerald-400" />
                  <span>OS & Devices</span>
                </h3>
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                  {(
                    [
                      { id: 'os', label: 'OS' },
                      { id: 'device', label: 'Device' },
                      { id: 'browser', label: 'Browser' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setTechMode(mode.id)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                        techMode === mode.id
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4">
                {techChartData.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                    No OS or device data yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="h-40 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart key={`pie-${techMode}-${selectedPresetId}-${timeframe}`}>
                          <Pie
                            data={techChartData}
                            dataKey="count"
                            nameKey="label"
                            cx="50%"
                            cy="50%"
                            innerRadius={42}
                            outerRadius={66}
                            paddingAngle={2}
                            cornerRadius={3}
                            stroke="none"
                            isAnimationActive={chartsAnimEnabled}
                            animationDuration={650}
                            animationBegin={100}
                            animationEasing="ease-out"
                          >
                            {techChartData.map((entry) => (
                              <Cell key={entry.key} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip content={(props) => renderPieTooltip(props)} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {techChartData.map((row) => {
                        const Icon =
                          row.label === 'Mobile' || row.label === 'iOS' || row.label === 'Android'
                            ? Smartphone
                            : row.label === 'Tablet'
                            ? Tablet
                            : Monitor;
                        return (
                          <div
                            key={row.key}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0 font-medium text-slate-700 dark:text-slate-200">
                              <span
                                className="w-2 h-2 rounded-xs shrink-0"
                                style={{ backgroundColor: row.color }}
                              />
                              <Icon className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{row.label}</span>
                            </span>
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                              <strong className="text-slate-900 dark:text-white">{row.count}</strong>
                              <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                                {row.percentage}%
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </motion.section>

            {/* 3. Top Performing QR Codes OR Scan Channels (Animated Recharts Horizontal BarChart) */}
            <motion.section
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              aria-labelledby="qr-performance-heading"
              className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
                <h3
                  id="qr-performance-heading"
                  className="text-xs font-display font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-[#B45309] dark:text-amber-400" />
                  <span>
                    {selectedPresetId === 'all' ? 'Top Performing QR Codes' : 'Scan Channels & UTM'}
                  </span>
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {selectedPresetId === 'all' ? `${qrRankingRows.length} codes` : `${channelRows.length} sources`}
                </span>
              </div>

              <div className="p-4">
                {performanceChartData.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                    {selectedPresetId === 'all'
                      ? 'No QR scan rankings yet.'
                      : 'No channel attribution data yet.'}
                  </div>
                ) : (
                  <div
                    className="w-full"
                    style={{ height: Math.max(156, performanceChartData.length * 36) }}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        key={`perf-${selectedPresetId}-${timeframe}`}
                        layout="vertical"
                        data={performanceChartData}
                        margin={{ top: 4, right: 54, left: 4, bottom: 4 }}
                      >
                        <XAxis type="number" hide domain={[0, 'dataMax']} />
                        <YAxis
                          type="category"
                          dataKey="shortLabel"
                          width={102}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(180, 83, 9, 0.08)' }}
                          content={(props) =>
                            renderHorizontalBarTooltip(
                              props,
                              '#B45309',
                              'scan',
                              selectedPresetId === 'all' ? 'Click bar to inspect QR' : undefined
                            )
                          }
                        />
                        <Bar
                          dataKey="count"
                          fill="#B45309"
                          barSize={14}
                          radius={[0, 4, 4, 0]}
                          background={{ fill: 'rgba(148, 163, 184, 0.14)', radius: 4 }}
                          isAnimationActive={chartsAnimEnabled}
                          animationDuration={600}
                          animationBegin={140}
                          animationEasing="ease-out"
                          className={selectedPresetId === 'all' ? 'cursor-pointer' : undefined}
                          onClick={(barItem) => {
                            const presetId = (barItem as { presetId?: string })?.presetId;
                            if (selectedPresetId === 'all' && presetId) {
                              onSelectPresetId(presetId);
                            }
                          }}
                        >
                          <LabelList
                            dataKey="valueText"
                            position="right"
                            style={{
                              fontSize: 11,
                              fontFamily: 'ui-monospace, monospace',
                              fill: '#64748b',
                            }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </motion.section>
          </div>

          {/* Recent Scan Activity Log */}
          {filteredEvents.length > 0 && (
            <section
              aria-labelledby="recent-qr-scans-heading"
              className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between">
                <h3
                  id="recent-qr-scans-heading"
                  className="text-sm font-display font-semibold text-slate-900 dark:text-white"
                >
                  Recent Scan Activity
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Showing {Math.min(filteredEvents.length, 12)} of {filteredEvents.length}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">QR Code</th>
                      <th className="py-2.5 px-4">Location</th>
                      <th className="py-2.5 px-4">OS · Browser</th>
                      <th className="py-2.5 px-4">Channel</th>
                      <th className="py-2.5 px-4 text-right">Device</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800">
                    {filteredEvents.slice(0, 12).map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateTime(ev.scannedAt)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 max-w-[180px] truncate">
                          {presetLabelMap.get(ev.presetId) || ev.presetId}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {[ev.city || ev.region, ev.country].filter(Boolean).join(', ')}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {ev.os} · {ev.browser}
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {ev.channel}
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {ev.device}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
