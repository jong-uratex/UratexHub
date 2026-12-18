import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import type {
  ActivityEntry,
  AppSettings,
  ClickDeviceType,
  EmployeeProfile,
  QrOsType,
  SavedQrItem,
  SignatureProfile,
  SuiteMetrics,
} from './src/types/suite';
import { extractAuditRequestMeta, type AuditRequestMeta } from './shared/auditLogs';
import { generateOpaqueToken, sha256Hex } from './shared/crypto';
import { NodeSqliteD1Adapter } from './shared/nodeSqliteAdapter';
import { classifyRequestContext } from './shared/shortenerLogic';
import {
  createShortLinkWithProvider,
  getShortLinkClicksWithSync,
  YourlsApiError,
  YourlsConfigError,
} from './shared/shortLinkService';
import {
  AccountConflictError,
  addActivity,
  adminResetUserTotp,
  authenticateWithPassword,
  beginTotpEnrollment,
  confirmTotpEnrollment,
  createSession,
  createTotpChallenge,
  deleteQrPreset,
  deleteSession,
  deleteShortLink,
  disableTotpEnrollment,
  ensureSchemaUpgraded,
  ForbiddenError,
  getAppSettings,
  getPublicAppConfig,
  getPublicCardBySlug,
  getSessionUser,
  getSignatureAnalyticsReport,
  incrementMetric,
  InvalidCredentialsError,
  isAdminRole,
  linkQrPresetShortUrl,
  listAdminAuditLogs,
  listAdminUsers,
  listQrScans,
  loadWorkspace,
  recordAuditEvent,
  recordQrScan,
  recordShortLinkClick,
  recordSignatureGeneration,
  registerUserWithPassword,
  resolveAndTrackShortSlug,
  saveEmployeeProfile,
  saveQrPreset,
  saveSignatureProfile,
  SlugConflictError,
  updateAppSettings,
  updateUserRole,
  validateRegistrationEmail,
  ValidationError,
  verifyTotpChallengeAndLogin,
  type AuthUserRecord,
  type RecordSignatureGenerationInput,
} from './shared/suiteRepository';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_METRICS = new Set<keyof SuiteMetrics>([
  'qrGenerated',
  'linksShortened',
  'signaturesCreated',
  'logosDownloaded',
]);

function safeDecodeParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractBearerToken(req: Request): string | null {
  const header = req.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 && token.length <= 512 ? token : null;
}

async function authenticateRequest(
  req: Request,
  db: NodeSqliteD1Adapter
): Promise<AuthUserRecord | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  const hash = await sha256Hex(token);
  return getSessionUser(db, hash);
}

function getRequestOrigin(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '');
  }
  const protoHeader = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const hostHeader = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
  const proto = protoHeader || req.protocol || 'http';
  if (hostHeader) {
    return `${proto}://${hostHeader}`;
  }
  return `http://localhost:${Number(process.env.PORT) || 3000}`;
}

function getAuditMeta(req: Request): AuditRequestMeta {
  return extractAuditRequestMeta((name) => req.get(name), req.ip);
}

async function startServer() {
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const dbPath =
    process.env.SQLITE_DB_PATH?.trim() || path.resolve(__dirname, 'data', 'uratexhub.sqlite');
  const db = new NodeSqliteD1Adapter(dbPath, schemaSql);
  await ensureSchemaUpgraded(db);

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store').json({
      status: 'ok',
      engine: 'sqlite-d1-compatible',
    });
  });

  app.get('/api/auth/config', async (_req: Request, res: Response) => {
    try {
      const config = await getPublicAppConfig(db, {
        yourlsConfigured: Boolean(process.env.YOURLS_SIGNATURE?.trim()),
      });
      res.set('Cache-Control', 'no-store').json(config);
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load portal configuration.',
      });
    }
  });

  app.post('/api/auth/validate-email', async (req: Request, res: Response) => {
    try {
      const result = await validateRegistrationEmail(db, req.body?.email);
      res.set('Cache-Control', 'no-store').json(result);
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to validate email address.',
      });
    }
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const user = await registerUserWithPassword(db, req.body || {}, fetch, getAuditMeta(req));
      const sessionToken = generateOpaqueToken(32);
      const tokenHash = await sha256Hex(sessionToken);
      await createSession(db, user.uid, tokenHash, 7);

      res.status(201).set('Cache-Control', 'no-store').json({ sessionToken, user });
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof AccountConflictError) {
        res.status(409).json({ error: err.message, field: err.field });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to register account.',
      });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const result = await authenticateWithPassword(db, req.body || {}, getAuditMeta(req));

      if (result.requiresTwoFactor) {
        const challengeToken = generateOpaqueToken(32);
        const challengeHash = await sha256Hex(challengeToken);
        await createTotpChallenge(db, result.user.uid, challengeHash, 5);
        res.set('Cache-Control', 'no-store').json({
          requiresTwoFactor: true,
          challengeToken,
          userPreview: {
            displayName: result.user.displayName,
            email: result.user.email,
            username: result.user.username,
            role: result.user.role,
          },
        });
        return;
      }

      const sessionToken = generateOpaqueToken(32);
      const tokenHash = await sha256Hex(sessionToken);
      await createSession(db, result.user.uid, tokenHash, 7);

      res
        .set('Cache-Control', 'no-store')
        .json({ sessionToken, user: result.user, requiresTwoFactor: false });
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof InvalidCredentialsError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to sign in.',
      });
    }
  });

  app.post('/api/auth/verify-totp', async (req: Request, res: Response) => {
    try {
      const challengeToken =
        typeof req.body?.challengeToken === 'string' ? req.body.challengeToken.trim() : '';
      if (!challengeToken || challengeToken.length > 512) {
        res.status(400).json({ error: 'Missing two-factor challenge token.' });
        return;
      }

      const challengeHash = await sha256Hex(challengeToken);
      const user = await verifyTotpChallengeAndLogin(
        db,
        challengeHash,
        req.body?.code,
        getAuditMeta(req)
      );

      const sessionToken = generateOpaqueToken(32);
      const sessionHash = await sha256Hex(sessionToken);
      await createSession(db, user.uid, sessionHash, 7);

      res.set('Cache-Control', 'no-store').json({ sessionToken, user });
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof InvalidCredentialsError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to verify authenticator code.',
      });
    }
  });

  app.get('/api/auth/session', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      res.set('Cache-Control', 'no-store').json({ user });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to verify session.',
      });
    }
  });

  app.delete('/api/auth/session', async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req);
      if (token) {
        const hash = await sha256Hex(token);
        const user = await getSessionUser(db, hash);
        await deleteSession(db, hash);
        if (user) {
          await recordAuditEvent(db, {
            user,
            category: 'auth',
            eventType: 'logout',
            action: 'Signed Out of Workspace',
            detail: user.email,
            status: 'success',
            meta: getAuditMeta(req),
          });
        }
      }
      res.set('Cache-Control', 'no-store').json({ ok: true });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to close session.',
      });
    }
  });

  app.post('/api/auth/totp/setup', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const setup = await beginTotpEnrollment(db, user.uid, getAuditMeta(req));
      res.set('Cache-Control', 'no-store').json(setup);
    } catch (err: unknown) {
      if (err instanceof InvalidCredentialsError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to start authenticator setup.',
      });
    }
  });

  app.post('/api/auth/totp/verify-setup', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const result = await confirmTotpEnrollment(db, user.uid, req.body?.code, getAuditMeta(req));
      res.set('Cache-Control', 'no-store').json(result);
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof InvalidCredentialsError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to verify authenticator setup.',
      });
    }
  });

  app.post('/api/auth/totp/disable', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const updatedUser = await disableTotpEnrollment(
        db,
        user.uid,
        req.body?.password,
        req.body?.code,
        getAuditMeta(req)
      );
      res.set('Cache-Control', 'no-store').json({ user: updatedUser });
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof InvalidCredentialsError) {
        res.status(401).json({ error: err.message });
        return;
      }
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to disable authenticator.',
      });
    }
  });

  app.get('/api/admin/settings', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!isAdminRole(user.role)) {
        res.status(403).json({ error: 'Administrator access required.' });
        return;
      }
      const settings = await getAppSettings(db);
      res.set('Cache-Control', 'no-store').json({
        settings,
        environment: {
          yourlsConfigured: Boolean(process.env.YOURLS_SIGNATURE?.trim()),
          yourlsApiUrl: process.env.YOURLS_API_URL?.trim() || 'https://utx.ph/yourls-api.php',
        },
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load admin settings.',
      });
    }
  });

  app.put('/api/admin/settings', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!isAdminRole(user.role)) {
        res.status(403).json({ error: 'Administrator access required.' });
        return;
      }
      const settings = await updateAppSettings(
        db,
        user,
        (req.body || {}) as Partial<AppSettings>,
        getAuditMeta(req)
      );
      res.set('Cache-Control', 'no-store').json({ settings });
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to save admin settings.',
      });
    }
  });

  app.get('/api/admin/users', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!isAdminRole(user.role)) {
        res.status(403).json({ error: 'Administrator access required.' });
        return;
      }
      const users = await listAdminUsers(db, user);
      res.set('Cache-Control', 'no-store').json({ users });
    } catch (err: unknown) {
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to list workspace users.',
      });
    }
  });

  app.patch('/api/admin/users/:id/role', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!isAdminRole(user.role)) {
        res.status(403).json({ error: 'Administrator access required.' });
        return;
      }
      const rawId = typeof req.params.id === 'string' ? req.params.id : '';
      const updatedUser = await updateUserRole(
        db,
        user,
        safeDecodeParam(rawId),
        req.body?.role,
        getAuditMeta(req)
      );
      res.set('Cache-Control', 'no-store').json({ user: updatedUser });
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to update user level.',
      });
    }
  });

  app.post('/api/admin/users/:id/reset-totp', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!isAdminRole(user.role)) {
        res.status(403).json({ error: 'Administrator access required.' });
        return;
      }
      const rawId = typeof req.params.id === 'string' ? req.params.id : '';
      const updatedUser = await adminResetUserTotp(
        db,
        user,
        safeDecodeParam(rawId),
        getAuditMeta(req)
      );
      res.set('Cache-Control', 'no-store').json({ user: updatedUser });
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to reset user authenticator.',
      });
    }
  });

  app.get('/api/admin/logs', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!isAdminRole(user.role)) {
        res
          .status(403)
          .json({ error: 'Administrator access is required to view activity and event logs.' });
        return;
      }
      const rawLimit = Number(req.query.limit || 500);
      const report = await listAdminAuditLogs(db, user, {
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        limit: Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 500,
      });
      res.set('Cache-Control', 'no-store').json(report);
    } catch (err: unknown) {
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load activity and event logs.',
      });
    }
  });

  app.get('/api/workspace', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const workspace = await loadWorkspace(db, user);
      res.set('Cache-Control', 'no-store').json(workspace);
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load workspace.',
      });
    }
  });

  app.put('/api/profile', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const saved = await saveEmployeeProfile(db, user.uid, req.body as EmployeeProfile);
      res.set('Cache-Control', 'no-store').json(saved);
    } catch (err: unknown) {
      if (err instanceof SlugConflictError) {
        res.status(409).json({ error: err.message, code: 'SLUG_CONFLICT' });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save employee profile.',
      });
    }
  });

  app.put('/api/signature', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const saved = await saveSignatureProfile(db, user.uid, req.body as SignatureProfile);
      res.set('Cache-Control', 'no-store').json(saved);
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save signature profile.',
      });
    }
  });

  app.post('/api/signature/generations', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const clientCtx = classifyRequestContext((name) => {
        const val = req.headers[name.toLowerCase()];
        return Array.isArray(val) ? val[0] : val || null;
      });
      const event = await recordSignatureGeneration(
        db,
        user,
        (req.body || {}) as RecordSignatureGenerationInput,
        clientCtx
      );
      res.status(201).json({ event });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to record signature generation.',
      });
    }
  });

  app.get('/api/signature/analytics', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const report = await getSignatureAnalyticsReport(db, user);
      res.set('Cache-Control', 'no-store').json(report);
    } catch (err: unknown) {
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load signature analytics.',
      });
    }
  });

  app.get('/api/cards/:slug', async (req: Request, res: Response) => {
    try {
      const rawSlug = typeof req.params.slug === 'string' ? req.params.slug : '';
      const slug = safeDecodeParam(rawSlug);
      const card = await getPublicCardBySlug(db, slug);
      if (!card) {
        res.status(404).json({ error: 'Card not found' });
        return;
      }
      res.set('Cache-Control', 'no-store').json(card);
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to fetch card.',
      });
    }
  });

  app.post('/api/links', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const result = await createShortLinkWithProvider(
        db,
        user.uid,
        getRequestOrigin(req),
        req.body || {},
        {
          YOURLS_API_URL: process.env.YOURLS_API_URL,
          YOURLS_SIGNATURE: process.env.YOURLS_SIGNATURE,
        }
      );
      res.status(result.alreadyExisted ? 200 : 201).json(result);
    } catch (err: unknown) {
      if (err instanceof ValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof SlugConflictError) {
        res.status(409).json({ error: err.message, code: 'SLUG_CONFLICT' });
        return;
      }
      if (err instanceof YourlsConfigError) {
        res.status(503).json({ error: err.message });
        return;
      }
      if (err instanceof YourlsApiError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create short link.',
      });
    }
  });

  app.delete('/api/links/:id', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const linkId = typeof req.params.id === 'string' ? req.params.id : '';
      await deleteShortLink(db, user.uid, linkId, getAuditMeta(req));
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete short link.',
      });
    }
  });

  app.get('/api/links/:id/clicks', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const linkId = typeof req.params.id === 'string' ? req.params.id : '';
      const { events, totalClicks } = await getShortLinkClicksWithSync(
        db,
        user.uid,
        linkId,
        {
          YOURLS_API_URL: process.env.YOURLS_API_URL,
          YOURLS_SIGNATURE: process.env.YOURLS_SIGNATURE,
        }
      );
      res.set('Cache-Control', 'no-store').json({ events, totalClicks });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load click events.',
      });
    }
  });

  app.post('/api/links/:id/clicks', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const linkId = typeof req.params.id === 'string' ? req.params.id : '';
      const body = (req.body || {}) as {
        country?: string;
        countryCode?: string;
        region?: string;
        city?: string;
        timezone?: string;
        referrer?: string;
        source?: string;
        device?: ClickDeviceType;
      };
      const event = await recordShortLinkClick(db, user.uid, linkId, body);
      if (!event) {
        res.status(404).json({ error: 'Short link not found.' });
        return;
      }
      res.status(201).json({ event });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to record click.',
      });
    }
  });

  app.post('/api/qr', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const preset = await saveQrPreset(db, user.uid, req.body as SavedQrItem);
      res.status(201).json({ preset });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save QR preset.',
      });
    }
  });

  app.patch('/api/qr/:id', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const shortUrl = typeof req.body?.shortUrl === 'string' ? req.body.shortUrl.trim() : '';
      if (!shortUrl) {
        res.status(400).json({ error: 'Missing shortUrl.' });
        return;
      }
      const presetId = typeof req.params.id === 'string' ? req.params.id : '';
      await linkQrPresetShortUrl(
        db,
        user.uid,
        presetId,
        shortUrl,
        typeof req.body?.shortLinkId === 'string' ? req.body.shortLinkId : undefined,
        getAuditMeta(req)
      );
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to update QR preset.',
      });
    }
  });

  app.delete('/api/qr/:id', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const presetId = typeof req.params.id === 'string' ? req.params.id : '';
      await deleteQrPreset(db, user.uid, presetId, getAuditMeta(req));
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete QR preset.',
      });
    }
  });

  app.get('/api/qr/:id/scans', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const presetId = typeof req.params.id === 'string' ? req.params.id : '';
      const events = await listQrScans(db, user.uid, presetId);
      res.set('Cache-Control', 'no-store').json({ events });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load QR scan events.',
      });
    }
  });

  app.post('/api/qr/:id/scans', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const presetId = typeof req.params.id === 'string' ? req.params.id : '';
      const body = (req.body || {}) as {
        country?: string;
        countryCode?: string;
        region?: string;
        city?: string;
        timezone?: string;
        os?: QrOsType;
        browser?: string;
        device?: ClickDeviceType;
        channel?: string;
      };
      const event = await recordQrScan(db, user.uid, presetId, body, getAuditMeta(req));
      if (!event) {
        res.status(404).json({ error: 'QR preset not found.' });
        return;
      }
      res.status(201).json({ event });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to record QR scan.',
      });
    }
  });

  app.post('/api/metrics', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const metricKey = req.body?.metricKey as keyof SuiteMetrics | undefined;
      if (!metricKey || !ALLOWED_METRICS.has(metricKey)) {
        res.status(400).json({ error: 'Invalid metric key.' });
        return;
      }
      await incrementMetric(db, user.uid, metricKey);
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to update metric.',
      });
    }
  });

  app.post('/api/activity', async (req: Request, res: Response) => {
    try {
      const user = await authenticateRequest(req, db);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const body = (req.body || {}) as Omit<ActivityEntry, 'id' | 'timestamp'>;
      if (!body || typeof body.action !== 'string') {
        res.status(400).json({ error: 'Invalid activity payload.' });
        return;
      }
      const entry = await addActivity(
        db,
        user.uid,
        {
          tool: body.tool,
          action: body.action,
          detail: typeof body.detail === 'string' ? body.detail : '',
        },
        getAuditMeta(req)
      );
      res.status(201).json({ entry });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to log activity.',
      });
    }
  });

  app.get('/api/analytics/client-context', (req: Request, res: Response) => {
    const ctx = classifyRequestContext((name) => req.get(name));
    res.set('Cache-Control', 'no-store').json({
      countryCode: ctx.countryCode,
      country: ctx.country,
      region: ctx.region,
      city: ctx.city,
      timezone: ctx.timezone,
      device: ctx.device,
      os: ctx.os,
      browser: ctx.browser,
      referrerHost: ctx.referrerHost,
    });
  });

  // Original self-hosted short link redirect route (/s/:slug)
  app.get('/s/:slug', async (req: Request, res: Response) => {
    try {
      const rawParam = typeof req.params.slug === 'string' ? req.params.slug : '';
      const rawSlug = safeDecodeParam(rawParam);
      const clientCtx = classifyRequestContext((name) => req.get(name));
      const resolved = await resolveAndTrackShortSlug(db, rawSlug, clientCtx, getAuditMeta(req));

      if (!resolved) {
        const origin = getRequestOrigin(req);
        const safeSlug = escapeHtml(rawSlug);
        res.status(404).set('Cache-Control', 'no-store').type('html').send(`<!doctype html>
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
</html>`);
        return;
      }

      res.set('Cache-Control', 'no-store').redirect(302, resolved.destinationUrl);
    } catch (err: unknown) {
      res.status(500).send(err instanceof Error ? err.message : 'Unable to resolve short link.');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`UratexHub server listening on http://localhost:${port}`);
  });
}

startServer();
