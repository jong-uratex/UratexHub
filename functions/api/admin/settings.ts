import {
  ForbiddenError,
  getAppSettings,
  updateAppSettings,
  ValidationError,
} from '../../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  isAdminAuthorized,
  jsonResponse,
  parseJsonBody,
  requireReadyDb,
  type PagesContext,
} from '../../_lib/cfContext';
import type { AppSettings } from '../../../src/types/suite';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
    if (!isAdminAuthorized(user)) {
      return jsonResponse({ error: 'Administrator access required.' }, 403);
    }

    const settings = await getAppSettings(db);
    return jsonResponse({
      settings,
      environment: {
        yourlsConfigured: Boolean(context.env.YOURLS_SIGNATURE?.trim()),
        yourlsApiUrl: context.env.YOURLS_API_URL?.trim() || 'https://utx.ph/yourls-api.php',
      },
    });
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to load admin settings.' },
      500
    );
  }
};

export const onRequestPut = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
    if (!isAdminAuthorized(user)) {
      return jsonResponse({ error: 'Administrator access required.' }, 403);
    }

    const body = await parseJsonBody<Partial<AppSettings>>(context.request);
    const settings = await updateAppSettings(db, user, body, getAuditMeta(context.request));
    return jsonResponse({ settings }, 200);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    if (err instanceof ValidationError) {
      return jsonResponse({ error: err.message }, 400);
    }
    if (err instanceof ForbiddenError) {
      return jsonResponse({ error: err.message }, 403);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to save admin settings.' },
      500
    );
  }
};
