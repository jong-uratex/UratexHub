import type {
  ActivityEntry,
  ClickDeviceType,
  EmployeeProfile,
  PublicBusinessCard,
  QrOsType,
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
  SignatureProfile,
  SuiteMetrics,
} from '../types/suite';

export interface AuthUser {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  photoURL: string;
}

export interface UserSuiteWorkspace {
  metrics: SuiteMetrics;
  qrHistory: SavedQrItem[];
  shortLinks: ShortenedLinkItem[];
  signatureProfile: SignatureProfile;
  employeeProfile: EmployeeProfile;
  activity: ActivityEntry[];
}

export interface CreateShortLinkPayload {
  url: string;
  title?: string;
  slug?: string;
  provider?: 'yourls' | 'native' | 'portable';
  portableShortUrl?: string;
}

export interface CreateShortLinkResponse {
  link: ShortenedLinkItem;
  alreadyExisted: boolean;
}

export class SlugConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SlugConflictError';
  }
}

export class UnauthorizedSessionError extends Error {
  constructor(message = 'Your session has expired. Please sign in again.') {
    super(message);
    this.name = 'UnauthorizedSessionError';
  }
}

// Held strictly in JS memory (never persisted to localStorage or sessionStorage)
let inMemorySessionToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setSessionToken(token: string | null): void {
  inMemorySessionToken = token && token.trim() ? token.trim() : null;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean } = {}
): Promise<T> {
  const { requireAuth = true, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');

  if (rest.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (requireAuth) {
    if (!inMemorySessionToken) {
      throw new UnauthorizedSessionError();
    }
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  } else if (inMemorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }

  const res = await fetch(path, {
    ...rest,
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(
        `Unexpected response from ${path} (${res.status}). Check that API routes are running.`
      );
    }
  }

  if (res.status === 401 && requireAuth) {
    inMemorySessionToken = null;
    onUnauthorizedHandler?.();
    throw new UnauthorizedSessionError(
      typeof data.error === 'string' ? data.error : 'Unauthorized session.'
    );
  }

  if (res.status === 409 && data.code === 'SLUG_CONFLICT') {
    throw new SlugConflictError(
      typeof data.error === 'string'
        ? data.error
        : 'This custom link slug is already in use.'
    );
  }

  if (!res.ok) {
    const message =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed with status ${res.status}.`;
    throw new Error(message);
  }

  return data as unknown as T;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  displayName?: string;
}

export async function loginWithPassword(
  payload: LoginPayload
): Promise<{ sessionToken: string; user: AuthUser }> {
  return apiRequest<{ sessionToken: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    requireAuth: false,
    body: JSON.stringify(payload),
  });
}

export async function registerAccount(
  payload: RegisterPayload
): Promise<{ sessionToken: string; user: AuthUser }> {
  return apiRequest<{ sessionToken: string; user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    requireAuth: false,
    body: JSON.stringify(payload),
  });
}

export async function logoutSession(): Promise<void> {
  if (!inMemorySessionToken) return;
  const token = inMemorySessionToken;
  inMemorySessionToken = null;
  try {
    await fetch('/api/auth/session', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
  } catch {
    // Best-effort server logout
  }
}

export async function loadUserSuiteWorkspace(): Promise<UserSuiteWorkspace> {
  return apiRequest<UserSuiteWorkspace>('/api/workspace', { method: 'GET' });
}

export async function saveEmployeeProfileAndCard(
  profile: EmployeeProfile
): Promise<EmployeeProfile> {
  return apiRequest<EmployeeProfile>('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export async function fetchPublicBusinessCard(
  cardSlug: string
): Promise<PublicBusinessCard | null> {
  const cleanSlug = cardSlug.trim().toLowerCase();
  if (!cleanSlug) return null;
  try {
    const res = await fetch(`/api/cards/${encodeURIComponent(cleanSlug)}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return (await res.json()) as PublicBusinessCard;
  } catch {
    return null;
  }
}

export async function saveSignatureProfileDoc(
  profile: SignatureProfile
): Promise<SignatureProfile> {
  return apiRequest<SignatureProfile>('/api/signature', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export async function createShortLinkApi(
  payload: CreateShortLinkPayload
): Promise<CreateShortLinkResponse> {
  return apiRequest<CreateShortLinkResponse>('/api/links', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteShortLinkDoc(linkId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/links/${encodeURIComponent(linkId)}`, {
    method: 'DELETE',
  });
}

export async function recordShortLinkClickEventDoc(
  linkId: string,
  eventData: {
    country: string;
    countryCode: string;
    region: string;
    city: string;
    timezone: string;
    referrer: string;
    source: string;
    device: ClickDeviceType;
  }
): Promise<ShortLinkClickEvent> {
  const res = await apiRequest<{ event: ShortLinkClickEvent }>(
    `/api/links/${encodeURIComponent(linkId)}/clicks`,
    {
      method: 'POST',
      body: JSON.stringify(eventData),
    }
  );
  return res.event;
}

export async function fetchShortLinkAnalytics(
  linkId: string
): Promise<{ events: ShortLinkClickEvent[]; totalClicks?: number }> {
  const res = await apiRequest<{ events: ShortLinkClickEvent[]; totalClicks?: number }>(
    `/api/links/${encodeURIComponent(linkId)}/clicks`,
    { method: 'GET' }
  );
  return {
    events: res.events || [],
    totalClicks: typeof res.totalClicks === 'number' ? res.totalClicks : undefined,
  };
}

export async function fetchShortLinkClickEvents(
  linkId: string
): Promise<ShortLinkClickEvent[]> {
  const res = await fetchShortLinkAnalytics(linkId);
  return res.events;
}

export async function saveQrPresetDoc(item: SavedQrItem): Promise<SavedQrItem> {
  const res = await apiRequest<{ preset: SavedQrItem }>('/api/qr', {
    method: 'POST',
    body: JSON.stringify(item),
  });
  return res.preset;
}

export async function linkQrPresetShortUrlDoc(
  presetId: string,
  shortUrl: string,
  shortLinkId?: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/qr/${encodeURIComponent(presetId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ shortUrl, shortLinkId }),
  });
}

export async function recordQrScanEventDoc(
  presetId: string,
  eventData: {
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
): Promise<QrScanEvent> {
  const res = await apiRequest<{ event: QrScanEvent }>(
    `/api/qr/${encodeURIComponent(presetId)}/scans`,
    {
      method: 'POST',
      body: JSON.stringify(eventData),
    }
  );
  return res.event;
}

export async function fetchQrScanEvents(presetId: string): Promise<QrScanEvent[]> {
  const res = await apiRequest<{ events: QrScanEvent[] }>(
    `/api/qr/${encodeURIComponent(presetId)}/scans`,
    { method: 'GET' }
  );
  return res.events || [];
}

export async function deleteQrPresetDoc(presetId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/qr/${encodeURIComponent(presetId)}`, {
    method: 'DELETE',
  });
}

export async function incrementMetricDoc(metricKey: keyof SuiteMetrics): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/metrics', {
    method: 'POST',
    body: JSON.stringify({ metricKey }),
  });
}

export async function addActivityDoc(
  entry: Omit<ActivityEntry, 'id' | 'timestamp'>
): Promise<ActivityEntry> {
  const res = await apiRequest<{ entry: ActivityEntry }>('/api/activity', {
    method: 'POST',
    body: JSON.stringify(entry),
  });
  return res.entry;
}
