import { sha256Hex } from '../../../shared/crypto';
import {
  deleteSession,
  getSessionUser,
  recordAuditEvent,
} from '../../../shared/suiteRepository';
import {
  authenticateRequest,
  extractBearerToken,
  getAuditMeta,
  jsonResponse,
  requireDb,
  type PagesContext,
} from '../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
    return jsonResponse({ user });
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to verify session.' },
      500
    );
  }
};

export const onRequestDelete = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const token = extractBearerToken(context.request);
    if (token) {
      const hash = await sha256Hex(token);
      const user = await getSessionUser(db, hash).catch(() => null);
      await deleteSession(db, hash);
      if (user) {
        await recordAuditEvent(db, {
          user,
          category: 'auth',
          eventType: 'logout',
          action: 'Signed Out of Workspace',
          detail: user.email,
          status: 'success',
          meta: getAuditMeta(context.request),
        });
      }
    }
    return jsonResponse({ ok: true });
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to close session.' },
      500
    );
  }
};
