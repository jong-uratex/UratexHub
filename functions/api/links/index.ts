import {
  createShortLinkWithProvider,
  YourlsApiError,
  YourlsConfigError,
} from '../../../shared/shortLinkService';
import { SlugConflictError, ValidationError } from '../../../shared/suiteRepository';
import {
  authenticateRequest,
  getRequestOrigin,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const body = await parseJsonBody<{
      url?: unknown;
      title?: unknown;
      slug?: unknown;
      provider?: unknown;
      portableShortUrl?: unknown;
    }>(context.request);

    const origin = getRequestOrigin(context.request, context.env);
    const result = await createShortLinkWithProvider(db, user.uid, origin, body, {
      YOURLS_API_URL: context.env.YOURLS_API_URL,
      YOURLS_SIGNATURE: context.env.YOURLS_SIGNATURE,
    });
    return jsonResponse(result, result.alreadyExisted ? 200 : 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    if (err instanceof ValidationError) {
      return jsonResponse({ error: err.message }, 400);
    }
    if (err instanceof SlugConflictError) {
      return jsonResponse({ error: err.message, code: 'SLUG_CONFLICT' }, 409);
    }
    if (err instanceof YourlsConfigError) {
      return jsonResponse({ error: err.message }, 503);
    }
    if (err instanceof YourlsApiError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to create short link.' },
      500
    );
  }
};
