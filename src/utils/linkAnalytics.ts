import {
  ClickDeviceType,
  QrOsType,
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
} from '../types/suite';

export interface ResolvedClickContext {
  country: string;
  countryCode: string;
  region: string;
  city: string;
  timezone: string;
  referrer: string;
  source: string;
  device: ClickDeviceType;
}

export interface ResolvedQrScanContext {
  country: string;
  countryCode: string;
  region: string;
  city: string;
  timezone: string;
  os: QrOsType;
  browser: string;
  device: ClickDeviceType;
  channel: string;
}

const TIMEZONE_GEO_MAP: Record<
  string,
  { country: string; countryCode: string; region: string; city: string }
> = {
  'Asia/Manila': {
    country: 'Philippines',
    countryCode: 'PH',
    region: 'Metro Manila',
    city: 'Manila',
  },
  'Asia/Singapore': {
    country: 'Singapore',
    countryCode: 'SG',
    region: 'Central Singapore',
    city: 'Singapore',
  },
  'Asia/Tokyo': {
    country: 'Japan',
    countryCode: 'JP',
    region: 'Kanto',
    city: 'Tokyo',
  },
  'Asia/Hong_Kong': {
    country: 'Hong Kong',
    countryCode: 'HK',
    region: 'Hong Kong',
    city: 'Hong Kong',
  },
  'Asia/Taipei': {
    country: 'Taiwan',
    countryCode: 'TW',
    region: 'Taipei',
    city: 'Taipei',
  },
  'Asia/Seoul': {
    country: 'South Korea',
    countryCode: 'KR',
    region: 'Seoul Capital',
    city: 'Seoul',
  },
  'Asia/Bangkok': {
    country: 'Thailand',
    countryCode: 'TH',
    region: 'Bangkok',
    city: 'Bangkok',
  },
  'Asia/Jakarta': {
    country: 'Indonesia',
    countryCode: 'ID',
    region: 'Jakarta',
    city: 'Jakarta',
  },
  'Asia/Kuala_Lumpur': {
    country: 'Malaysia',
    countryCode: 'MY',
    region: 'Kuala Lumpur',
    city: 'Kuala Lumpur',
  },
  'Asia/Dubai': {
    country: 'United Arab Emirates',
    countryCode: 'AE',
    region: 'Dubai',
    city: 'Dubai',
  },
  'Australia/Sydney': {
    country: 'Australia',
    countryCode: 'AU',
    region: 'New South Wales',
    city: 'Sydney',
  },
  'Australia/Melbourne': {
    country: 'Australia',
    countryCode: 'AU',
    region: 'Victoria',
    city: 'Melbourne',
  },
  'Europe/London': {
    country: 'United Kingdom',
    countryCode: 'GB',
    region: 'England',
    city: 'London',
  },
  'Europe/Paris': {
    country: 'France',
    countryCode: 'FR',
    region: 'Ile-de-France',
    city: 'Paris',
  },
  'Europe/Berlin': {
    country: 'Germany',
    countryCode: 'DE',
    region: 'Berlin',
    city: 'Berlin',
  },
  'America/New_York': {
    country: 'United States',
    countryCode: 'US',
    region: 'New York',
    city: 'New York',
  },
  'America/Chicago': {
    country: 'United States',
    countryCode: 'US',
    region: 'Illinois',
    city: 'Chicago',
  },
  'America/Los_Angeles': {
    country: 'United States',
    countryCode: 'US',
    region: 'California',
    city: 'Los Angeles',
  },
  'America/Toronto': {
    country: 'Canada',
    countryCode: 'CA',
    region: 'Ontario',
    city: 'Toronto',
  },
  'America/Vancouver': {
    country: 'Canada',
    countryCode: 'CA',
    region: 'British Columbia',
    city: 'Vancouver',
  },
};

function inferGeoFromTimezone(timezone: string): {
  country: string;
  countryCode: string;
  region: string;
  city: string;
} {
  if (timezone && TIMEZONE_GEO_MAP[timezone]) {
    return TIMEZONE_GEO_MAP[timezone];
  }

  const locale = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  const localeParts = locale.split('-');
  const localeRegion =
    localeParts.length > 1 && /^[A-Z]{2}$/i.test(localeParts[1])
      ? localeParts[1].toUpperCase()
      : '';

  let localeCountry = '';
  if (localeRegion && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
    try {
      localeCountry = new Intl.DisplayNames(['en'], { type: 'region' }).of(localeRegion) || '';
    } catch {
      localeCountry = '';
    }
  }

  const parts = timezone.split('/');
  const cityRaw = parts.length > 1 ? parts[parts.length - 1].replace(/_/g, ' ') : '';
  const continentRaw = parts.length > 0 ? parts[0].replace(/_/g, ' ') : '';

  return {
    country: localeCountry || continentRaw || 'Unknown Region',
    countryCode: localeRegion,
    region: continentRaw || 'Global',
    city: cityRaw,
  };
}

function detectClientDevice(): ClickDeviceType {
  if (typeof navigator === 'undefined') return 'Other';
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) return 'Tablet';
  if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

function detectClientOs(): QrOsType {
  if (typeof navigator === 'undefined') return 'Other';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'iOS';
  if (/android/.test(ua)) return 'Android';
  if (/windows nt|win64|wow64/.test(ua)) return 'Windows';
  if (/mac os x|macintosh/.test(ua)) return 'macOS';
  if (/linux/.test(ua)) return 'Linux';
  return 'Other';
}

function detectClientBrowser(): string {
  if (typeof navigator === 'undefined') return 'Other';
  const ua = navigator.userAgent.toLowerCase();
  if (/edg\//.test(ua)) return 'Edge';
  if (/opr\/|opera/.test(ua)) return 'Opera';
  if (/chrome|crios/.test(ua) && !/edg\//.test(ua)) return 'Chrome';
  if (/firefox|fxios/.test(ua)) return 'Firefox';
  if (/safari/.test(ua) && !/chrome|crios/.test(ua)) return 'Safari';
  return 'Other';
}

function classifyReferrerChannel(host: string, utmSource: string, utmMedium: string): string {
  if (utmSource || utmMedium) {
    const channel = [utmSource, utmMedium].filter(Boolean).join(' / ');
    return `UTM: ${channel}`.slice(0, 120);
  }
  const normalized = host.toLowerCase();
  if (!normalized || normalized.includes('uratex-suite') || normalized === 'localhost') {
    return 'Direct / Workspace';
  }
  if (
    normalized.includes('facebook') ||
    normalized.includes('fb.') ||
    normalized.includes('instagram') ||
    normalized.includes('linkedin') ||
    normalized.includes('t.co') ||
    normalized.includes('x.com') ||
    normalized.includes('tiktok')
  ) {
    return 'Social Media';
  }
  if (
    normalized.includes('google') ||
    normalized.includes('bing') ||
    normalized.includes('yahoo') ||
    normalized.includes('duckduckgo')
  ) {
    return 'Organic Search';
  }
  if (normalized.includes('mail') || normalized.includes('outlook') || normalized.includes('gmail')) {
    return 'Email Client';
  }
  return 'External Referral';
}

export async function resolveQrScanContext(
  preset?: Pick<SavedQrItem, 'type' | 'payload' | 'utmSource' | 'utmMedium' | 'shortUrl'>,
  explicitChannel?: string
): Promise<ResolvedQrScanContext> {
  const timezone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';
  const tzFallback = inferGeoFromTimezone(timezone);

  let serverMeta: {
    countryCode?: string;
    country?: string;
    region?: string;
    city?: string;
    device?: ClickDeviceType;
    os?: QrOsType;
    browser?: string;
  } = {};

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1100);
    const res = await fetch('/api/analytics/client-context', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);
    if (res.ok) {
      serverMeta = (await res.json()) as typeof serverMeta;
    }
  } catch {
    // Non-blocking fallback
  }

  let utmSource = preset?.utmSource || '';
  let utmMedium = preset?.utmMedium || '';
  if ((!utmSource || !utmMedium) && preset?.type === 'url' && preset.payload) {
    try {
      const parsed = new URL(preset.payload);
      utmSource = utmSource || (parsed.searchParams.get('utm_source') || '').trim();
      utmMedium = utmMedium || (parsed.searchParams.get('utm_medium') || '').trim();
    } catch {
      // Ignore non-URL payloads
    }
  }

  let channel = explicitChannel?.trim() || '';
  if (!channel) {
    if (utmSource || utmMedium) {
      channel = `UTM: ${[utmSource, utmMedium].filter(Boolean).join(' / ')}`;
    } else if (preset?.shortUrl) {
      channel = 'Tracked Short Link QR';
    } else if (preset?.type === 'vcard') {
      channel = 'vCard Contact QR';
    } else if (preset?.type === 'email') {
      channel = 'Email Action QR';
    } else {
      channel = 'Direct QR Test Scan';
    }
  }

  return {
    country: (serverMeta.country || tzFallback.country || 'Unknown Region').slice(0, 80),
    countryCode: (serverMeta.countryCode || tzFallback.countryCode || '').slice(0, 8),
    region: (serverMeta.region || tzFallback.region || '').slice(0, 100),
    city: (serverMeta.city || tzFallback.city || '').slice(0, 100),
    timezone: timezone.slice(0, 80),
    os: serverMeta.os || detectClientOs(),
    browser: (serverMeta.browser || detectClientBrowser()).slice(0, 64),
    device: serverMeta.device || detectClientDevice(),
    channel: channel.slice(0, 120),
  };
}

export async function resolveClickContext(
  link?: Pick<ShortenedLinkItem, 'originalUrl'>
): Promise<ResolvedClickContext> {
  const timezone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';
  const tzFallback = inferGeoFromTimezone(timezone);

  let serverMeta: {
    countryCode?: string;
    country?: string;
    region?: string;
    city?: string;
    device?: ClickDeviceType;
    referrerHost?: string;
  } = {};

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1100);
    const res = await fetch('/api/analytics/client-context', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);
    if (res.ok) {
      serverMeta = (await res.json()) as typeof serverMeta;
    }
  } catch {
    // Non-blocking fallback to timezone & browser metadata
  }

  let utmSource = '';
  let utmMedium = '';
  if (link?.originalUrl) {
    try {
      const parsedDest = new URL(link.originalUrl);
      utmSource = (parsedDest.searchParams.get('utm_source') || '').trim();
      utmMedium = (parsedDest.searchParams.get('utm_medium') || '').trim();
    } catch {
      // Ignore malformed destination URL
    }
  }

  let browserReferrerHost = '';
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      browserReferrerHost = new URL(document.referrer).hostname.replace(/^www\./, '');
    } catch {
      browserReferrerHost = '';
    }
  }

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname.replace(/^www\./, '') : '';
  const effectiveHost =
    browserReferrerHost && browserReferrerHost !== currentHost
      ? browserReferrerHost
      : serverMeta.referrerHost && serverMeta.referrerHost !== currentHost
      ? serverMeta.referrerHost
      : '';

  const referrerLabel = effectiveHost
    ? effectiveHost
    : utmSource
    ? `${utmSource}${utmMedium ? ` (${utmMedium})` : ''}`
    : 'UratexHub Workspace';

  const sourceLabel = classifyReferrerChannel(effectiveHost, utmSource, utmMedium);

  return {
    country: (serverMeta.country || tzFallback.country || 'Unknown Region').slice(0, 80),
    countryCode: (serverMeta.countryCode || tzFallback.countryCode || '').slice(0, 8),
    region: (serverMeta.region || tzFallback.region || '').slice(0, 100),
    city: (serverMeta.city || tzFallback.city || '').slice(0, 100),
    timezone: timezone.slice(0, 80),
    referrer: referrerLabel.slice(0, 256),
    source: sourceLabel.slice(0, 120),
    device: serverMeta.device || detectClientDevice(),
  };
}

export interface DistributionRow {
  key: string;
  label: string;
  sublabel?: string;
  count: number;
  percentage: number;
}

export interface DailyClickPoint {
  dateKey: string;
  label: string;
  count: number;
}

export function buildGeoDistribution<
  T extends { country: string; countryCode: string; region: string; city: string },
>(events: T[], mode: 'country' | 'city'): DistributionRow[] {
  const counts = new Map<string, { label: string; sublabel?: string; count: number }>();
  const total = events.length;
  if (total === 0) return [];

  for (const ev of events) {
    if (mode === 'country') {
      const key = ev.country || 'Unknown Region';
      const current = counts.get(key) || {
        label: key,
        sublabel: ev.countryCode || undefined,
        count: 0,
      };
      current.count += 1;
      counts.set(key, current);
    } else {
      const cityPart = ev.city || ev.region || 'Unspecified City';
      const key = `${cityPart}__${ev.country}`;
      const current = counts.get(key) || {
        label: cityPart,
        sublabel: ev.country,
        count: 0,
      };
      current.count += 1;
      counts.set(key, current);
    }
  }

  return Array.from(counts.entries())
    .map(([key, val]) => ({
      key,
      label: val.label,
      sublabel: val.sublabel,
      count: val.count,
      percentage: Math.round((val.count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function buildReferrerDistribution(
  events: ShortLinkClickEvent[],
  mode: 'referrer' | 'source'
): DistributionRow[] {
  const counts = new Map<string, { label: string; sublabel?: string; count: number }>();
  const total = events.length;
  if (total === 0) return [];

  for (const ev of events) {
    if (mode === 'referrer') {
      const key = ev.referrer || 'Direct';
      const current = counts.get(key) || {
        label: key,
        sublabel: ev.source,
        count: 0,
      };
      current.count += 1;
      counts.set(key, current);
    } else {
      const key = ev.source || 'Direct / Workspace';
      const current = counts.get(key) || {
        label: key,
        count: 0,
      };
      current.count += 1;
      counts.set(key, current);
    }
  }

  return Array.from(counts.entries())
    .map(([key, val]) => ({
      key,
      label: val.label,
      sublabel: val.sublabel,
      count: val.count,
      percentage: Math.round((val.count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function buildDeviceDistribution<T extends { device: ClickDeviceType }>(
  events: T[]
): DistributionRow[] {
  const counts = new Map<string, number>();
  const total = events.length;
  if (total === 0) return [];

  for (const ev of events) {
    const dev = ev.device || 'Desktop';
    counts.set(dev, (counts.get(dev) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({
      key: label,
      label,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);
}

export function buildOsDistribution(events: QrScanEvent[]): DistributionRow[] {
  const counts = new Map<string, number>();
  const total = events.length;
  if (total === 0) return [];

  for (const ev of events) {
    const os = ev.os || 'Other';
    counts.set(os, (counts.get(os) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({
      key: label,
      label,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);
}

export function buildBrowserDistribution(events: QrScanEvent[]): DistributionRow[] {
  const counts = new Map<string, number>();
  const total = events.length;
  if (total === 0) return [];

  for (const ev of events) {
    const browser = ev.browser || 'Other';
    counts.set(browser, (counts.get(browser) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({
      key: label,
      label,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);
}

export function buildQrChannelDistribution(events: QrScanEvent[]): DistributionRow[] {
  const counts = new Map<string, number>();
  const total = events.length;
  if (total === 0) return [];

  for (const ev of events) {
    const ch = ev.channel || 'Direct QR Test Scan';
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({
      key: label,
      label,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);
}

export function buildDailyClickTrend(
  events: ShortLinkClickEvent[],
  dayCount: number
): DailyClickPoint[] {
  return buildDailyTimestampTrend(
    events.map((e) => e.clickedAt),
    dayCount
  );
}

export function buildDailyScanTrend(events: QrScanEvent[], dayCount: number): DailyClickPoint[] {
  return buildDailyTimestampTrend(
    events.map((e) => e.scannedAt),
    dayCount
  );
}

function buildDailyTimestampTrend(timestamps: string[], dayCount: number): DailyClickPoint[] {
  const now = new Date();
  const buckets = new Map<string, DailyClickPoint>();

  for (let i = dayCount - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;
    const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    buckets.set(dateKey, { dateKey, label, count: 0 });
  }

  for (const ts of timestamps) {
    const parsed = new Date(ts);
    if (Number.isNaN(parsed.getTime())) continue;
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    const key = `${yyyy}-${mm}-${dd}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
    }
  }

  return Array.from(buckets.values());
}
