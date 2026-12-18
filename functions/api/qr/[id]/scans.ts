import type { ClickDeviceType, QrOsType } from '../../../../src/types/suite';
import { listQrScans, recordQrScan } from '../../../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext<{ id: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const events = await listQrScans(db, user.uid, context.params.id || '');
    return jsonResponse({ events });
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to load QR scan events.' },
      500
    );
  }
};

export const onRequestPost = async (context: PagesContext<{ id: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const body = await parseJsonBody<{
      country?: string;
      countryCode?: string;
      region?: string;
      city?: string;
      timezone?: string;
      os?: QrOsType;
      browser?: string;
      device?: ClickDeviceType;
      channel?: string;
    }>(context.request);

    const event = await recordQrScan(
      db,
      user.uid,
      context.params.id || '',
      body,
      getAuditMeta(context.request)
    );
    if (!event) {
      return jsonResponse({ error: 'QR preset not found.' }, 404);
    }
    return jsonResponse({ event }, 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to record QR scan.' },
      500
    );
  }
};
