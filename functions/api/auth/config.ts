import { jsonResponse, type PagesContext } from '../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const raw =
    context.env.GOOGLE_CLIENT_ID?.trim() ||
    context.env.VITE_GOOGLE_CLIENT_ID?.trim() ||
    '';
  const googleClientId = raw && !raw.includes('YOUR_GOOGLE_OAUTH_CLIENT_ID') ? raw : '';

  return jsonResponse({
    googleClientId,
  });
};
