import { ForbiddenError, listAdminAuditLogs } from '../../../shared/suiteRepository';
import {
  authenticateRequest,
  isAdminAuthorized,
  jsonResponse,
  requireReadyDb,
  type PagesContext,
} from '../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
    if (!isAdminAuthorized(user)) {
      return jsonResponse(
        { error: 'Administrator access is required to view activity and event logs.' },
        403
      );
    }

    const url = new URL(context.request.url);
    const limitParam = Number(url.searchParams.get('limit') || 500);
    const result = await listAdminAuditLogs(db, user, {
      category: url.searchParams.get('category') || undefined,
      status: url.searchParams.get('status') || undefined,
      userId: url.searchParams.get('userId') || undefined,
      search: url.searchParams.get('search') || undefined,
      limit: Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 500,
    });

    return jsonResponse(result, 200);
  } catch (err: unknown) {
    if (err instanceof ForbiddenError) {
      return jsonResponse({ error: err.message }, 403);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to load activity and event logs.' },
      500
    );
  }
};
