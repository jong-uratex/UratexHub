import { beginTotpEnrollment, InvalidCredentialsError } from '../../../../shared/suiteRepository';
import {
  authenticateRequest,
  getAuditMeta,
  jsonResponse,
  requireReadyDb,
  type PagesContext,
} from '../../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const setup = await beginTotpEnrollment(db, user.uid, getAuditMeta(context.request));
    return jsonResponse(setup, 200);
  } catch (err: unknown) {
    if (err instanceof InvalidCredentialsError) {
      return jsonResponse({ error: err.message }, 401);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to start authenticator setup.' },
      500
    );
  }
};
