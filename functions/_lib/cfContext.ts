import type { SqlDatabase } from '../../shared/sqlTypes';
import { sha256Hex } from '../../shared/crypto';
import {
  ensureSchemaUpgraded,
  getSessionUser,
  isAdminRole,
  type AuthUserRecord,
} from '../../shared/suiteRepository';

export interface CloudflareEnv {
  DB?: SqlDatabase;
  APP_URL?: string;
  YOURLS_API_URL?: string;
  YOURLS_SIGNATURE?: string;
}

export interface PagesContext<P extends Record<string, string> = Record<string, string>> {
  request: Request;
  env: CloudflareEnv;
  params: P;
}

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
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

export async function requireReadyDb(env: CloudflareEnv): Promise<SqlDatabase> {
  const db = requireDb(env);
  await ensureSchemaUpgraded(db);
  return db;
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
  await ensureSchemaUpgraded(db);
  const token = extractBearerToken(request);
  if (!token) return null;
  const hash = await sha256Hex(token);
  return getSessionUser(db, hash);
}

export function isAdminAuthorized(user: AuthUserRecord | null): user is AuthUserRecord {
  return Boolean(user && isAdminRole(user.role));
}

export async function parseJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error('INVALID_JSON');
  }
}

import { extractAuditRequestMeta, type AuditRequestMeta } from '../../shared/auditLogs';

export function getAuditMeta(request: Request): AuditRequestMeta {
  return extractAuditRequestMeta((name) => request.headers.get(name));
}

export function getRequestOrigin(request: Request, env?: CloudflareEnv): string {
  if (env?.APP_URL && /^https?:\/\//i.test(env.APP_URL.trim())) {
    return env.APP_URL.trim().replace(/\/+$/, '');
  }
  const url = new URL(request.url);
  return url.origin;
}
