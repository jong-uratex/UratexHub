import type { SuiteMetrics } from '../../src/types/suite';
import { incrementMetric } from '../../shared/suiteRepository';
import {
  authenticateRequest,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../_lib/cfContext';

const ALLOWED_METRICS = new Set<keyof SuiteMetrics>([
  'qrGenerated',
  'linksShortened',
  'signaturesCreated',
  'logosDownloaded',
]);

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const body = await parseJsonBody<{ metricKey?: keyof SuiteMetrics }>(context.request);
    const metricKey = body?.metricKey;
    if (!metricKey || !ALLOWED_METRICS.has(metricKey)) {
      return jsonResponse({ error: 'Invalid metric key.' }, 400);
    }

    await incrementMetric(db, user.uid, metricKey);
    return jsonResponse({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to update metric.' },
      500
    );
  }
};
