import { getPublicAppConfig } from '../../../shared/suiteRepository';
import { jsonResponse, requireReadyDb, type PagesContext } from '../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  try {
    const db = await requireReadyDb(context.env);
    const config = await getPublicAppConfig(db, {
      yourlsConfigured: Boolean(context.env.YOURLS_SIGNATURE?.trim()),
    });
    return jsonResponse(config, 200);
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to load portal configuration.' },
      500
    );
  }
};
