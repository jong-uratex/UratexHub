import { generateOpaqueToken, sha256Hex } from '../../../shared/crypto';
import { GoogleAuthError, verifyGoogleAccessToken } from '../../../shared/googleAuth';
import { createSession, upsertUser } from '../../../shared/suiteRepository';
import { jsonResponse, parseJsonBody, requireDb, type PagesContext } from '../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const body = await parseJsonBody<{ accessToken?: unknown }>(context.request);
    if (typeof body.accessToken !== 'string' || !body.accessToken.trim()) {
      return jsonResponse({ error: 'Missing Google accessToken.' }, 400);
    }

    const expectedClientId =
      context.env.GOOGLE_CLIENT_ID?.trim() || context.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';

    const verifiedUser = await verifyGoogleAccessToken(body.accessToken, expectedClientId);
    const user = await upsertUser(db, verifiedUser);

    const sessionToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(sessionToken);
    await createSession(db, user.uid, tokenHash, 7);

    return jsonResponse({
      sessionToken,
      user,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    if (err instanceof GoogleAuthError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Google authentication failed.' },
      500
    );
  }
};
