import { classifyRequestContext } from '../../../shared/shortenerLogic';
import {
  recordSignatureGeneration,
  type RecordSignatureGenerationInput,
} from '../../../shared/suiteRepository';
import {
  authenticateRequest,
  jsonResponse,
  parseJsonBody,
  requireDb,
  type PagesContext,
} from '../../_lib/cfContext';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const user = await authenticateRequest(context.request, db);
    if (!user) return jsonResponse({ error: 'Unauthorized' }, 401);

    const body = await parseJsonBody<RecordSignatureGenerationInput>(context.request);
    const clientCtx = classifyRequestContext((name) => context.request.headers.get(name));
    const event = await recordSignatureGeneration(db, user, body, clientCtx);
    return jsonResponse({ event }, 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
    }
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to record signature generation.' },
      500
    );
  }
};
