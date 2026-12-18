import type { ActivityEntry } from '../../src/types/suite';
import { addActivity } from '../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const body = await parseJsonBody<Omit<ActivityEntry, 'id' | 'timestamp'>>(context.request);
    if (!body || typeof body.action !== 'string') {
      return jsonResponse({ error: 'Invalid activity payload.' }, 400);
    }

    const entry = await addActivity(
      db,
      user.uid,
      {
        tool: body.tool,
        action: body.action,
        detail: typeof body.detail === 'string' ? body.detail : '',
      },
      getAuditMeta(context.request)
    );
    return jsonResponse({ entry }, 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to log activity.' },
      500
    );
  }
};
