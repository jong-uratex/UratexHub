import { classifyRequestContext } from '../../shared/shortenerLogic';
import { resolveAndTrackShortSlug } from '../../shared/suiteRepository';
import { getAuditMeta, requireDb, type PagesContext } from '../_lib/cfContext';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const onRequestGet = async (context: PagesContext<{ slug: string }>): Promise<Response> => {
  try {
    const db = requireDb(context.env);
    const rawParam = context.params.slug || '';
    let rawSlug = rawParam;
    try {
      rawSlug = decodeURIComponent(rawParam);
    } catch {
      rawSlug = rawParam;
    }
    const clientCtx = classifyRequestContext((name) => context.request.headers.get(name));
    const resolved = await resolveAndTrackShortSlug(
      db,
      rawSlug,
      clientCtx,
      getAuditMeta(context.request)
    );

    if (!resolved) {
      const origin = new URL(context.request.url).origin;
      const safeSlug = escapeHtml(rawSlug);
      const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Short Link Not Found — UratexHub</title>
    <style>
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #f4f6f9; color: #212529; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
      .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #dee2e6; border-radius: 12px; padding: 28px; text-align: center; box-shadow: 0 4px 16px rgba(0,0,0,0.06); }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 13px; color: #64748b; margin: 0 0 20px; line-height: 1.5; }
      code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
      a { display: inline-block; background: #0054A6; color: #fff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 9px 16px; border-radius: 6px; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>Short Link Not Found</h1>
      <p>The Uratex short link <code>/s/${safeSlug}</code> does not exist or has been removed.</p>
      <a href="${escapeHtml(origin)}/">Open UratexHub</a>
    </main>
  </body>
</html>`;
      return new Response(html, {
        status: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: resolved.destinationUrl,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to resolve short link.';
    return new Response(message, { status: 500 });
  }
};
