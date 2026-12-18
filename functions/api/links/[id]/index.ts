import { deleteShortLink } from '../../../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  jsonResponse,
  requireDb,
  type PagesContext,
} from '../../../_lib/cfContext';

export const onRequestDelete = async (context: PagesContext<{ id: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    await deleteShortLink(db, user.uid, context.params.id || '', getAuditMeta(context.request));
    return jsonResponse({ ok: true });
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to delete short link.' },
      500
    );
  }
};
