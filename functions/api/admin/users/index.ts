import { ForbiddenError, listAdminUsers } from '../../../../shared/suiteRepository';
import {
  authenticateRequest,
  isAdminAuthorized,
  jsonResponse,
  requireReadyDb,
  type PagesContext,
} from '../../../_lib/cfContext';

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

    const users = await listAdminUsers(db, user);
    return jsonResponse({ users }, 200);
  } catch (err: unknown) {
    if (err instanceof ForbiddenError) {
      return jsonResponse({ error: err.message }, 403);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to list workspace users.' },
      500
    );
  }
};
