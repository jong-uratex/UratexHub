import React, { useEffect, useMemo, useState } from 'react';
import {
  Link2,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  QrCode,
  Search,
  Download,
  SlidersHorizontal,
  AlertCircle,
  BarChart3,
} from 'lucide-react';
import { ShortenedLinkItem, ShortLinkClickEvent } from '../types/suite';
import { LinkAnalyticsModal } from '../components/LinkAnalyticsModal';
import type {
  CreateShortLinkPayload,
  CreateShortLinkResponse,
} from '../services/suiteApiService';
import { encodePortableUrl } from '../utils/storage';

interface UrlShortenerViewProps {
  initialUrl?: string;
  initialTitle?: string;
  defaultProvider?: 'yourls' | 'portable';
  links: ShortenedLinkItem[];
  onCreateShortLink: (payload: CreateShortLinkPayload) => Promise<CreateShortLinkResponse>;
  onDeleteLink: (id: string) => void;
  onIncrementClick: (id: string) => Promise<ShortLinkClickEvent | null> | void;
  onFetchLinkEvents?: (linkId: string) => Promise<ShortLinkClickEvent[]>;
  onGenerateQrForUrl: (url: string) => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const UrlShortenerView: React.FC<UrlShortenerViewProps> = ({
  initialUrl,
  initialTitle,
  defaultProvider = 'yourls',
  links,
  onCreateShortLink,
  onDeleteLink,
  onIncrementClick,
  onFetchLinkEvents,
  onGenerateQrForUrl,
}) => {
  const [title, setTitle] = useState(initialTitle || '');
  const [destinationUrl, setDestinationUrl] = useState(initialUrl || '');
  const [customSlug, setCustomSlug] = useState('');
  const [provider, setProvider] = useState<'yourls' | 'portable'>(defaultProvider);

  useEffect(() => {
    setProvider(defaultProvider);
  }, [defaultProvider]);

  useEffect(() => {
    if (initialUrl) {
      setDestinationUrl(initialUrl);
      if (initialTitle) setTitle(initialTitle);
    }
  }, [initialUrl, initialTitle]);

  // UTM Builder
  const [showUtm, setShowUtm] = useState(false);
  const [utmSource, setUtmSource] = useState('');
  const [utmMedium, setUtmMedium] = useState('');
  const [utmCampaign, setUtmCampaign] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [latestCreated, setLatestCreated] = useState<ShortenedLinkItem | null>(null);

  // Table filter & Analytics Modal
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | 'yourls' | 'portable'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [analyticsLinkId, setAnalyticsLinkId] = useState<string | null>(null);

  const finalTargetUrl = useMemo(() => {
    const raw = destinationUrl.trim();
    if (!raw) return '';
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(withProtocol);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      if (utmSource.trim()) parsed.searchParams.set('utm_source', utmSource.trim());
      if (utmMedium.trim()) parsed.searchParams.set('utm_medium', utmMedium.trim());
      if (utmCampaign.trim()) parsed.searchParams.set('utm_campaign', utmCampaign.trim());
      return parsed.toString();
    } catch {
      return '';
    }
  }, [destinationUrl, utmSource, utmMedium, utmCampaign]);

  const handleShorten = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusNote(null);

    if (!finalTargetUrl) {
      setErrorMsg('Please enter a valid http:// or https:// destination URL.');
      return;
    }

    const cleanSlug = customSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    const linkTitle =
      title.trim() ||
      new URL(finalTargetUrl).hostname.replace(/^www\./, '') +
        (new URL(finalTargetUrl).pathname !== '/' ? new URL(finalTargetUrl).pathname.slice(0, 22) : '');

    setIsSubmitting(true);

    try {
      const portableShortUrl =
        provider === 'portable'
          ? `${window.location.origin}/?u=${encodePortableUrl(finalTargetUrl)}`
          : undefined;

      const result = await onCreateShortLink({
        url: finalTargetUrl,
        title: linkTitle,
        slug: cleanSlug || undefined,
        provider,
        portableShortUrl,
      });

      if (result.alreadyExisted) {
        setStatusNote('This destination already had a matching short link — returned existing URL.');
      }

      setLatestCreated(result.link);
      setTitle('');
      setDestinationUrl('');
      setCustomSlug('');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not create short link right now. Try switching to Portable Link.';
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportCsv = () => {
    const header = ['Title', 'Slug', 'Type', 'Short URL', 'Destination URL', 'Clicks', 'Created At'];
    const rows = links.map((l) => [
      `"${l.title.replace(/"/g, '""')}"`,
      `"${l.slug}"`,
      `"${l.provider}"`,
      `"${l.shortUrl}"`,
      `"${l.originalUrl.replace(/"/g, '""')}"`,
      String(l.clicks),
      `"${l.createdAt}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uratex-short-links-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredLinks = links.filter((item) => {
    if (providerFilter !== 'all' && item.provider !== providerFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.slug.toLowerCase().includes(q) ||
      item.originalUrl.toLowerCase().includes(q) ||
      item.shortUrl.toLowerCase().includes(q)
    );
  });

  const analyticsLink = useMemo(
    () => links.find((item) => item.id === analyticsLinkId) || null,
    [links, analyticsLinkId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            URL Shortener
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Create official Uratex short links powered by your YOURLS API (utx.ph) or portable static links, with UTM campaign tagging.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={links.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-[#161b22] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Create Short Link AdminLTE Card */}
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Create Shortened Link
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setProvider('yourls')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                provider === 'yourls'
                  ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              YOURLS (utx.ph)
            </button>
            <button
              type="button"
              onClick={() => setProvider('portable')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                provider === 'portable'
                  ? 'bg-white dark:bg-slate-700 text-[#0054A6] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Portable Link
            </button>
          </div>
        </div>

        <form onSubmit={handleShorten} className="p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Destination URL
              </label>
              <input
                type="text"
                required
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="https://www.uratex.com.ph/collections/mattresses"
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Link Title (Internal Reference)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Holiday Mattress Promo"
                className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {provider === 'yourls'
                  ? 'Custom Slug (utx.ph/...)'
                  : 'Reference Tag (Optional)'}
              </label>
              <input
                type="text"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value)}
                placeholder="uratex-promo-2026"
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />
            </div>
          </div>

          {/* UTM Builder Toggle */}
          <div>
            <button
              type="button"
              onClick={() => setShowUtm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0054A6] dark:text-blue-400 hover:underline"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{showUtm ? 'Hide UTM Campaign Parameters' : 'Add UTM Campaign Parameters'}</span>
            </button>

            {showUtm && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-md bg-slate-50 dark:bg-slate-900/60 border border-[#dee2e6] dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Campaign Source (utm_source)
                  </label>
                  <input
                    type="text"
                    value={utmSource}
                    onChange={(e) => setUtmSource(e.target.value)}
                    placeholder="showroom, facebook, flyer"
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Campaign Medium (utm_medium)
                  </label>
                  <input
                    type="text"
                    value={utmMedium}
                    onChange={(e) => setUtmMedium(e.target.value)}
                    placeholder="qr, email, social"
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Campaign Name (utm_campaign)
                  </label>
                  <input
                    type="text"
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    placeholder="sleep-month-2026"
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {provider === 'yourls'
                ? 'Generates an official utx.ph short link via your YOURLS API and saves it to your workspace.'
                : 'Portable Links encode the destination directly in the URL so redirects work statically without a database lookup.'}
            </p>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Shortening...' : 'Shorten URL'}</span>
            </button>
          </div>
        </form>

        {/* Latest Created Banner */}
        {latestCreated && (
          <div className="px-5 py-4 bg-emerald-50/70 dark:bg-emerald-950/25 border-t border-emerald-200 dark:border-emerald-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Short link ready: {latestCreated.title}
              </div>
              <div className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate mt-0.5">
                {latestCreated.shortUrl}
              </div>
              {statusNote && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {statusNote}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('latest', latestCreated.shortUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-white dark:bg-slate-800 border border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {copiedId === 'latest' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onGenerateQrForUrl(latestCreated.shortUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#0054A6] text-white hover:bg-[#004488]"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Make QR</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Links Directory Table */}
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Saved Short Links
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredLinks.length} links
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
              {(['all', 'yourls', 'portable'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setProviderFilter(mode)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    providerFilter === mode
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {mode === 'all' ? 'All' : mode === 'yourls' ? 'utx.ph' : 'Portable'}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search links..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          </div>
        </div>

        {filteredLinks.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No shortened links match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Title</th>
                  <th className="py-2.5 px-4">Short Link</th>
                  <th className="py-2.5 px-4">Destination URL</th>
                  <th className="py-2.5 px-4 text-right">Clicks</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800 text-xs">
                {filteredLinks.map((item) => {
                  const safeShortHref = isSafeHttpUrl(item.shortUrl) ? item.shortUrl : '#';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <div>{item.title}</div>
                        <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {item.provider === 'yourls'
                            ? 'YOURLS (utx.ph)'
                            : item.provider === 'native'
                            ? 'Short Link (/s/)'
                            : 'Portable'}{' '}
                          · {item.slug}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#0054A6] dark:text-blue-400 max-w-[220px] truncate">
                        {item.shortUrl}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 max-w-[260px] truncate">
                        {item.originalUrl}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-mono text-slate-700 dark:text-slate-300">
                        <button
                          type="button"
                          onClick={() => setAnalyticsLinkId(item.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-[#0054A6] dark:text-blue-400 font-semibold transition-colors"
                          title="Open click analytics"
                        >
                          <span>{item.clicks}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setAnalyticsLinkId(item.id)}
                            className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-[#0054A6] dark:text-blue-400"
                            title="View click analytics"
                            aria-label={`View click analytics for ${item.title}`}
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.id, item.shortUrl)}
                            className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title="Copy short URL"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onGenerateQrForUrl(item.shortUrl)}
                            className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title="Generate QR Code"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href={safeShortHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              void onIncrementClick(item.id);
                            }}
                            className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title="Test short link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              if (analyticsLinkId === item.id) {
                                setAnalyticsLinkId(null);
                              }
                              onDeleteLink(item.id);
                            }}
                            className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                            title="Delete link"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <LinkAnalyticsModal
        isOpen={Boolean(analyticsLink)}
        link={analyticsLink}
        onClose={() => setAnalyticsLinkId(null)}
        onFetchEvents={(linkId) =>
          onFetchLinkEvents ? onFetchLinkEvents(linkId) : Promise.resolve([])
        }
        onTrackClick={onIncrementClick}
      />
    </div>
  );
};
