import type { SignatureProfile } from '../../src/types/suite';
import { saveSignatureProfile } from '../../shared/suiteRepository';
import {
  authenticateRequest,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../_lib/cfContext';

export const onRequestPut = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const profile = await parseJsonBody<SignatureProfile>(context.request);
    const saved = await saveSignatureProfile(db, user.uid, profile);
    return jsonResponse(saved);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to save signature profile.' },
      500
    );
  }
};
