import { ForbiddenError, getSignatureAnalyticsReport } from '../../../shared/suiteRepository';
import {
  authenticateRequest,
  jsonResponse,
  requireDb,
  type PagesContext,
} from '../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const report = await getSignatureAnalyticsReport(db, user);
    return jsonResponse(report);
  } catch (err: unknown) {
    if (err instanceof ForbiddenError) {
      return jsonResponse({ error: err.message }, 403);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to load signature analytics.' },
      500
    );
  }
};
