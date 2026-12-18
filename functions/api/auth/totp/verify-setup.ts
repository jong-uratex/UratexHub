import {
  confirmTotpEnrollment,
  InvalidCredentialsError,
  ValidationError,
} from '../../../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  jsonResponse,
  parseJsonBody,
  requireReadyDb,
  type PagesContext,
} from '../../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const body = await parseJsonBody<{ code?: unknown }>(context.request);
    const result = await confirmTotpEnrollment(
      db,
      user.uid,
      body.code,
      getAuditMeta(context.request)
    );
    return jsonResponse(result, 200);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    if (err instanceof ValidationError) {
      return jsonResponse({ error: err.message }, 400);
    }
    if (err instanceof InvalidCredentialsError) {
      return jsonResponse({ error: err.message }, 401);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to verify authenticator setup.' },
      500
    );
  }
};
