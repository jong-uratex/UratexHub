import { generateOpaqueToken, sha256Hex } from '../../../shared/crypto';
import {
  authenticateWithPassword,
  createSession,
  InvalidCredentialsError,
  ValidationError,
} from '../../../shared/suiteRepository';
import { jsonResponse, parseJsonBody, requireDb, type PagesContext } from '../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const body = await parseJsonBody<{
      identifier?: unknown;
      username?: unknown;
      email?: unknown;
      password?: unknown;
    }>(context.request);

    const user = await authenticateWithPassword(db, body);
    const sessionToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(sessionToken);
    await createSession(db, user.uid, tokenHash, 7);

    return jsonResponse({ sessionToken, user }, 200);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    if (err instanceof ValidationError) {
      return jsonResponse({ error: err.message }, 400);
    }
    if (err instanceof InvalidCredentialsError) {
      return jsonResponse({ error: err.message }, 401);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to sign in.' },
      500
    );
  }
};
