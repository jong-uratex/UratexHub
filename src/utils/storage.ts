import {
  ActivityEntry,
  SavedQrItem,
  ShortenedLinkItem,
  SignatureProfile,
  SuiteMetrics,
} from '../types/suite';

const KEYS = {
  METRICS: 'uratex_suite_metrics_v1',
  QR_HISTORY: 'uratex_suite_qr_history_v1',
  SHORT_LINKS: 'uratex_suite_short_links_v1',
  SIGNATURE: 'uratex_suite_signature_v1',
  ACTIVITY: 'uratex_suite_activity_v1',
  THEME: 'uratex_suite_theme_v1',
};

const DEFAULT_METRICS: SuiteMetrics = {
  qrGenerated: 3,
  linksShortened: 3,
  signaturesCreated: 1,
  logosDownloaded: 4,
};

const DEFAULT_QR_HISTORY: SavedQrItem[] = [
  {
    id: 'qr-seed-1',
    label: 'Uratex Official Website',
    type: 'url',
    payload: 'https://www.uratex.com.ph',
    fgColor: '#0054A6',
    bgColor: '#FFFFFF',
    includeLogo: true,
    createdAt: '2026-12-08T09:15:00.000Z',
  },
  {
    id: 'qr-seed-2',
    label: 'Guest Showroom Wi-Fi',
    type: 'wifi',
    payload: 'WIFI:T:WPA;S:Uratex-Showroom-Guest;P:SleepSpecialist2026;;',
    fgColor: '#0F172A',
    bgColor: '#FFFFFF',
    includeLogo: false,
    createdAt: '2026-12-08T14:30:00.000Z',
  },
];

const DEFAULT_LINKS: ShortenedLinkItem[] = [
  {
    id: 'lnk-seed-1',
    title: 'Uratex Sleep Catalog 2026',
    originalUrl: 'https://www.uratex.com.ph/pages/mattresses?utm_source=showroom&utm_medium=qr',
    shortUrl: `${typeof window !== 'undefined' ? window.location.origin : 'https://suite.uratex.com.ph'}/?u=aHR0cHM6Ly93d3cudXJhdGV4LmNvbS5waC9wYWdlcy9tYXR0cmVzc2VzP3V0bV9zb3VyY2U9c2hvd3Jvb20mdXRtX21lZGl1bT1xcg`,
    slug: 'sleep-catalog',
    provider: 'portable',
    clicks: 42,
    createdAt: '2026-12-07T11:20:00.000Z',
  },
  {
    id: 'lnk-seed-2',
    title: 'Showroom Locator Directory',
    originalUrl: 'https://www.uratex.com.ph/pages/store-locator',
    shortUrl: `${typeof window !== 'undefined' ? window.location.origin : 'https://suite.uratex.com.ph'}/?u=aHR0cHM6Ly93d3cudXJhdGV4LmNvbS5waC9wYWdlcy9zdG9yZS1sb2NhdG9y`,
    slug: 'showrooms',
    provider: 'portable',
    clicks: 19,
    createdAt: '2026-12-08T08:05:00.000Z',
  },
  {
    id: 'lnk-seed-3',
    title: 'Monoblock Institutional Guide',
    originalUrl: 'https://www.uratex.com.ph/collections/monoblock-chairs',
    shortUrl: `${typeof window !== 'undefined' ? window.location.origin : 'https://suite.uratex.com.ph'}/?u=aHR0cHM6Ly93d3cudXJhdGV4LmNvbS5waC9jb2xsZWN0aW9ucy9tb25vYmxvY2stY2hhaXJz`,
    slug: 'monoblock',
    provider: 'portable',
    clicks: 27,
    createdAt: '2026-12-09T07:45:00.000Z',
  },
];

export const DEFAULT_SIGNATURE_PROFILE: SignatureProfile = {
  fullName: '',
  jobTitle: '',
  department: '',
  contactNumber: '',
  email: '',
  company: 'MULTIFLEX RNC PHILS., INC.',
  address:
    'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila',
};

const DEFAULT_ACTIVITY: ActivityEntry[] = [
  {
    id: 'act-1',
    tool: 'logos',
    action: 'Exported Primary Blue Wordmark (SVG)',
    detail: '2048px vector asset pack',
    timestamp: '2026-12-09T10:12:00.000Z',
  },
  {
    id: 'act-2',
    tool: 'shortener',
    action: 'Shortened Monoblock Institutional Guide',
    detail: 'Portable redirect link created',
    timestamp: '2026-12-09T07:45:00.000Z',
  },
  {
    id: 'act-3',
    tool: 'qr',
    action: 'Generated Uratex Official Website QR',
    detail: 'URL payload · 1024px PNG',
    timestamp: '2026-12-08T14:30:00.000Z',
  },
];

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadMetrics(): SuiteMetrics {
  return safeParse(localStorage.getItem(KEYS.METRICS), DEFAULT_METRICS);
}

export function saveMetrics(metrics: SuiteMetrics): void {
  localStorage.setItem(KEYS.METRICS, JSON.stringify(metrics));
}

export function incrementMetric(key: keyof SuiteMetrics): SuiteMetrics {
  const current = loadMetrics();
  const next = { ...current, [key]: current[key] + 1 };
  saveMetrics(next);
  return next;
}

export function loadQrHistory(): SavedQrItem[] {
  return safeParse(localStorage.getItem(KEYS.QR_HISTORY), DEFAULT_QR_HISTORY);
}

export function saveQrHistory(items: SavedQrItem[]): void {
  localStorage.setItem(KEYS.QR_HISTORY, JSON.stringify(items));
}

export function loadShortLinks(): ShortenedLinkItem[] {
  return safeParse(localStorage.getItem(KEYS.SHORT_LINKS), DEFAULT_LINKS);
}

export function saveShortLinks(items: ShortenedLinkItem[]): void {
  localStorage.setItem(KEYS.SHORT_LINKS, JSON.stringify(items));
}

export function loadSignatureProfile(): SignatureProfile {
  return safeParse(localStorage.getItem(KEYS.SIGNATURE), DEFAULT_SIGNATURE_PROFILE);
}

export function saveSignatureProfile(profile: SignatureProfile): void {
  localStorage.setItem(KEYS.SIGNATURE, JSON.stringify(profile));
}

export function loadActivity(): ActivityEntry[] {
  return safeParse(localStorage.getItem(KEYS.ACTIVITY), DEFAULT_ACTIVITY);
}

export function pushActivity(entry: Omit<ActivityEntry, 'id' | 'timestamp'>): ActivityEntry[] {
  const list = loadActivity();
  const next: ActivityEntry[] = [
    {
      ...entry,
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    },
    ...list,
  ].slice(0, 20);
  localStorage.setItem(KEYS.ACTIVITY, JSON.stringify(next));
  return next;
}

export function loadThemePreference(): 'light' | 'dark' {
  const stored = localStorage.getItem(KEYS.THEME);
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  localStorage.setItem(KEYS.THEME, theme);
}

export function encodePortableUrl(url: string): string {
  const bytes = new TextEncoder().encode(url);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePortableUrl(encoded: string): string | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoded = new TextDecoder().decode(bytes);
    if (decoded.startsWith('http://') || decoded.startsWith('https://')) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}
