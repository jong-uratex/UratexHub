import { loadWorkspace } from '../../shared/suiteRepository';
import { authenticateRequest, jsonResponse, requireDb, type PagesContext } from '../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const workspace = await loadWorkspace(db, user);
    return jsonResponse(workspace);
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to load workspace.' },
      500
    );
  }
};
