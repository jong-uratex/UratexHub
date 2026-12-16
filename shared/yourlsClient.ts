import { sanitizeShortSlug, validateDestinationUrl } from './shortenerLogic';

export const DEFAULT_YOURLS_API_URL = 'https://utx.ph/yourls-api.php';

export interface YourlsConfig {
  apiUrl: string;
  origin: string;
  hostname: string;
  signature: string;
}

export interface YourlsShortenInput {
  url: string;
  keyword?: string;
  title?: string;
}

export interface YourlsShortenResult {
  shortUrl: string;
  slug: string;
  title: string;
  alreadyExisted: boolean;
}

export class YourlsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YourlsConfigError';
  }
}

export class YourlsConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YourlsConflictError';
  }
}

export class YourlsApiError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'YourlsApiError';
    this.status = status;
  }
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function validateYourlsApiUrl(rawUrl?: string): URL {
  const candidate = (rawUrl || DEFAULT_YOURLS_API_URL).trim() || DEFAULT_YOURLS_API_URL;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new YourlsConfigError('YOURLS_API_URL is not a valid URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new YourlsConfigError('YOURLS_API_URL must use http:// or https://.');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new YourlsConfigError('YOURLS_API_URL cannot point to a private or loopback address.');
  }
  return parsed;
}

export function resolveYourlsConfig(env: {
  YOURLS_API_URL?: string;
  YOURLS_SIGNATURE?: string;
}): YourlsConfig {
  const parsed = validateYourlsApiUrl(env.YOURLS_API_URL);
  return {
    apiUrl: parsed.toString(),
    origin: parsed.origin,
    hostname: parsed.hostname.toLowerCase(),
    signature: (env.YOURLS_SIGNATURE || '').trim(),
  };
}

export function isYourlsUrl(rawUrl: string, yourlsOrigin = 'https://utx.ph'): boolean {
  try {
    const parsed = new URL(rawUrl);
    const target = new URL(yourlsOrigin);
    return parsed.hostname.toLowerCase() === target.hostname.toLowerCase();
  } catch {
    return false;
  }
}

export type FetchLike = typeof fetch;

export async function shortenWithYourls(
  config: YourlsConfig,
  input: YourlsShortenInput,
  fetchFn: FetchLike = fetch
): Promise<YourlsShortenResult> {
  if (!config.signature) {
    throw new YourlsConfigError(
      'YOURLS_SIGNATURE is not configured on the server. Add YOURLS_SIGNATURE in environment variables or switch to Portable Link.'
    );
  }

  const safeTargetUrl = validateDestinationUrl(input.url);
  if (!safeTargetUrl) {
    throw new YourlsApiError('Please enter a valid http:// or https:// destination URL.', 400);
  }

  const params = new URLSearchParams();
  params.set('signature', config.signature);
  params.set('action', 'shorturl');
  params.set('format', 'json');
  params.set('url', safeTargetUrl);

  const cleanKeyword = input.keyword ? sanitizeShortSlug(input.keyword) : null;
  if (cleanKeyword) {
    params.set('keyword', cleanKeyword);
  }
  if (input.title && input.title.trim()) {
    params.set('title', input.title.trim().slice(0, 120));
  }

  let response: Response;
  try {
    response = await fetchFn(config.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json',
      },
      body: params.toString(),
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(10000)
        : undefined,
    });
  } catch (err: unknown) {
    throw new YourlsApiError(
      err instanceof Error && err.name === 'TimeoutError'
        ? 'YOURLS API timed out while shortening the link.'
        : 'Unable to reach the YOURLS API right now.',
      502
    );
  }

  const rawText = await response.text();
  let data: Record<string, unknown> = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      throw new YourlsApiError(
        `Unexpected non-JSON response from YOURLS API (HTTP ${response.status}).`,
        502
      );
    }
  }

  const message = typeof data.message === 'string' ? data.message : '';
  const code = typeof data.code === 'string' ? data.code : '';
  const status = typeof data.status === 'string' ? data.status.toLowerCase() : '';
  const statusCode = Number(data.statusCode ?? data.errorCode ?? response.status);

  if (
    statusCode === 403 ||
    /invalid signature|please log in|signature.*required/i.test(message)
  ) {
    throw new YourlsApiError(
      'YOURLS API authentication failed. Verify YOURLS_SIGNATURE on the server.',
      502
    );
  }

  if (
    code === 'error:keyword' ||
    /keyword.*already exists|short url.*already exists in database or is reserved/i.test(message)
  ) {
    throw new YourlsConflictError(
      cleanKeyword
        ? `The custom keyword "${cleanKeyword}" is already taken on ${config.hostname}. Please choose another slug.`
        : 'That custom keyword is already taken on YOURLS.'
    );
  }

  const rawShortUrl = typeof data.shorturl === 'string' ? data.shorturl.trim() : '';
  const safeShortUrl = validateDestinationUrl(rawShortUrl);

  if (safeShortUrl && (status === 'success' || code === 'error:url')) {
    const urlObj =
      data.url && typeof data.url === 'object' ? (data.url as Record<string, unknown>) : null;
    const returnedKeyword =
      urlObj && typeof urlObj.keyword === 'string' ? urlObj.keyword.trim() : '';
    let resolvedSlug = returnedKeyword;
    if (!resolvedSlug) {
      try {
        resolvedSlug = new URL(safeShortUrl).pathname.replace(/^\/+|\/+$/g, '');
      } catch {
        resolvedSlug = cleanKeyword || '';
      }
    }
    const returnedTitle =
      (typeof data.title === 'string' && data.title.trim()) ||
      (urlObj && typeof urlObj.title === 'string' && urlObj.title.trim()) ||
      input.title?.trim() ||
      'Shortened Link';

    return {
      shortUrl: safeShortUrl,
      slug: resolvedSlug || cleanKeyword || 'utx',
      title: returnedTitle.slice(0, 120),
      alreadyExisted: status !== 'success' || code === 'error:url',
    };
  }

  throw new YourlsApiError(
    message || `YOURLS API failed to shorten URL (status ${response.status}).`,
    response.status >= 400 && response.status < 500 ? response.status : 502
  );
}

export async function fetchYourlsUrlStats(
  config: YourlsConfig,
  shortUrlOrSlug: string,
  fetchFn: FetchLike = fetch
): Promise<number | null> {
  if (!config.signature || !shortUrlOrSlug.trim()) return null;

  const params = new URLSearchParams();
  params.set('signature', config.signature);
  params.set('action', 'url-stats');
  params.set('format', 'json');
  params.set('shorturl', shortUrlOrSlug.trim());

  try {
    const response = await fetchFn(config.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json',
      },
      body: params.toString(),
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(5000)
        : undefined,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    const link = data.link && typeof data.link === 'object'
      ? (data.link as Record<string, unknown>)
      : null;
    if (link && link.clicks !== undefined) {
      const n = Number(link.clicks);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
    }
    return null;
  } catch {
    return null;
  }
}
