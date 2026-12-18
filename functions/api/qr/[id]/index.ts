import { deleteQrPreset, linkQrPresetShortUrl } from '../../../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../../../_lib/cfContext';

export const onRequestPatch = async (context: PagesContext<{ id: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const body = await parseJsonBody<{ shortUrl?: string; shortLinkId?: string }>(context.request);
    const shortUrl = typeof body?.shortUrl === 'string' ? body.shortUrl.trim() : '';
    if (!shortUrl) {
      return jsonResponse({ error: 'Missing shortUrl.' }, 400);
    }

    await linkQrPresetShortUrl(
      db,
      user.uid,
      context.params.id || '',
      shortUrl,
      typeof body.shortLinkId === 'string' ? body.shortLinkId : undefined,
      getAuditMeta(context.request)
    );
    return jsonResponse({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to update QR preset.' },
      500
    );
  }
};

export const onRequestDelete = async (context: PagesContext<{ id: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    await deleteQrPreset(db, user.uid, context.params.id || '', getAuditMeta(context.request));
    return jsonResponse({ ok: true });
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to delete QR preset.' },
      500
    );
  }
};
