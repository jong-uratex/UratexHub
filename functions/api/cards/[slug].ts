import { getPublicCardBySlug } from '../../../shared/suiteRepository';
import { jsonResponse, requireDb, type PagesContext } from '../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext<{ slug: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const slug = decodeURIComponent(context.params.slug || '');
    const card = await getPublicCardBySlug(db, slug);
    if (!card) {
      return jsonResponse({ error: 'Card not found' }, 404);
    }
    return jsonResponse(card);
  } catch (err: unknown) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to fetch card.' },
      500
    );
  }
};
