import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Monitor,
  RefreshCw,
  Share2,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import {
  ShortenedLinkItem,
  ShortLinkClickEvent,
} from '../types/suite';
import {
  buildDailyClickTrend,
  buildDeviceDistribution,
  buildGeoDistribution,
  buildReferrerDistribution,
} from '../utils/linkAnalytics';

interface LinkAnalyticsModalProps {
  isOpen: boolean;
  link: ShortenedLinkItem | null;
  onClose: () => void;
  onFetchEvents: (linkId: string) => Promise<ShortLinkClickEvent[]>;
  onTrackClick: (linkId: string) => Promise<ShortLinkClickEvent | null> | void;
}

type TimeframeOption = 'all' | '30d' | '7d';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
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

export const LinkAnalyticsModal: React.FC<LinkAnalyticsModalProps> = ({
  isOpen,
  link,
  onClose,
  onFetchEvents,
  onTrackClick,
}) => {
  const [events, setEvents] = useState<ShortLinkClickEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<TimeframeOption>('all');
  const [geoMode, setGeoMode] = useState<'country' | 'city'>('country');
  const [refMode, setRefMode] = useState<'referrer' | 'source'>('referrer');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadAnalytics = useCallback(
    async (target: ShortenedLinkItem, isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);

      try {
        const fetchedEvents = await onFetchEvents(target.id);
        setEvents(fetchedEvents);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to load click analytics right now.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onFetchEvents]
  );

  useEffect(() => {
    if (!isOpen || !link) return;
    setTimeframe('all');
    setGeoMode('country');
    setRefMode('referrer');
    setCopiedUrl(false);
    void loadAnalytics(link, false);
  }, [isOpen, link, loadAnalytics]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredEvents = useMemo(() => {
    if (timeframe === 'all') return events;
    const days = timeframe === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return events.filter((ev) => {
      const ts = new Date(ev.clickedAt).getTime();
      return !Number.isNaN(ts) && ts >= cutoff;
    });
  }, [events, timeframe]);

  const geoRows = useMemo(
    () => buildGeoDistribution(filteredEvents, geoMode),
    [filteredEvents, geoMode]
  );

  const referrerRows = useMemo(
    () => buildReferrerDistribution(filteredEvents, refMode),
    [filteredEvents, refMode]
  );

  const countryRows = useMemo(
    () => buildGeoDistribution(filteredEvents, 'country'),
    [filteredEvents]
  );

  const topReferrerRows = useMemo(
    () => buildReferrerDistribution(filteredEvents, 'referrer'),
    [filteredEvents]
  );

  const deviceRows = useMemo(
    () => buildDeviceDistribution(filteredEvents),
    [filteredEvents]
  );

  const trendDays = timeframe === '7d' ? 7 : 14;
  const dailyTrend = useMemo(
    () => buildDailyClickTrend(filteredEvents, trendDays),
    [filteredEvents, trendDays]
  );

  const maxDailyCount = useMemo(
    () => Math.max(1, ...dailyTrend.map((d) => d.count)),
    [dailyTrend]
  );

  if (!isOpen || !link) return null;

  const safeHref = isSafeHttpUrl(link.shortUrl) ? link.shortUrl : '#';
  const displayTotalClicks = Math.max(link.clicks, events.length);
  const topCountry = countryRows[0];
  const topReferrer = topReferrerRows[0];

  const handleCopyShortUrl = async () => {
    try {
      await navigator.clipboard.writeText(link.shortUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRecordAndOpen = async () => {
    const result = await onTrackClick(link.id);
    if (result) {
      setEvents((prev) => [result, ...prev]);
    }
  };

  const handleExportAnalyticsCsv = () => {
    if (filteredEvents.length === 0) return;
    const header = [
      'Clicked At',
      'Country',
      'Country Code',
      'Region',
      'City',
      'Timezone',
      'Referrer',
      'Channel',
      'Device',
    ];
    const rows = filteredEvents.map((ev) => [
      `"${ev.clickedAt}"`,
      `"${ev.country.replace(/"/g, '""')}"`,
      `"${ev.countryCode}"`,
      `"${ev.region.replace(/"/g, '""')}"`,
      `"${ev.city.replace(/"/g, '""')}"`,
      `"${ev.timezone}"`,
      `"${ev.referrer.replace(/"/g, '""')}"`,
      `"${ev.source.replace(/"/g, '""')}"`,
      `"${ev.device}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics-${link.slug || link.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Click analytics for ${link.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-xl shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#dee2e6] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2 truncate">
              <BarChart3 className="w-4 h-4 text-[#0054A6] dark:text-blue-400 shrink-0" />
              <span className="truncate">{link.title}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span className="font-mono text-[#0054A6] dark:text-blue-400 truncate max-w-[260px]">
                {link.shortUrl}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {link.provider === 'yourls'
                  ? 'YOURLS (utx.ph)'
                  : link.provider === 'native'
                  ? 'Short Link (/s/)'
                  : 'Portable Link'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Created {formatShortDate(link.createdAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAnalytics(link, true)}
              disabled={loading || refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap"
              title="Refresh click stats"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShortUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void handleRecordAndOpen();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Link</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close analytics modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#dee2e6] dark:divide-slate-800 border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
          <div className="px-5 py-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Clicks
            </div>
            <div className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {displayTotalClicks}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {link.provider === 'yourls'
                ? 'Live utx.ph click counter'
                : link.provider === 'native'
                ? 'Live /s/ redirect counter'
                : 'Tracked short link clicks'}
            </div>
          </div>

          <div className="px-5 py-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Geo & Referrer Events
            </div>
            <div className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {filteredEvents.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {timeframe === 'all'
                ? 'All recorded click logs'
                : timeframe === '30d'
                ? 'Last 30 days'
                : 'Last 7 days'}
            </div>
          </div>

          <div className="px-5 py-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Top Region
            </div>
            <div className="text-base font-display font-bold text-slate-900 dark:text-white mt-1 truncate">
              {topCountry ? topCountry.label : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
              {topCountry
                ? `${topCountry.count} click${topCountry.count === 1 ? '' : 's'} · ${topCountry.percentage}%`
                : 'Awaiting geo data'}
            </div>
          </div>

          <div className="px-5 py-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Top Referrer
            </div>
            <div className="text-base font-display font-bold text-slate-900 dark:text-white mt-1 truncate">
              {topReferrer ? topReferrer.label : '—'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
              {topReferrer
                ? `${topReferrer.count} click${topReferrer.count === 1 ? '' : 's'} · ${topReferrer.percentage}%`
                : 'Awaiting referrer data'}
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="px-5 py-2.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md"
            role="tablist"
            aria-label="Analytics Timeframe"
          >
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: '30d', label: 'Last 30 Days' },
                { id: '7d', label: 'Last 7 Days' },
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

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px] hidden sm:inline font-mono">
              Target: {link.originalUrl}
            </span>
            <button
              type="button"
              onClick={handleExportAnalyticsCsv}
              disabled={filteredEvents.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadAnalytics(link, true)}
                className="px-2.5 py-1 text-xs font-semibold rounded border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-busy="true">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4 space-y-3"
                >
                  <div className="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                  <div className="space-y-2.5 pt-2">
                    {[0, 1, 2, 3].map((row) => (
                      <div key={row} className="space-y-1.5">
                        <div className="h-3 w-full bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
                        <div className="h-2 w-2/3 bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0054A6] dark:text-blue-400 flex items-center justify-center mx-auto">
                <Globe className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  {events.length === 0
                    ? 'No detailed click events recorded yet'
                    : 'No clicks recorded in this timeframe'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {events.length === 0 && displayTotalClicks > 0
                    ? `This link shows ${displayTotalClicks} total click${displayTotalClicks === 1 ? '' : 's'} from prior activity or redirects. New tracked opens will populate geographic region and referrer breakdowns automatically.`
                    : 'Geographic distribution, referral domains, UTM channels, and device breakdowns appear here as tracked link opens are recorded.'}
                </p>
              </div>
              {events.length === 0 && (
                <div className="pt-1">
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      void handleRecordAndOpen();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Short Link & Record Click</span>
                  </a>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Geographic Distribution & Referrers Split */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Geographic Distribution */}
                <section
                  aria-labelledby="geo-distribution-heading"
                  className="border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/40">
                    <h3
                      id="geo-distribution-heading"
                      className="text-xs font-display font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#0054A6] dark:text-blue-400" />
                      <span>Geographic Distribution</span>
                    </h3>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded">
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
                        Cities / Regions
                      </button>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    {geoRows.slice(0, 7).map((row) => (
                      <div key={row.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex items-center gap-2">
                            {row.sublabel && (
                              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                                {row.sublabel}
                              </span>
                            )}
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {row.label}
                            </span>
                          </div>
                          <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                            <span className="font-semibold">{row.count}</span>
                            <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                              {row.percentage}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-sm bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[#0054A6] dark:bg-blue-500 rounded-sm transition-all duration-200"
                            style={{ width: `${Math.max(row.percentage, 3)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Referrers & Traffic Sources */}
                <section
                  aria-labelledby="referrer-distribution-heading"
                  className="border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/40">
                    <h3
                      id="referrer-distribution-heading"
                      className="text-xs font-display font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-emerald-400" />
                      <span>Referrers & Sources</span>
                    </h3>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded">
                      <button
                        type="button"
                        onClick={() => setRefMode('referrer')}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                          refMode === 'referrer'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Referrers
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefMode('source')}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                          refMode === 'source'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Channels
                      </button>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    {referrerRows.slice(0, 7).map((row) => (
                      <div key={row.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {row.label}
                            </span>
                            {row.sublabel && refMode === 'referrer' && (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate hidden sm:inline">
                                · {row.sublabel}
                              </span>
                            )}
                          </div>
                          <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                            <span className="font-semibold">{row.count}</span>
                            <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                              {row.percentage}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-sm bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[#0F766E] dark:bg-emerald-500 rounded-sm transition-all duration-200"
                            style={{ width: `${Math.max(row.percentage, 3)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Daily Activity Timeline + Device Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section
                  aria-labelledby="daily-activity-heading"
                  className="lg:col-span-8 border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/40">
                    <h3
                      id="daily-activity-heading"
                      className="text-xs font-display font-semibold text-slate-900 dark:text-white"
                    >
                      Daily Click Activity (Last {trendDays} Days)
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Peak {maxDailyCount}/day
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="h-28 flex items-end gap-1.5 pt-4">
                      {dailyTrend.map((point) => {
                        const heightPct =
                          point.count > 0 ? Math.max((point.count / maxDailyCount) * 100, 10) : 4;
                        return (
                          <div
                            key={point.dateKey}
                            className="flex-1 h-full flex flex-col items-center justify-end gap-1 group"
                            title={`${point.label}: ${point.count} click${point.count === 1 ? '' : 's'}`}
                          >
                            <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 opacity-80">
                              {point.count > 0 ? point.count : ''}
                            </span>
                            <div className="w-full flex-1 flex items-end">
                              <div
                                className={`w-full rounded-t-sm transition-all duration-200 ${
                                  point.count > 0
                                    ? 'bg-[#0054A6] dark:bg-blue-500 group-hover:bg-[#0D6EFD]'
                                    : 'bg-slate-100 dark:bg-slate-800'
                                }`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
                      <span>{dailyTrend[0]?.label}</span>
                      <span>{dailyTrend[Math.floor(dailyTrend.length / 2)]?.label}</span>
                      <span>{dailyTrend[dailyTrend.length - 1]?.label}</span>
                    </div>
                  </div>
                </section>

                <section
                  aria-labelledby="device-split-heading"
                  className="lg:col-span-4 border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
                    <h3
                      id="device-split-heading"
                      className="text-xs font-display font-semibold text-slate-900 dark:text-white"
                    >
                      Device Breakdown
                    </h3>
                  </div>
                  <div className="p-4 space-y-3">
                    {deviceRows.map((row) => {
                      const DeviceIcon =
                        row.label === 'Mobile'
                          ? Smartphone
                          : row.label === 'Tablet'
                          ? Tablet
                          : Monitor;
                      return (
                        <div key={row.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                              <DeviceIcon className="w-3.5 h-3.5 text-slate-400" />
                              <span>{row.label}</span>
                            </span>
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {row.count} · {row.percentage}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-sm bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-slate-700 dark:bg-slate-300 rounded-sm"
                              style={{ width: `${Math.max(row.percentage, 3)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* Recent Click Log Table */}
              <section
                aria-labelledby="recent-clicks-heading"
                className="border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/40">
                  <h3
                    id="recent-clicks-heading"
                    className="text-xs font-display font-semibold text-slate-900 dark:text-white"
                  >
                    Recent Click Log
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Showing {Math.min(filteredEvents.length, 10)} of {filteredEvents.length}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-4">Timestamp</th>
                        <th className="py-2 px-4">Location</th>
                        <th className="py-2 px-4">Referrer</th>
                        <th className="py-2 px-4">Channel</th>
                        <th className="py-2 px-4 text-right">Device</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800">
                      {filteredEvents.slice(0, 10).map((ev) => (
                        <tr key={ev.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatDateTime(ev.clickedAt)}
                          </td>
                          <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {[ev.city || ev.region, ev.country].filter(Boolean).join(', ')}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700 dark:text-slate-300 max-w-[180px] truncate">
                            {ev.referrer}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {ev.source}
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
