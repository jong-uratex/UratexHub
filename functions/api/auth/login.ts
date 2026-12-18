import { generateOpaqueToken, sha256Hex } from '../../../shared/crypto';
import {
  authenticateWithPassword,
  createSession,
  createTotpChallenge,
  InvalidCredentialsError,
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
      identifier?: unknown;
      username?: unknown;
      email?: unknown;
      password?: unknown;
    }>(context.request);

    const result = await authenticateWithPassword(db, body, getAuditMeta(context.request));

    if (result.requiresTwoFactor) {
      const challengeToken = generateOpaqueToken(32);
      const challengeHash = await sha256Hex(challengeToken);
      await createTotpChallenge(db, result.user.uid, challengeHash, 5);
      return jsonResponse(
        {
          requiresTwoFactor: true,
          challengeToken,
          userPreview: {
            displayName: result.user.displayName,
            email: result.user.email,
            username: result.user.username,
            role: result.user.role,
          },
        },
        200
      );
    }

    const sessionToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(sessionToken);
    await createSession(db, result.user.uid, tokenHash, 7);

    return jsonResponse({ sessionToken, user: result.user, requiresTwoFactor: false }, 200);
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
