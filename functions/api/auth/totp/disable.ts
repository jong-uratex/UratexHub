import {
  disableTotpEnrollment,
  ForbiddenError,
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

    const body = await parseJsonBody<{ password?: unknown; code?: unknown }>(context.request);
    const updatedUser = await disableTotpEnrollment(
      db,
      user.uid,
      body.password,
      body.code,
      getAuditMeta(context.request)
    );
    return jsonResponse({ user: updatedUser }, 200);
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
    if (err instanceof ForbiddenError) {
      return jsonResponse({ error: err.message }, 403);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to disable authenticator.' },
      500
    );
  }
};
