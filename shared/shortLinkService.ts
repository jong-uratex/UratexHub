import type { ShortLinkClickEvent } from '../src/types/suite';
import type { SqlDatabase } from './sqlTypes';
import {
  deriveLinkTitle,
  sanitizeShortSlug,
  validateDestinationUrl,
} from './shortenerLogic';
import {
  createShortLink,
  getOwnedShortLink,
  listShortLinkClicks,
  saveYourlsShortLink,
  SlugConflictError,
  syncShortLinkClicksCount,
  ValidationError,
  type CreateShortLinkInput,
  type CreateShortLinkResult,
} from './suiteRepository';
import {
  fetchYourlsUrlStats,
  resolveYourlsConfig,
  shortenWithYourls,
  YourlsApiError,
  YourlsConfigError,
  YourlsConflictError,
  type FetchLike,
} from './yourlsClient';

export interface ShortenerEnv {
  YOURLS_API_URL?: string;
  YOURLS_SIGNATURE?: string;
}

export async function createShortLinkWithProvider(
  db: SqlDatabase,
  userId: string,
  origin: string,
  input: CreateShortLinkInput,
  env: ShortenerEnv,
  fetchFn: FetchLike = fetch
): Promise<CreateShortLinkResult> {
  const provider =
    input.provider === 'portable'
      ? 'portable'
      : input.provider === 'native'
      ? 'native'
      : 'yourls';

  if (provider === 'portable' || provider === 'native') {
    return createShortLink(db, userId, origin, { ...input, provider });
  }

  const originalUrl = validateDestinationUrl(input.url);
  if (!originalUrl) {
    throw new ValidationError('Please enter a valid http:// or https:// destination URL.');
  }

  const requestedSlugRaw = typeof input.slug === 'string' ? input.slug.trim() : '';
  let cleanKeyword: string | undefined;
  if (requestedSlugRaw) {
    const sanitized = sanitizeShortSlug(requestedSlugRaw);
    if (!sanitized) {
      throw new ValidationError(
        'Custom slug must be 2–64 characters using letters, numbers, hyphens, or underscores, and cannot use reserved words.'
      );
    }
    cleanKeyword = sanitized;
  }

  const title = deriveLinkTitle(input.title, originalUrl);
  const config = resolveYourlsConfig(env);

  try {
    const shortened = await shortenWithYourls(
      config,
      {
        url: originalUrl,
        keyword: cleanKeyword,
        title,
      },
      fetchFn
    );

    return saveYourlsShortLink(db, userId, {
      originalUrl,
      shortUrl: shortened.shortUrl,
      slug: shortened.slug,
      title: shortened.title || title,
      alreadyExisted: shortened.alreadyExisted,
    });
  } catch (err: unknown) {
    if (err instanceof YourlsConflictError) {
      throw new SlugConflictError(err.message);
    }
    throw err;
  }
}

export async function getShortLinkClicksWithSync(
  db: SqlDatabase,
  userId: string,
  linkId: string,
  env: ShortenerEnv,
  fetchFn: FetchLike = fetch
): Promise<{ events: ShortLinkClickEvent[]; totalClicks?: number }> {
  const config = resolveYourlsConfig(env);
  const [link, events] = await Promise.all([
    getOwnedShortLink(db, userId, linkId, config.origin),
    listShortLinkClicks(db, userId, linkId),
  ]);

  if (!link) {
    return { events: [] };
  }

  let totalClicks = link.clicks;
  if (link.provider === 'yourls' && config.signature) {
    const remoteClicks = await fetchYourlsUrlStats(config, link.shortUrl, fetchFn);
    if (remoteClicks !== null && remoteClicks > link.clicks) {
      totalClicks = remoteClicks;
      await syncShortLinkClicksCount(db, userId, link.id, remoteClicks);
    }
  }

  return { events, totalClicks };
}

export { YourlsApiError, YourlsConfigError };
