import {
  ForbiddenError,
  updateUserRole,
  ValidationError,
} from '../../../../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  isAdminAuthorized,
  jsonResponse,
  parseJsonBody,
  requireReadyDb,
  type PagesContext,
} from '../../../../_lib/cfContext';

export const onRequestPatch = async (
  context: PagesContext<{ id: string }>
): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
    if (!isAdminAuthorized(user)) {
      return jsonResponse({ error: 'Administrator access required.' }, 403);
    }

    const targetUid = decodeURIComponent(context.params.id || '');
    const body = await parseJsonBody<{ role?: unknown }>(context.request);
    const updatedUser = await updateUserRole(
      db,
      user,
      targetUid,
      body.role,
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
    if (err instanceof ForbiddenError) {
      return jsonResponse({ error: err.message }, 403);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to update user level.' },
      500
    );
  }
};
