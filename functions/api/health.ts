import { jsonResponse, type PagesContext } from '../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  return jsonResponse({
    status: 'ok',
    databaseBound: Boolean(context.env.DB),
  });
};
