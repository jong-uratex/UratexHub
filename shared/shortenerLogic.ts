export type ClientDeviceType = 'Desktop' | 'Mobile' | 'Tablet' | 'Other';
export type ClientOsType = 'iOS' | 'Android' | 'Windows' | 'macOS' | 'Linux' | 'Other';

export interface RequestClientContext {
  countryCode: string;
  country: string;
  region: string;
  city: string;
  timezone: string;
  device: ClientDeviceType;
  os: ClientOsType;
  browser: string;
  referrerHost: string;
  source: string;
}

const SLUG_CHARSET = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
const CUSTOM_SLUG_PATTERN = /^[a-zA-Z0-9_-]{2,64}$/;
const RESERVED_SLUGS = new Set([
  'api',
  's',
  'card',
  'assets',
  'favicon.ico',
  'index.html',
  'robots.txt',
  'sitemap.xml',
]);

export function validateDestinationUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#].*)?$/i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || parsed.hostname.length > 255) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeShortSlug(rawSlug: unknown): string | null {
  if (typeof rawSlug !== 'string') return null;
  const cleaned = rawSlug
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');

  if (!cleaned) return null;
  if (!CUSTOM_SLUG_PATTERN.test(cleaned)) return null;
  if (RESERVED_SLUGS.has(cleaned.toLowerCase())) return null;
  return cleaned;
}

export function generateShortSlug(length = 6): string {
  const safeLength = Math.max(4, Math.min(16, Math.floor(length)));
  const randomBytes = new Uint8Array(safeLength);
  globalThis.crypto.getRandomValues(randomBytes);
  let out = '';
  for (let i = 0; i < safeLength; i += 1) {
    out += SLUG_CHARSET[randomBytes[i] % SLUG_CHARSET.length];
  }
  return out;
}

export function buildShortUrl(origin: string, slug: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/s/${encodeURIComponent(slug)}`;
}

export function deriveLinkTitle(rawTitle: unknown, destinationUrl: string): string {
  if (typeof rawTitle === 'string' && rawTitle.trim()) {
    return rawTitle.trim().slice(0, 120);
  }
  try {
    const parsed = new URL(destinationUrl);
    const host = parsed.hostname.replace(/^www\./, '');
    const pathPart = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.slice(0, 24) : '';
    return `${host}${pathPart}`.slice(0, 120) || 'Shortened Link';
  } catch {
    return 'Shortened Link';
  }
}

export function classifyReferrerSource(
  referrerHost: string,
  utmSource = '',
  utmMedium = ''
): string {
  if (utmSource || utmMedium) {
    const parts = [utmSource.trim(), utmMedium.trim()].filter(Boolean).join(' / ');
    return `UTM: ${parts}`.slice(0, 120);
  }
  const normalized = referrerHost.toLowerCase();
  if (!normalized || normalized === 'localhost') {
    return 'Direct / Short Link';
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

export function classifyRequestContext(
  readHeader: (name: string) => string | null | undefined,
  destinationUrl = ''
): RequestClientContext {
  const cleanHeader = (name: string): string => {
    const raw = readHeader(name);
    return typeof raw === 'string' ? raw.trim() : '';
  };

  const decodeHeader = (raw: string): string => {
    if (!raw) return '';
    try {
      return decodeURIComponent(raw).slice(0, 100);
    } catch {
      return raw.slice(0, 100);
    }
  };

  const rawCountry = (
    cleanHeader('cf-ipcountry') ||
    cleanHeader('x-appengine-country') ||
    cleanHeader('x-vercel-ip-country') ||
    cleanHeader('x-country-code')
  ).toUpperCase();

  const countryCode =
    /^[A-Z]{2}$/.test(rawCountry) &&
    rawCountry !== 'XX' &&
    rawCountry !== 'ZZ' &&
    rawCountry !== 'T1'
      ? rawCountry
      : '';

  let country = '';
  if (countryCode && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
    try {
      country = new Intl.DisplayNames(['en'], { type: 'region' }).of(countryCode) || countryCode;
    } catch {
      country = countryCode;
    }
  }

  const city = decodeHeader(
    cleanHeader('cf-ipcity') ||
      cleanHeader('x-appengine-city') ||
      cleanHeader('x-vercel-ip-city')
  );
  const region = decodeHeader(
    cleanHeader('cf-region') ||
      cleanHeader('x-appengine-region') ||
      cleanHeader('x-vercel-ip-country-region')
  );
  const timezone = decodeHeader(cleanHeader('cf-timezone')).slice(0, 80);

  const ua = cleanHeader('user-agent').toLowerCase();
  let device: ClientDeviceType = 'Desktop';
  if (!ua) {
    device = 'Other';
  } else if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    device = 'Tablet';
  } else if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) {
    device = 'Mobile';
  }

  let os: ClientOsType = 'Other';
  if (/iphone|ipad|ipod/.test(ua)) os = 'iOS';
  else if (/android/.test(ua)) os = 'Android';
  else if (/windows nt|win64|wow64/.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/.test(ua)) os = 'macOS';
  else if (/linux/.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (/edg\//.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/.test(ua)) browser = 'Opera';
  else if (/chrome|crios/.test(ua) && !/edg\//.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/.test(ua)) browser = 'Firefox';
  else if (/safari/.test(ua) && !/chrome|crios/.test(ua)) browser = 'Safari';

  let referrerHost = '';
  const rawReferer = cleanHeader('referer');
  if (rawReferer) {
    try {
      referrerHost = new URL(rawReferer).hostname.replace(/^www\./, '').slice(0, 200);
    } catch {
      referrerHost = '';
    }
  }

  let utmSource = '';
  let utmMedium = '';
  if (destinationUrl) {
    try {
      const parsed = new URL(destinationUrl);
      utmSource = (parsed.searchParams.get('utm_source') || '').trim();
      utmMedium = (parsed.searchParams.get('utm_medium') || '').trim();
    } catch {
      // Ignore malformed URL
    }
  }

  const source = classifyReferrerSource(referrerHost, utmSource, utmMedium);

  return {
    countryCode,
    country,
    region,
    city,
    timezone,
    device,
    os,
    browser,
    referrerHost,
    source,
  };
}
