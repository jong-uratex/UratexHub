import { validateRegistrationEmail } from '../../../shared/suiteRepository';
import {
  jsonResponse,
  parseJsonBody,
  requireReadyDb,
  type PagesContext,
} from '../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const body = await parseJsonBody<{ email?: unknown }>(context.request);
    const result = await validateRegistrationEmail(db, body.email);
    return jsonResponse(result, 200);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to validate email address.' },
      500
    );
  }
};
