import { generateOpaqueToken, sha256Hex } from '../../../shared/crypto';
import {
  AccountConflictError,
  createSession,
  registerUserWithPassword,
  ValidationError,
} from '../../../shared/suiteRepository';
import {
  getAuditMeta,
  jsonResponse,
  parseJsonBody,
  requireReadyDb,
  type PagesContext,
} from '../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const body = await parseJsonBody<{
      username?: unknown;
      email?: unknown;
      password?: unknown;
      displayName?: unknown;
    }>(context.request);

    const user = await registerUserWithPassword(db, body, fetch, getAuditMeta(context.request));
    const sessionToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(sessionToken);
    await createSession(db, user.uid, tokenHash, 7);

    return jsonResponse({ sessionToken, user }, 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    if (err instanceof ValidationError) {
      return jsonResponse({ error: err.message }, 400);
    }
    if (err instanceof AccountConflictError) {
      return jsonResponse({ error: err.message, field: err.field }, 409);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to register account.' },
      500
    );
  }
};
