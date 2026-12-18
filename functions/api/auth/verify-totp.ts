import { generateOpaqueToken, sha256Hex } from '../../../shared/crypto';
import {
  createSession,
  InvalidCredentialsError,
  ValidationError,
  verifyTotpChallengeAndLogin,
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
    const body = await parseJsonBody<{ challengeToken?: unknown; code?: unknown }>(context.request);

    const challengeToken =
      typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
    if (!challengeToken || challengeToken.length > 512) {
      return jsonResponse({ error: 'Missing two-factor challenge token.' }, 400);
    }

    const challengeHash = await sha256Hex(challengeToken);
    const user = await verifyTotpChallengeAndLogin(
      db,
      challengeHash,
      body.code,
      getAuditMeta(context.request)
    );

    const sessionToken = generateOpaqueToken(32);
    const sessionHash = await sha256Hex(sessionToken);
    await createSession(db, user.uid, sessionHash, 7);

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
      { error: err instanceof Error ? err.message : 'Unable to verify authenticator code.' },
      500
    );
  }
};
