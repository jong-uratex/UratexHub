import type { SqlDatabase } from '../../shared/sqlTypes';
import { sha256Hex } from '../../shared/crypto';
import { getSessionUser, type AuthUserRecord } from '../../shared/suiteRepository';

export interface CloudflareEnv {
  DB?: SqlDatabase;
  GOOGLE_CLIENT_ID?: string;
  VITE_GOOGLE_CLIENT_ID?: string;
  APP_URL?: string;
}

export interface PagesContext<P extends Record<string, string> = Record<string, string>> {
  request: Request;
  env: CloudflareEnv;
  params: P;
}

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function requireDb(env: CloudflareEnv): SqlDatabase {
  if (!env.DB) {
    throw new Error(
      'Cloudflare D1 binding "DB" is not configured. Bind a D1 database to "DB" in Cloudflare Pages Settings -> Functions -> D1 database bindings.'
    );
  }
  return env.DB;
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization') || request.headers.get('authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 && token.length <= 512 ? token : null;
}

export async function authenticateRequest(
  request: Request,
  db: SqlDatabase
): Promise<AuthUserRecord | null> {
  const token = extractBearerToken(request);
  if (!token) return null;
  const hash = await sha256Hex(token);
  return getSessionUser(db, hash);
}

export async function parseJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error('INVALID_JSON');
  }
}

export function getRequestOrigin(request: Request, env?: CloudflareEnv): string {
  if (env?.APP_URL && /^https?:\/\//i.test(env.APP_URL.trim())) {
    return env.APP_URL.trim().replace(/\/+$/, '');
  }
  const url = new URL(request.url);
  return url.origin;
}
