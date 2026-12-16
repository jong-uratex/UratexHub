import type { ClickDeviceType } from '../../../../src/types/suite';
import { getShortLinkClicksWithSync } from '../../../../shared/shortLinkService';
import { recordShortLinkClick } from '../../../../shared/suiteRepository';
import {
  authenticateRequest,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext<{ id: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const { events, totalClicks } = await getShortLinkClicksWithSync(
      db,
      user.uid,
      context.params.id || '',
      {
        YOURLS_API_URL: context.env.YOURLS_API_URL,
        YOURLS_SIGNATURE: context.env.YOURLS_SIGNATURE,
      }
    );
    return jsonResponse({ events, totalClicks });
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to load click events.' },
      500
    );
  }
};

export const onRequestPost = async (context: PagesContext<{ id: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const body = await parseJsonBody<{
      country?: string;
      countryCode?: string;
      region?: string;
      city?: string;
      timezone?: string;
      referrer?: string;
      source?: string;
      device?: ClickDeviceType;
    }>(context.request);

    const event = await recordShortLinkClick(db, user.uid, context.params.id || '', body);
    if (!event) {
      return jsonResponse({ error: 'Short link not found.' }, 404);
    }
    return jsonResponse({ event }, 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to record click.' },
      500
    );
  }
};
