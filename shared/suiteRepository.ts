import type {
  ActivityEntry,
  AdminAuditLogsResponse,
  AdminUserSummary,
  AppSettings,
  AuditLogCategory,
  AuditLogEntry,
  AuditLogStatus,
  BannerAnimationId,
  CardThemeId,
  ClickDeviceType,
  EmailValidationResult,
  EmployeeProfile,
  PublicAppConfig,
  PublicBusinessCard,
  QrOsType,
  QrPayloadType,
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
  SignatureAnalyticsReport,
  SignatureGenerationEvent,
  SignatureProfile,
  SuiteMetrics,
  TotpPolicy,
  UserRole,
} from '../src/types/suite';
import {
  buildAdminAuditLogsResponse,
  normalizeAuditCategory,
  normalizeAuditStatus,
  type AuditLogFilterOptions,
  type AuditRequestMeta,
} from './auditLogs';
import {
  hashPassword,
  verifyDummyPassword,
  verifyPasswordHash,
} from './crypto';
import {
  REQUIRED_EMAIL_DOMAIN,
  validateCorporateEmail,
  verifyEmailDomainMx,
  type FetchLike,
  type MxValidationResult,
} from './emailValidation';
import type { SqlDatabase } from './sqlTypes';
import {
  buildShortUrl,
  deriveLinkTitle,
  generateShortSlug,
  RequestClientContext,
  sanitizeShortSlug,
  validateDestinationUrl,
} from './shortenerLogic';
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateTotpSecret,
  matchAndConsumeBackupCode,
  verifyTotpCode,
} from './totp';
import {
  aggregateSignatureAnalytics,
  buildGeoLocationLabel,
  deriveBranchLabel,
} from './signatureAnalytics';
import { isYourlsUrl } from './yourlsClient';

export const SUPER_ADMIN_EMAIL = 'jenor.ricafort@uratex.com.ph';
export const VALID_ROLES: UserRole[] = ['super_admin', 'admin', 'manager', 'employee'];
export const VALID_TOTP_POLICIES: TotpPolicy[] = ['optional', 'admins_required', 'all_required'];

export function isAdminRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canViewSignatureAnalytics(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'manager';
}

export function normalizeRole(raw: unknown, email?: string): UserRole {
  if (typeof email === 'string' && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL) {
    return 'super_admin';
  }
  if (typeof raw === 'string' && VALID_ROLES.includes(raw as UserRole)) {
    return raw as UserRole;
  }
  return 'employee';
}

export function computeNeedsTotpSetup(
  role: UserRole,
  totpEnabled: boolean,
  policy: TotpPolicy
): boolean {
  if (totpEnabled) return false;
  if (policy === 'all_required') return true;
  if (policy === 'admins_required' && isAdminRole(role)) return true;
  return false;
}

function normalizeShortLinkProvider(
  rawProvider: unknown,
  shortUrl: unknown,
  yourlsOrigin = 'https://utx.ph'
): ShortenedLinkItem['provider'] {
  if (rawProvider === 'portable') return 'portable';
  if (rawProvider === 'yourls') return 'yourls';
  if (typeof shortUrl === 'string' && isYourlsUrl(shortUrl, yourlsOrigin)) {
    return 'yourls';
  }
  return 'native';
}

export class SlugConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SlugConflictError';
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class AccountConflictError extends Error {
  field: 'username' | 'email';
  constructor(field: 'username' | 'email', message: string) {
    super(message);
    this.name = 'AccountConflictError';
    this.field = field;
  }
}

export class InvalidCredentialsError extends Error {
  constructor(message = 'Invalid username/email or password.') {
    super(message);
    this.name = 'InvalidCredentialsError';
  }
}

export class ForbiddenError extends Error {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export interface AuthUserRecord {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  totpEnabled: boolean;
  needsTotpSetup: boolean;
}

export interface LoadedWorkspaceData {
  metrics: SuiteMetrics;
  qrHistory: SavedQrItem[];
  shortLinks: ShortenedLinkItem[];
  signatureProfile: SignatureProfile;
  employeeProfile: EmployeeProfile;
  activity: ActivityEntry[];
}

const DEFAULT_COMPANY = 'MULTIFLEX RNC PHILS., INC.';
const DEFAULT_ADDRESS =
  'Km. 23 East Service Rd. South Super Highway, Cupang, Muntinlupa City, 1771 Metro Manila';
const DEFAULT_BANNER_URL = '/assets/default-card-banner.jpg';
const SLUG_SAFE_REGEX = /^[a-z0-9-]{3,64}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const ID_SAFE_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

const VALID_ANIMATIONS = new Set<BannerAnimationId>([
  'slice-kenburns',
  'zoom-pan',
  'wave-ripple',
  'curtain-split',
  'parallax-glow',
  'fireworks',
  'rain',
  'snow',
  'smoke',
  'matrix-code',
  'glowing-orb',
  'aurora',
  'confetti',
  'starfield',
  'fireflies',
]);

const VALID_THEMES = new Set<CardThemeId>([
  'classic-blue',
  'deep-navy',
  'emerald-corporate',
  'slate-minimal',
  'coral-rose',
  'lavender-dusk',
  'sage-botanical',
  'terracotta-warm',
  'royal-plum',
  'ocean-mint',
  'champagne-bronze',
  'crimson-bold',
  'season-spring',
  'season-summer',
  'season-autumn',
  'season-winter',
  'event-christmas',
  'event-lunar',
  'event-valentine',
  'event-pride',
  'event-jubilee',
  'event-graduation',
  'event-fiesta',
]);

const VALID_QR_TYPES = new Set<QrPayloadType>(['url', 'text', 'wifi', 'vcard', 'email']);
const VALID_DEVICES = new Set<ClickDeviceType>(['Desktop', 'Mobile', 'Tablet', 'Other']);
const VALID_OS = new Set<QrOsType>(['iOS', 'Android', 'Windows', 'macOS', 'Linux', 'Other']);
const VALID_TOOLS = new Set<ActivityEntry['tool']>([
  'profile',
  'card',
  'qr',
  'shortener',
  'signature',
  'logos',
]);

function makeId(prefix: string): string {
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += bytes[i].toString(36);
  }
  return `${prefix}-${Date.now()}-${suffix.slice(0, 6)}`;
}

function sanitizeId(rawId: unknown, prefix: string): string {
  if (typeof rawId !== 'string') return makeId(prefix);
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return ID_SAFE_REGEX.test(cleaned) ? cleaned : makeId(prefix);
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

function sanitizeCardSlug(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  if (SLUG_SAFE_REGEX.test(cleaned)) return cleaned;
  return fallback;
}

function defaultCardSlugForUser(displayName: string, email: string, uid: string): string {
  const base = displayName || email.split('@')[0] || 'employee';
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toLowerCase() || 'urx';
  return sanitizeCardSlug(`${base}-${suffix}`, `employee-${suffix}`);
}

function normalizeBannerPosition(raw: unknown): string {
  if (typeof raw !== 'string') return '50% 50%';
  const match = raw.trim().match(/^(\d{1,3})%\s+(\d{1,3})%$/);
  if (!match) return '50% 50%';
  const x = Math.max(0, Math.min(100, Number(match[1])));
  const y = Math.max(0, Math.min(100, Number(match[2])));
  return `${x}% ${y}%`;
}

function normalizeBannerAnimation(raw: unknown): BannerAnimationId {
  if (typeof raw === 'string' && VALID_ANIMATIONS.has(raw as BannerAnimationId)) {
    return raw as BannerAnimationId;
  }
  return 'slice-kenburns';
}

function normalizeCardTheme(raw: unknown): CardThemeId {
  if (typeof raw === 'string' && VALID_THEMES.has(raw as CardThemeId)) {
    return raw as CardThemeId;
  }
  return 'classic-blue';
}

function normalizeDevice(raw: unknown): ClickDeviceType {
  if (typeof raw === 'string' && VALID_DEVICES.has(raw as ClickDeviceType)) {
    return raw as ClickDeviceType;
  }
  return 'Desktop';
}

function normalizeOs(raw: unknown): QrOsType {
  if (typeof raw === 'string' && VALID_OS.has(raw as QrOsType)) {
    return raw as QrOsType;
  }
  return 'Other';
}

const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

export interface RegisterUserInput {
  username?: unknown;
  email?: unknown;
  password?: unknown;
  displayName?: unknown;
}

export interface LoginUserInput {
  identifier?: unknown;
  username?: unknown;
  email?: unknown;
  password?: unknown;
}

export interface PasswordLoginResult {
  user: AuthUserRecord;
  requiresTwoFactor: boolean;
}

function buildAuthUserRecord(
  row: Record<string, unknown>,
  totpPolicy: TotpPolicy
): AuthUserRecord {
  const email = String(row.email || '').trim().toLowerCase();
  const role = normalizeRole(row.role, email);
  const totpEnabled = Boolean(Number(row.totpEnabled ?? 0));
  return {
    uid: String(row.uid),
    username: String(row.username || ''),
    email,
    displayName: String(row.displayName || row.username || ''),
    photoURL: String(row.photoURL || ''),
    role,
    totpEnabled,
    needsTotpSetup: computeNeedsTotpSetup(role, totpEnabled, totpPolicy),
  };
}

export async function validateRegistrationEmail(
  db: SqlDatabase,
  rawEmail: unknown,
  fetchFn: FetchLike = fetch
): Promise<EmailValidationResult> {
  const settings = await getAppSettings(db);
  const parsed = validateCorporateEmail(rawEmail);

  if (!parsed.valid) {
    return {
      ok: false,
      email: parsed.email,
      validFormat: false,
      domainAllowed: false,
      mxChecked: false,
      mxValid: false,
      mxHosts: [],
      alreadyRegistered: false,
      preApprovedAllowed: false,
      message: parsed.reason || 'Only @uratex.com.ph email addresses are allowed.',
    };
  }

  const [existingEmail, mxResult] = await Promise.all([
    db
      .prepare(`SELECT id FROM users WHERE email = ? COLLATE NOCASE LIMIT 1`)
      .bind(parsed.email)
      .first<{ id: string }>(),
    settings.enforceMxValidation
      ? verifyEmailDomainMx(parsed.domain, fetchFn)
      : Promise.resolve<MxValidationResult>({ checked: false, valid: true, mxHosts: [] }),
  ]);

  const alreadyRegistered = Boolean(existingEmail);
  const preApprovedAllowed =
    !settings.requirePreApprovedEmails ||
    parsed.email === SUPER_ADMIN_EMAIL ||
    settings.preApprovedEmails.includes(parsed.email);

  if (!mxResult.valid) {
    return {
      ok: false,
      email: parsed.email,
      validFormat: true,
      domainAllowed: true,
      mxChecked: mxResult.checked,
      mxValid: false,
      mxHosts: mxResult.mxHosts,
      alreadyRegistered,
      preApprovedAllowed,
      message: mxResult.reason || `Mail server validation failed for @${parsed.domain}.`,
    };
  }

  if (alreadyRegistered) {
    return {
      ok: false,
      email: parsed.email,
      validFormat: true,
      domainAllowed: true,
      mxChecked: mxResult.checked,
      mxValid: true,
      mxHosts: mxResult.mxHosts,
      alreadyRegistered: true,
      preApprovedAllowed,
      message: 'An account with this @uratex.com.ph email address already exists.',
    };
  }

  if (!preApprovedAllowed) {
    return {
      ok: false,
      email: parsed.email,
      validFormat: true,
      domainAllowed: true,
      mxChecked: mxResult.checked,
      mxValid: true,
      mxHosts: mxResult.mxHosts,
      alreadyRegistered: false,
      preApprovedAllowed: false,
      message:
        'This @uratex.com.ph email is not on the administrator pre-approved roster yet. Contact your UratexHub administrator.',
    };
  }

  return {
    ok: true,
    email: parsed.email,
    validFormat: true,
    domainAllowed: true,
    mxChecked: mxResult.checked,
    mxValid: true,
    mxHosts: mxResult.mxHosts,
    alreadyRegistered: false,
    preApprovedAllowed: true,
    message: mxResult.checked
      ? `Verified @${parsed.domain} mail domain (${mxResult.mxHosts[0] || 'MX active'}) — email is available.`
      : `Valid @${parsed.domain} email address — available for registration.`,
  };
}

export async function registerUserWithPassword(
  db: SqlDatabase,
  input: RegisterUserInput,
  fetchFn: FetchLike = fetch,
  meta?: AuditRequestMeta
): Promise<AuthUserRecord> {
  const settings = await getAppSettings(db);
  const emailCandidate = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';

  if (!settings.allowRegistration && emailCandidate !== SUPER_ADMIN_EMAIL) {
    throw new ValidationError(
      'New account registration is currently paused by an administrator.'
    );
  }

  const usernameRaw = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
  if (!USERNAME_REGEX.test(usernameRaw)) {
    throw new ValidationError(
      'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.'
    );
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 8 || password.length > 128) {
    throw new ValidationError('Password must be between 8 and 128 characters.');
  }

  const emailCheck = await validateRegistrationEmail(db, emailCandidate, fetchFn);
  if (!emailCheck.validFormat || !emailCheck.domainAllowed || !emailCheck.mxValid) {
    throw new ValidationError(emailCheck.message);
  }
  if (emailCheck.alreadyRegistered) {
    throw new AccountConflictError('email', emailCheck.message);
  }
  if (!emailCheck.preApprovedAllowed) {
    throw new ValidationError(emailCheck.message);
  }

  const existingUsername = await db
    .prepare(`SELECT id FROM users WHERE username = ? COLLATE NOCASE LIMIT 1`)
    .bind(usernameRaw)
    .first<{ id: string }>();
  if (existingUsername) {
    throw new AccountConflictError('username', 'That username is already taken.');
  }

  const displayNameRaw = typeof input.displayName === 'string' ? input.displayName.trim() : '';
  const displayName = (displayNameRaw || usernameRaw).slice(0, 120);
  const role: UserRole = emailCheck.email === SUPER_ADMIN_EMAIL ? 'super_admin' : 'employee';

  const uid = makeId('usr');
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO users (
         id, username, email, password_hash, display_name, photo_url, role,
         totp_enabled, totp_secret, totp_pending_secret, totp_last_used_step, totp_backup_codes_json,
         created_at, updated_at, last_login_at
       )
       VALUES (?, ?, ?, ?, ?, '', ?, 0, '', '', -1, '[]', ?, ?, ?)`
    )
    .bind(uid, usernameRaw, emailCheck.email, passwordHash, displayName, role, now, now, now)
    .run();

  const createdUser: AuthUserRecord = {
    uid,
    username: usernameRaw,
    email: emailCheck.email,
    displayName,
    photoURL: '',
    role,
    totpEnabled: false,
    needsTotpSetup: computeNeedsTotpSetup(role, false, settings.totpPolicy),
  };

  await recordAuditEvent(db, {
    user: createdUser,
    category: 'auth',
    eventType: 'user_registered',
    action: 'Created UratexHub Account',
    detail: `${createdUser.email} (@${createdUser.username}) · Role: ${createdUser.role}`,
    status: 'success',
    meta,
  });

  return createdUser;
}

export async function authenticateWithPassword(
  db: SqlDatabase,
  input: LoginUserInput,
  meta?: AuditRequestMeta
): Promise<PasswordLoginResult> {
  const rawIdentifier =
    typeof input.identifier === 'string'
      ? input.identifier
      : typeof input.username === 'string'
      ? input.username
      : typeof input.email === 'string'
      ? input.email
      : '';
  const identifier = rawIdentifier.trim().toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';

  if (!identifier || identifier.length > 254 || !password || password.length > 128) {
    throw new ValidationError('Enter your username or email and password.');
  }

  const [row, settings] = await Promise.all([
    db
      .prepare(
        `SELECT id AS uid, username, email, password_hash AS passwordHash,
                display_name AS displayName, photo_url AS photoURL,
                role, totp_enabled AS totpEnabled
         FROM users
         WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE
         LIMIT 1`
      )
      .bind(identifier, identifier)
      .first<Record<string, unknown>>(),
    getAppSettings(db),
  ]);

  if (!row || !row.passwordHash) {
    await verifyDummyPassword(password);
    await recordAuditEvent(db, {
      actorEmail: identifier.includes('@') ? identifier : '',
      actorUsername: identifier.includes('@') ? '' : identifier,
      actorDisplayName: identifier,
      category: 'security',
      eventType: 'login_failed',
      action: 'Failed Sign-In Attempt',
      detail: `Unknown account identifier: ${identifier}`,
      status: 'failure',
      meta,
    });
    throw new InvalidCredentialsError();
  }

  const valid = await verifyPasswordHash(password, String(row.passwordHash));
  if (!valid) {
    const emailLower = String(row.email || '').trim().toLowerCase();
    await recordAuditEvent(db, {
      userId: String(row.uid),
      actorEmail: emailLower,
      actorUsername: String(row.username || ''),
      actorDisplayName: String(row.displayName || row.username || ''),
      actorRole: normalizeRole(row.role, emailLower),
      category: 'security',
      eventType: 'login_failed',
      action: 'Failed Sign-In Attempt',
      detail: `Invalid password submitted for ${emailLower || identifier}`,
      status: 'failure',
      meta,
    });
    throw new InvalidCredentialsError();
  }

  const emailLower = String(row.email || '').trim().toLowerCase();
  const enforcedRole = normalizeRole(row.role, emailLower);
  const now = new Date().toISOString();

  await db
    .prepare(`UPDATE users SET last_login_at = ?, updated_at = ?, role = ? WHERE id = ?`)
    .bind(now, now, enforcedRole, String(row.uid))
    .run();

  const user = buildAuthUserRecord({ ...row, role: enforcedRole }, settings.totpPolicy);

  await recordAuditEvent(db, {
    user,
    category: user.totpEnabled ? 'security' : 'auth',
    eventType: user.totpEnabled ? 'login_totp_challenge' : 'login_password_success',
    action: user.totpEnabled ? 'Password Verified (2FA Pending)' : 'Signed In to Workspace',
    detail: user.email,
    status: 'success',
    meta,
  });

  return {
    user,
    requiresTwoFactor: user.totpEnabled,
  };
}

export async function createSession(
  db: SqlDatabase,
  userId: string,
  tokenHash: string,
  ttlDays = 7
): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000).toISOString();

  // Prune expired sessions for this user opportunistically
  await db
    .prepare(`DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?`)
    .bind(userId, now.toISOString())
    .run();

  await db
    .prepare(
      `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`
    )
    .bind(tokenHash, userId, expiresAt, now.toISOString())
    .run();
}

export async function getSessionUser(
  db: SqlDatabase,
  tokenHash: string
): Promise<AuthUserRecord | null> {
  const now = new Date().toISOString();
  const [row, settings] = await Promise.all([
    db
      .prepare(
        `SELECT u.id AS uid, u.username AS username, u.email AS email,
                u.display_name AS displayName, u.photo_url AS photoURL,
                u.role AS role, u.totp_enabled AS totpEnabled
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?
         LIMIT 1`
      )
      .bind(tokenHash, now)
      .first<Record<string, unknown>>(),
    getAppSettings(db),
  ]);

  if (!row) return null;
  return buildAuthUserRecord(row, settings.totpPolicy);
}

export async function deleteSession(db: SqlDatabase, tokenHash: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
}

export async function loadWorkspace(
  db: SqlDatabase,
  user: AuthUserRecord
): Promise<LoadedWorkspaceData> {
  const uid = user.uid;

  const [metricsRow, profileRow, signatureRow, linksRes, qrRes, activityRes, appSettings] =
    await Promise.all([
      db
        .prepare(
          `SELECT qr_generated, links_shortened, signatures_created, logos_downloaded
           FROM suite_metrics WHERE user_id = ? LIMIT 1`
        )
        .bind(uid)
        .first<Record<string, unknown>>(),
      db
        .prepare(`SELECT * FROM employee_profiles WHERE user_id = ? LIMIT 1`)
        .bind(uid)
        .first<Record<string, unknown>>(),
      db
        .prepare(`SELECT * FROM signature_profiles WHERE user_id = ? LIMIT 1`)
        .bind(uid)
        .first<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, title, original_url, short_url, slug, provider, clicks, created_at
           FROM short_links
           WHERE user_id = ?
           ORDER BY created_at DESC
           LIMIT 50`
        )
        .bind(uid)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, label, type, payload, fg_color, bg_color, include_logo, scans,
                  short_url, short_link_id, utm_source, utm_medium, utm_campaign,
                  created_at, updated_at
           FROM qr_presets
           WHERE user_id = ?
           ORDER BY created_at DESC
           LIMIT 25`
        )
        .bind(uid)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, tool, action, detail, created_at
           FROM activity_logs
           WHERE user_id = ?
           ORDER BY created_at DESC
           LIMIT 25`
        )
        .bind(uid)
        .all<Record<string, unknown>>(),
      getAppSettings(db),
    ]);

  const metrics: SuiteMetrics = metricsRow
    ? {
        qrGenerated: Number(metricsRow.qr_generated) || 0,
        linksShortened: Number(metricsRow.links_shortened) || 0,
        signaturesCreated: Number(metricsRow.signatures_created) || 0,
        logosDownloaded: Number(metricsRow.logos_downloaded) || 0,
      }
    : {
        qrGenerated: 0,
        linksShortened: 0,
        signaturesCreated: 0,
        logosDownloaded: 0,
      };

  const fallbackSlug = defaultCardSlugForUser(user.displayName, user.email, uid);
  const employeeProfile: EmployeeProfile = profileRow
    ? {
        fullName: String(profileRow.full_name ?? ''),
        jobTitle: String(profileRow.job_title ?? ''),
        department: String(profileRow.department ?? ''),
        company: String(profileRow.company || appSettings.defaultCompany),
        officeLocation: String(profileRow.office_location || DEFAULT_ADDRESS),
        email: String(profileRow.email ?? ''),
        mobilePhone: String(profileRow.mobile_phone ?? ''),
        workPhone: String(profileRow.work_phone ?? ''),
        website: String(profileRow.website || appSettings.defaultWebsite),
        bio: String(profileRow.bio ?? ''),
        linkedinUrl: String(profileRow.linkedin_url ?? ''),
        facebookUrl: String(profileRow.facebook_url ?? ''),
        viberNumber: String(profileRow.viber_number ?? ''),
        whatsappNumber: String(profileRow.whatsapp_number ?? ''),
        avatarUrl: String(profileRow.avatar_url ?? ''),
        bannerUrl: String(profileRow.banner_url || DEFAULT_BANNER_URL),
        bannerPosition: normalizeBannerPosition(profileRow.banner_position),
        bannerAnimation: normalizeBannerAnimation(profileRow.banner_animation),
        cardSlug: String(profileRow.card_slug || fallbackSlug),
        cardTheme: normalizeCardTheme(profileRow.card_theme),
        accentColor: sanitizeHexColor(profileRow.accent_color, '#0054A6'),
        cardPublished: Boolean(Number(profileRow.card_published ?? 1)),
        updatedAt: profileRow.updated_at ? String(profileRow.updated_at) : undefined,
      }
    : {
        fullName: user.displayName.slice(0, 120),
        jobTitle: '',
        department: '',
        company: appSettings.defaultCompany,
        officeLocation: DEFAULT_ADDRESS,
        email: user.email.slice(0, 254),
        mobilePhone: '',
        workPhone: '',
        website: appSettings.defaultWebsite,
        bio: '',
        linkedinUrl: '',
        facebookUrl: '',
        viberNumber: '',
        whatsappNumber: '',
        avatarUrl: user.photoURL.slice(0, 80000),
        bannerUrl: DEFAULT_BANNER_URL,
        bannerPosition: '50% 50%',
        bannerAnimation: 'slice-kenburns',
        cardSlug: fallbackSlug,
        cardTheme: 'classic-blue',
        accentColor: '#0054A6',
        cardPublished: true,
      };

  const signatureProfile: SignatureProfile = signatureRow
    ? {
        fullName: String(signatureRow.full_name ?? ''),
        jobTitle: String(signatureRow.job_title ?? ''),
        department: String(signatureRow.department ?? ''),
        contactNumber: String(signatureRow.contact_number ?? ''),
        email: String(signatureRow.email ?? ''),
        company: String(signatureRow.company || appSettings.defaultCompany),
        address: String(signatureRow.address || DEFAULT_ADDRESS),
      }
    : {
        fullName: employeeProfile.fullName,
        jobTitle: employeeProfile.jobTitle,
        department: employeeProfile.department,
        contactNumber: employeeProfile.mobilePhone || employeeProfile.workPhone,
        email: employeeProfile.email,
        company: employeeProfile.company,
        address: employeeProfile.officeLocation,
      };

  const shortLinks: ShortenedLinkItem[] = (linksRes.results || []).map((row) => ({
    id: String(row.id),
    title: String(row.title || 'Short Link'),
    originalUrl: String(row.original_url || ''),
    shortUrl: String(row.short_url || ''),
    slug: String(row.slug || ''),
    provider: normalizeShortLinkProvider(row.provider, row.short_url),
    clicks: Number(row.clicks) || 0,
    createdAt: String(row.created_at || new Date().toISOString()),
  }));

  const qrHistory: SavedQrItem[] = (qrRes.results || []).map((row) => ({
    id: String(row.id),
    label: String(row.label || 'Saved QR'),
    type: VALID_QR_TYPES.has(row.type as QrPayloadType) ? (row.type as QrPayloadType) : 'url',
    payload: String(row.payload || ''),
    fgColor: sanitizeHexColor(row.fg_color, '#0054A6'),
    bgColor: sanitizeHexColor(row.bg_color, '#FFFFFF'),
    includeLogo: Boolean(Number(row.include_logo ?? 1)),
    scans: Number(row.scans) || 0,
    shortUrl: row.short_url ? String(row.short_url) : undefined,
    shortLinkId: row.short_link_id ? String(row.short_link_id) : undefined,
    utmSource: row.utm_source ? String(row.utm_source) : undefined,
    utmMedium: row.utm_medium ? String(row.utm_medium) : undefined,
    utmCampaign: row.utm_campaign ? String(row.utm_campaign) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  }));

  const activity: ActivityEntry[] = (activityRes.results || []).map((row) => ({
    id: String(row.id),
    tool: VALID_TOOLS.has(row.tool as ActivityEntry['tool'])
      ? (row.tool as ActivityEntry['tool'])
      : 'qr',
    action: String(row.action || ''),
    detail: String(row.detail || ''),
    timestamp: String(row.created_at || new Date().toISOString()),
  }));

  return {
    metrics,
    qrHistory,
    shortLinks,
    signatureProfile,
    employeeProfile,
    activity,
  };
}

export async function saveEmployeeProfile(
  db: SqlDatabase,
  userId: string,
  profile: EmployeeProfile
): Promise<EmployeeProfile> {
  const safeSlug = sanitizeCardSlug(
    profile.cardSlug || profile.fullName || profile.email,
    `employee-${userId.slice(-6).toLowerCase()}`
  );

  const conflict = await db
    .prepare(
      `SELECT user_id FROM employee_profiles WHERE card_slug = ? AND user_id != ? LIMIT 1`
    )
    .bind(safeSlug, userId)
    .first<{ user_id: string }>();

  if (conflict) {
    throw new SlugConflictError(
      `The custom link "${safeSlug}" is already claimed by another employee. Please choose a different slug.`
    );
  }

  const now = new Date().toISOString();
  const normalized: EmployeeProfile = {
    fullName: (profile.fullName || '').trim().slice(0, 120),
    jobTitle: (profile.jobTitle || '').trim().slice(0, 120),
    department: (profile.department || '').trim().slice(0, 120),
    company: (profile.company || DEFAULT_COMPANY).trim().slice(0, 160),
    officeLocation: (profile.officeLocation || DEFAULT_ADDRESS).trim().slice(0, 300),
    email: (profile.email || '').trim().slice(0, 254),
    mobilePhone: (profile.mobilePhone || '').trim().slice(0, 64),
    workPhone: (profile.workPhone || '').trim().slice(0, 64),
    website: (profile.website || '').trim().slice(0, 512),
    bio: (profile.bio || '').trim().slice(0, 320),
    linkedinUrl: (profile.linkedinUrl || '').trim().slice(0, 512),
    facebookUrl: (profile.facebookUrl || '').trim().slice(0, 512),
    viberNumber: (profile.viberNumber || '').trim().slice(0, 64),
    whatsappNumber: (profile.whatsappNumber || '').trim().slice(0, 64),
    avatarUrl: (profile.avatarUrl || '').trim().slice(0, 80000),
    bannerUrl: (profile.bannerUrl || DEFAULT_BANNER_URL).trim().slice(0, 120000),
    bannerPosition: normalizeBannerPosition(profile.bannerPosition),
    bannerAnimation: normalizeBannerAnimation(profile.bannerAnimation),
    cardSlug: safeSlug,
    cardTheme: normalizeCardTheme(profile.cardTheme),
    accentColor: sanitizeHexColor(profile.accentColor, '#0054A6'),
    cardPublished: Boolean(profile.cardPublished),
    updatedAt: now,
  };

  await db
    .prepare(
      `INSERT INTO employee_profiles (
         user_id, full_name, job_title, department, company, office_location,
         email, mobile_phone, work_phone, website, bio, linkedin_url, facebook_url,
         viber_number, whatsapp_number, avatar_url, banner_url, banner_position,
         banner_animation, card_slug, card_theme, accent_color, card_published,
         created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         full_name = excluded.full_name,
         job_title = excluded.job_title,
         department = excluded.department,
         company = excluded.company,
         office_location = excluded.office_location,
         email = excluded.email,
         mobile_phone = excluded.mobile_phone,
         work_phone = excluded.work_phone,
         website = excluded.website,
         bio = excluded.bio,
         linkedin_url = excluded.linkedin_url,
         facebook_url = excluded.facebook_url,
         viber_number = excluded.viber_number,
         whatsapp_number = excluded.whatsapp_number,
         avatar_url = excluded.avatar_url,
         banner_url = excluded.banner_url,
         banner_position = excluded.banner_position,
         banner_animation = excluded.banner_animation,
         card_slug = excluded.card_slug,
         card_theme = excluded.card_theme,
         accent_color = excluded.accent_color,
         card_published = excluded.card_published,
         updated_at = excluded.updated_at`
    )
    .bind(
      userId,
      normalized.fullName,
      normalized.jobTitle,
      normalized.department,
      normalized.company,
      normalized.officeLocation,
      normalized.email,
      normalized.mobilePhone,
      normalized.workPhone,
      normalized.website,
      normalized.bio,
      normalized.linkedinUrl,
      normalized.facebookUrl,
      normalized.viberNumber,
      normalized.whatsappNumber,
      normalized.avatarUrl,
      normalized.bannerUrl,
      normalized.bannerPosition,
      normalized.bannerAnimation,
      normalized.cardSlug,
      normalized.cardTheme,
      normalized.accentColor,
      normalized.cardPublished ? 1 : 0,
      now,
      now
    )
    .run();

  return normalized;
}

export async function getPublicCardBySlug(
  db: SqlDatabase,
  rawSlug: string
): Promise<PublicBusinessCard | null> {
  const cleanSlug = rawSlug.trim().toLowerCase();
  if (!SLUG_SAFE_REGEX.test(cleanSlug)) return null;

  const row = await db
    .prepare(
      `SELECT * FROM employee_profiles
       WHERE card_slug = ? AND card_published = 1
       LIMIT 1`
    )
    .bind(cleanSlug)
    .first<Record<string, unknown>>();

  if (!row) return null;

  return {
    id: String(row.card_slug),
    ownerId: String(row.user_id),
    isPublished: true,
    fullName: String(row.full_name || ''),
    jobTitle: String(row.job_title || ''),
    department: String(row.department || ''),
    company: String(row.company || DEFAULT_COMPANY),
    officeLocation: String(row.office_location || ''),
    email: String(row.email || ''),
    mobilePhone: String(row.mobile_phone || ''),
    workPhone: String(row.work_phone || ''),
    website: String(row.website || ''),
    bio: String(row.bio || ''),
    linkedinUrl: String(row.linkedin_url || ''),
    facebookUrl: String(row.facebook_url || ''),
    viberNumber: String(row.viber_number || ''),
    whatsappNumber: String(row.whatsapp_number || ''),
    avatarUrl: String(row.avatar_url || ''),
    bannerUrl: String(row.banner_url || DEFAULT_BANNER_URL),
    bannerPosition: normalizeBannerPosition(row.banner_position),
    bannerAnimation: normalizeBannerAnimation(row.banner_animation),
    cardTheme: normalizeCardTheme(row.card_theme),
    accentColor: sanitizeHexColor(row.accent_color, '#0054A6'),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export async function saveSignatureProfile(
  db: SqlDatabase,
  userId: string,
  profile: SignatureProfile
): Promise<SignatureProfile> {
  const now = new Date().toISOString();
  const normalized: SignatureProfile = {
    fullName: (profile.fullName || '').trim().slice(0, 120),
    jobTitle: (profile.jobTitle || '').trim().slice(0, 120),
    department: (profile.department || '').trim().slice(0, 120),
    contactNumber: (profile.contactNumber || '').trim().slice(0, 64),
    email: (profile.email || '').trim().slice(0, 254),
    company: (profile.company || DEFAULT_COMPANY).trim().slice(0, 160),
    address: (profile.address || DEFAULT_ADDRESS).trim().slice(0, 300),
  };

  await db
    .prepare(
      `INSERT INTO signature_profiles (
         user_id, full_name, job_title, department, contact_number, email, company, address, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         full_name = excluded.full_name,
         job_title = excluded.job_title,
         department = excluded.department,
         contact_number = excluded.contact_number,
         email = excluded.email,
         company = excluded.company,
         address = excluded.address,
         updated_at = excluded.updated_at`
    )
    .bind(
      userId,
      normalized.fullName,
      normalized.jobTitle,
      normalized.department,
      normalized.contactNumber,
      normalized.email,
      normalized.company,
      normalized.address,
      now
    )
    .run();

  return normalized;
}

export interface CreateShortLinkInput {
  url?: unknown;
  title?: unknown;
  slug?: unknown;
  provider?: unknown;
  portableShortUrl?: unknown;
}

export interface CreateShortLinkResult {
  link: ShortenedLinkItem;
  alreadyExisted: boolean;
}

export async function createShortLink(
  db: SqlDatabase,
  userId: string,
  origin: string,
  input: CreateShortLinkInput
): Promise<CreateShortLinkResult> {
  const originalUrl = validateDestinationUrl(input.url);
  if (!originalUrl) {
    throw new ValidationError('Please enter a valid http:// or https:// destination URL.');
  }

  const provider: 'native' | 'portable' = input.provider === 'portable' ? 'portable' : 'native';
  const title = deriveLinkTitle(input.title, originalUrl);
  const requestedSlugRaw = typeof input.slug === 'string' ? input.slug.trim() : '';

  let slug = '';
  if (requestedSlugRaw) {
    const cleaned = sanitizeShortSlug(requestedSlugRaw);
    if (!cleaned) {
      throw new ValidationError(
        'Custom slug must be 2–64 characters using letters, numbers, hyphens, or underscores, and cannot use reserved words.'
      );
    }
    slug = cleaned;
  }

  if (provider === 'portable') {
    const portableUrl =
      typeof input.portableShortUrl === 'string' && validateDestinationUrl(input.portableShortUrl)
        ? input.portableShortUrl.trim().slice(0, 2048)
        : '';
    if (!portableUrl) {
      throw new ValidationError('Portable short URL payload is invalid.');
    }

    let finalPortableSlug = slug || generateShortSlug(6);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const taken = await db
        .prepare(`SELECT id FROM short_links WHERE slug = ? LIMIT 1`)
        .bind(finalPortableSlug)
        .first<{ id: string }>();
      if (!taken) break;
      finalPortableSlug = `${finalPortableSlug.slice(0, 48)}-${generateShortSlug(4)}`;
    }

    const id = makeId('lnk');
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO short_links (id, user_id, title, original_url, short_url, slug, provider, clicks, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'portable', 0, ?, ?)`
      )
      .bind(id, userId, title, originalUrl, portableUrl, finalPortableSlug, now, now)
      .run();

    return {
      link: {
        id,
        title,
        originalUrl,
        shortUrl: portableUrl,
        slug: finalPortableSlug,
        provider: 'portable',
        clicks: 0,
        createdAt: now,
      },
      alreadyExisted: false,
    };
  }

  // Native shortener backed by SQL database
  if (slug) {
    const existingBySlug = await db
      .prepare(
        `SELECT id, user_id, title, original_url, short_url, slug, provider, clicks, created_at
         FROM short_links WHERE slug = ? LIMIT 1`
      )
      .bind(slug)
      .first<Record<string, unknown>>();

    if (existingBySlug) {
      if (
        String(existingBySlug.user_id) === userId &&
        String(existingBySlug.original_url) === originalUrl
      ) {
        return {
          link: {
            id: String(existingBySlug.id),
            title: String(existingBySlug.title),
            originalUrl: String(existingBySlug.original_url),
            shortUrl: String(existingBySlug.short_url),
            slug: String(existingBySlug.slug),
            provider: existingBySlug.provider === 'portable' ? 'portable' : 'native',
            clicks: Number(existingBySlug.clicks) || 0,
            createdAt: String(existingBySlug.created_at),
          },
          alreadyExisted: true,
        };
      }
      throw new SlugConflictError(
        `The custom keyword "${slug}" is already in use. Please choose a different slug.`
      );
    }
  } else {
    // Reuse existing native short link for this user + destination URL if one already exists
    const existingByUrl = await db
      .prepare(
        `SELECT id, title, original_url, short_url, slug, provider, clicks, created_at
         FROM short_links
         WHERE user_id = ? AND original_url = ? AND provider = 'native'
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .bind(userId, originalUrl)
      .first<Record<string, unknown>>();

    if (existingByUrl) {
      return {
        link: {
          id: String(existingByUrl.id),
          title: String(existingByUrl.title),
          originalUrl: String(existingByUrl.original_url),
          shortUrl: String(existingByUrl.short_url),
          slug: String(existingByUrl.slug),
          provider: 'native',
          clicks: Number(existingByUrl.clicks) || 0,
          createdAt: String(existingByUrl.created_at),
        },
        alreadyExisted: true,
      };
    }

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = generateShortSlug(6);
      const exists = await db
        .prepare(`SELECT id FROM short_links WHERE slug = ? LIMIT 1`)
        .bind(candidate)
        .first<{ id: string }>();
      if (!exists) {
        slug = candidate;
        break;
      }
    }
    if (!slug) {
      slug = generateShortSlug(8);
    }
  }

  const id = makeId('lnk');
  const now = new Date().toISOString();
  const shortUrl = buildShortUrl(origin, slug);

  await db
    .prepare(
      `INSERT INTO short_links (id, user_id, title, original_url, short_url, slug, provider, clicks, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'native', 0, ?, ?)`
    )
    .bind(id, userId, title, originalUrl, shortUrl, slug, now, now)
    .run();

  return {
    link: {
      id,
      title,
      originalUrl,
      shortUrl,
      slug,
      provider: 'native',
      clicks: 0,
      createdAt: now,
    },
    alreadyExisted: false,
  };
}

export interface SaveYourlsShortLinkInput {
  originalUrl: string;
  shortUrl: string;
  slug: string;
  title: string;
  alreadyExisted: boolean;
}

export async function saveYourlsShortLink(
  db: SqlDatabase,
  userId: string,
  input: SaveYourlsShortLinkInput
): Promise<CreateShortLinkResult> {
  const cleanOriginalUrl = validateDestinationUrl(input.originalUrl) || input.originalUrl;
  const cleanShortUrl = validateDestinationUrl(input.shortUrl) || input.shortUrl;
  const cleanSlug = sanitizeShortSlug(input.slug) || input.slug.trim().slice(0, 64) || generateShortSlug(6);
  const title = deriveLinkTitle(input.title, cleanOriginalUrl);

  const existingOwned = await db
    .prepare(
      `SELECT id, title, original_url, short_url, slug, provider, clicks, created_at
       FROM short_links
       WHERE user_id = ? AND (short_url = ? OR slug = ? COLLATE NOCASE)
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .bind(userId, cleanShortUrl, cleanSlug)
    .first<Record<string, unknown>>();

  if (existingOwned) {
    return {
      link: {
        id: String(existingOwned.id),
        title: String(existingOwned.title),
        originalUrl: String(existingOwned.original_url),
        shortUrl: String(existingOwned.short_url),
        slug: String(existingOwned.slug),
        provider: 'yourls',
        clicks: Number(existingOwned.clicks) || 0,
        createdAt: String(existingOwned.created_at),
      },
      alreadyExisted: true,
    };
  }

  // Ensure DB slug stays unique even if another workspace user shortened the same YOURLS URL
  let dbSlug = cleanSlug;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const taken = await db
      .prepare(`SELECT id FROM short_links WHERE slug = ? COLLATE NOCASE LIMIT 1`)
      .bind(dbSlug)
      .first<{ id: string }>();
    if (!taken) break;
    dbSlug = `${cleanSlug.slice(0, 48)}-${generateShortSlug(4)}`;
  }

  const id = makeId('lnk');
  const now = new Date().toISOString();

  try {
    await db
      .prepare(
        `INSERT INTO short_links (id, user_id, title, original_url, short_url, slug, provider, clicks, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'yourls', 0, ?, ?)`
      )
      .bind(id, userId, title, cleanOriginalUrl, cleanShortUrl, dbSlug, now, now)
      .run();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    // Backwards compatibility with existing D1 tables created with CHECK (provider IN ('native', 'portable'))
    if (/check constraint/i.test(message)) {
      await db
        .prepare(
          `INSERT INTO short_links (id, user_id, title, original_url, short_url, slug, provider, clicks, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'native', 0, ?, ?)`
        )
        .bind(id, userId, title, cleanOriginalUrl, cleanShortUrl, dbSlug, now, now)
        .run();
    } else {
      throw err;
    }
  }

  return {
    link: {
      id,
      title,
      originalUrl: cleanOriginalUrl,
      shortUrl: cleanShortUrl,
      slug: cleanSlug,
      provider: 'yourls',
      clicks: 0,
      createdAt: now,
    },
    alreadyExisted: Boolean(input.alreadyExisted),
  };
}

export async function getOwnedShortLink(
  db: SqlDatabase,
  userId: string,
  linkId: string,
  yourlsOrigin = 'https://utx.ph'
): Promise<ShortenedLinkItem | null> {
  const safeId = sanitizeId(linkId, 'lnk');
  const row = await db
    .prepare(
      `SELECT id, title, original_url, short_url, slug, provider, clicks, created_at
       FROM short_links WHERE id = ? AND user_id = ? LIMIT 1`
    )
    .bind(safeId, userId)
    .first<Record<string, unknown>>();

  if (!row) return null;
  return {
    id: String(row.id),
    title: String(row.title || 'Short Link'),
    originalUrl: String(row.original_url || ''),
    shortUrl: String(row.short_url || ''),
    slug: String(row.slug || ''),
    provider: normalizeShortLinkProvider(row.provider, row.short_url, yourlsOrigin),
    clicks: Number(row.clicks) || 0,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function syncShortLinkClicksCount(
  db: SqlDatabase,
  userId: string,
  linkId: string,
  clicks: number
): Promise<void> {
  const safeId = sanitizeId(linkId, 'lnk');
  const safeClicks = Math.max(0, Math.floor(clicks));
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE short_links
       SET clicks = CASE WHEN ? > clicks THEN ? ELSE clicks END,
           updated_at = ?
       WHERE id = ? AND user_id = ?`
    )
    .bind(safeClicks, safeClicks, now, safeId, userId)
    .run();
}

export async function deleteShortLink(
  db: SqlDatabase,
  userId: string,
  linkId: string,
  meta?: AuditRequestMeta
): Promise<void> {
  const safeId = sanitizeId(linkId, 'lnk');
  const existing = await db
    .prepare(`SELECT title, short_url AS shortUrl FROM short_links WHERE id = ? AND user_id = ? LIMIT 1`)
    .bind(safeId, userId)
    .first<{ title: string; shortUrl: string }>();

  await db
    .prepare(`DELETE FROM short_link_clicks WHERE link_id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();
  await db
    .prepare(`DELETE FROM short_links WHERE id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();

  if (existing) {
    await recordAuditEventForUserId(db, userId, {
      category: 'shortener',
      eventType: 'short_link_deleted',
      action: `Deleted Short Link (${existing.title})`,
      detail: existing.shortUrl,
      status: 'warning',
      meta,
    });
  }
}

export async function resolveAndTrackShortSlug(
  db: SqlDatabase,
  rawSlug: string,
  ctx: RequestClientContext,
  meta?: AuditRequestMeta
): Promise<{ destinationUrl: string; linkId: string } | null> {
  const cleanSlug = rawSlug.trim();
  if (!cleanSlug || cleanSlug.length > 64) return null;

  const row = await db
    .prepare(`SELECT id, user_id, title, original_url FROM short_links WHERE slug = ? LIMIT 1`)
    .bind(cleanSlug)
    .first<{ id: string; user_id: string; title: string; original_url: string }>();

  if (!row) return null;

  const safeDest = validateDestinationUrl(row.original_url);
  if (!safeDest) return null;

  const now = new Date().toISOString();
  const clickId = makeId('clk');

  await Promise.all([
    db
      .prepare(`UPDATE short_links SET clicks = clicks + 1, updated_at = ? WHERE id = ?`)
      .bind(now, row.id)
      .run(),
    db
      .prepare(
        `INSERT INTO short_link_clicks (
           id, link_id, user_id, country, country_code, region, city, timezone, referrer, source, device, clicked_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        clickId,
        row.id,
        row.user_id,
        (ctx.country || 'Unknown Region').slice(0, 80),
        ctx.countryCode.slice(0, 8),
        ctx.region.slice(0, 100),
        ctx.city.slice(0, 100),
        ctx.timezone.slice(0, 80),
        (ctx.referrerHost || 'Direct').slice(0, 256),
        (ctx.source || 'Direct / Short Link').slice(0, 120),
        ctx.device,
        now
      )
      .run(),
  ]);

  await recordAuditEventForUserId(db, row.user_id, {
    category: 'shortener',
    eventType: 'short_link_redirect',
    action: `Short Link Opened (/s/${cleanSlug})`,
    detail: `${row.title || cleanSlug} · ${ctx.source || 'Direct'} · ${ctx.device}`,
    status: 'success',
    meta,
  });

  return { destinationUrl: safeDest, linkId: row.id };
}

export async function recordShortLinkClick(
  db: SqlDatabase,
  userId: string,
  linkId: string,
  input: {
    country?: string;
    countryCode?: string;
    region?: string;
    city?: string;
    timezone?: string;
    referrer?: string;
    source?: string;
    device?: ClickDeviceType;
  }
): Promise<ShortLinkClickEvent | null> {
  const safeLinkId = sanitizeId(linkId, 'lnk');
  const owned = await db
    .prepare(`SELECT id FROM short_links WHERE id = ? AND user_id = ? LIMIT 1`)
    .bind(safeLinkId, userId)
    .first<{ id: string }>();

  if (!owned) return null;

  const clickId = makeId('clk');
  const now = new Date().toISOString();
  const event: ShortLinkClickEvent = {
    id: clickId,
    linkId: safeLinkId,
    country: (input.country?.trim() || 'Unknown Region').slice(0, 80),
    countryCode: (input.countryCode?.trim() || '').slice(0, 8),
    region: (input.region?.trim() || '').slice(0, 100),
    city: (input.city?.trim() || '').slice(0, 100),
    timezone: (input.timezone?.trim() || '').slice(0, 80),
    referrer: (input.referrer?.trim() || 'Direct').slice(0, 256),
    source: (input.source?.trim() || 'Direct / Workspace').slice(0, 120),
    device: normalizeDevice(input.device),
    clickedAt: now,
  };

  await Promise.all([
    db
      .prepare(`UPDATE short_links SET clicks = clicks + 1, updated_at = ? WHERE id = ? AND user_id = ?`)
      .bind(now, safeLinkId, userId)
      .run(),
    db
      .prepare(
        `INSERT INTO short_link_clicks (
           id, link_id, user_id, country, country_code, region, city, timezone, referrer, source, device, clicked_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        event.id,
        event.linkId,
        userId,
        event.country,
        event.countryCode,
        event.region,
        event.city,
        event.timezone,
        event.referrer,
        event.source,
        event.device,
        event.clickedAt
      )
      .run(),
  ]);

  return event;
}

export async function listShortLinkClicks(
  db: SqlDatabase,
  userId: string,
  linkId: string
): Promise<ShortLinkClickEvent[]> {
  const safeLinkId = sanitizeId(linkId, 'lnk');
  const res = await db
    .prepare(
      `SELECT id, link_id, country, country_code, region, city, timezone, referrer, source, device, clicked_at
       FROM short_link_clicks
       WHERE link_id = ? AND user_id = ?
       ORDER BY clicked_at DESC
       LIMIT 100`
    )
    .bind(safeLinkId, userId)
    .all<Record<string, unknown>>();

  return (res.results || []).map((row) => ({
    id: String(row.id),
    linkId: String(row.link_id),
    country: String(row.country || 'Unknown Region'),
    countryCode: String(row.country_code || ''),
    region: String(row.region || ''),
    city: String(row.city || ''),
    timezone: String(row.timezone || ''),
    referrer: String(row.referrer || 'Direct'),
    source: String(row.source || 'Direct / Workspace'),
    device: normalizeDevice(row.device),
    clickedAt: String(row.clicked_at || new Date().toISOString()),
  }));
}

export async function saveQrPreset(
  db: SqlDatabase,
  userId: string,
  item: SavedQrItem
): Promise<SavedQrItem> {
  const safeId = sanitizeId(item.id, 'qr');
  const now = new Date().toISOString();
  const safeType: QrPayloadType = VALID_QR_TYPES.has(item.type) ? item.type : 'url';
  const cleanShortLinkId =
    item.shortLinkId && ID_SAFE_REGEX.test(item.shortLinkId) ? item.shortLinkId : undefined;

  const normalized: SavedQrItem = {
    id: safeId,
    label: (item.label?.trim() || 'Saved QR').slice(0, 120),
    type: safeType,
    payload: (item.payload?.trim() || 'https://www.uratex.com.ph').slice(0, 2048),
    fgColor: sanitizeHexColor(item.fgColor, '#0054A6'),
    bgColor: sanitizeHexColor(item.bgColor, '#FFFFFF'),
    includeLogo: Boolean(item.includeLogo),
    scans: Math.max(0, Math.floor(item.scans || 0)),
    shortUrl: item.shortUrl ? item.shortUrl.trim().slice(0, 2048) : undefined,
    shortLinkId: cleanShortLinkId,
    utmSource: item.utmSource ? item.utmSource.trim().slice(0, 120) : undefined,
    utmMedium: item.utmMedium ? item.utmMedium.trim().slice(0, 120) : undefined,
    utmCampaign: item.utmCampaign ? item.utmCampaign.trim().slice(0, 120) : undefined,
    createdAt: item.createdAt || now,
    updatedAt: now,
  };

  await db
    .prepare(
      `INSERT INTO qr_presets (
         id, user_id, label, type, payload, fg_color, bg_color, include_logo,
         scans, short_url, short_link_id, utm_source, utm_medium, utm_campaign,
         created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         label = excluded.label,
         type = excluded.type,
         payload = excluded.payload,
         fg_color = excluded.fg_color,
         bg_color = excluded.bg_color,
         include_logo = excluded.include_logo,
         short_url = excluded.short_url,
         short_link_id = excluded.short_link_id,
         utm_source = excluded.utm_source,
         utm_medium = excluded.utm_medium,
         utm_campaign = excluded.utm_campaign,
         updated_at = excluded.updated_at
       WHERE qr_presets.user_id = excluded.user_id`
    )
    .bind(
      normalized.id,
      userId,
      normalized.label,
      normalized.type,
      normalized.payload,
      normalized.fgColor,
      normalized.bgColor,
      normalized.includeLogo ? 1 : 0,
      normalized.scans || 0,
      normalized.shortUrl ?? null,
      normalized.shortLinkId ?? null,
      normalized.utmSource ?? null,
      normalized.utmMedium ?? null,
      normalized.utmCampaign ?? null,
      normalized.createdAt,
      now
    )
    .run();

  return normalized;
}

export async function linkQrPresetShortUrl(
  db: SqlDatabase,
  userId: string,
  presetId: string,
  shortUrl: string,
  shortLinkId?: string,
  meta?: AuditRequestMeta
): Promise<void> {
  const safeId = sanitizeId(presetId, 'qr');
  const cleanLinkId =
    shortLinkId && ID_SAFE_REGEX.test(shortLinkId) ? shortLinkId : null;
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE qr_presets
       SET short_url = ?, short_link_id = COALESCE(?, short_link_id), updated_at = ?
       WHERE id = ? AND user_id = ?`
    )
    .bind(shortUrl.trim().slice(0, 2048), cleanLinkId, now, safeId, userId)
    .run();

  await recordAuditEventForUserId(db, userId, {
    category: 'qr',
    eventType: 'qr_short_link_attached',
    action: 'Attached Short URL to QR Preset',
    detail: shortUrl.trim().slice(0, 240),
    status: 'success',
    meta,
  });
}

export async function deleteQrPreset(
  db: SqlDatabase,
  userId: string,
  presetId: string,
  meta?: AuditRequestMeta
): Promise<void> {
  const safeId = sanitizeId(presetId, 'qr');
  const existing = await db
    .prepare(`SELECT label, type FROM qr_presets WHERE id = ? AND user_id = ? LIMIT 1`)
    .bind(safeId, userId)
    .first<{ label: string; type: string }>();

  await db
    .prepare(`DELETE FROM qr_scan_events WHERE preset_id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();
  await db
    .prepare(`DELETE FROM qr_presets WHERE id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();

  if (existing) {
    await recordAuditEventForUserId(db, userId, {
      category: 'qr',
      eventType: 'qr_preset_deleted',
      action: `Deleted QR Preset (${existing.label})`,
      detail: existing.type.toUpperCase(),
      status: 'warning',
      meta,
    });
  }
}

export async function recordQrScan(
  db: SqlDatabase,
  userId: string,
  presetId: string,
  input: {
    country?: string;
    countryCode?: string;
    region?: string;
    city?: string;
    timezone?: string;
    os?: QrOsType;
    browser?: string;
    device?: ClickDeviceType;
    channel?: string;
  },
  meta?: AuditRequestMeta
): Promise<QrScanEvent | null> {
  const safePresetId = sanitizeId(presetId, 'qr');
  const owned = await db
    .prepare(`SELECT id, label FROM qr_presets WHERE id = ? AND user_id = ? LIMIT 1`)
    .bind(safePresetId, userId)
    .first<{ id: string; label: string }>();

  if (!owned) return null;

  const scanId = makeId('scn');
  const now = new Date().toISOString();
  const event: QrScanEvent = {
    id: scanId,
    presetId: safePresetId,
    country: (input.country?.trim() || 'Unknown Region').slice(0, 80),
    countryCode: (input.countryCode?.trim() || '').slice(0, 8),
    region: (input.region?.trim() || '').slice(0, 100),
    city: (input.city?.trim() || '').slice(0, 100),
    timezone: (input.timezone?.trim() || '').slice(0, 80),
    os: normalizeOs(input.os),
    browser: (input.browser?.trim() || 'Other').slice(0, 64),
    device: normalizeDevice(input.device),
    channel: (input.channel?.trim() || 'Direct QR Test Scan').slice(0, 120),
    scannedAt: now,
  };

  await Promise.all([
    db
      .prepare(`UPDATE qr_presets SET scans = scans + 1, updated_at = ? WHERE id = ? AND user_id = ?`)
      .bind(now, safePresetId, userId)
      .run(),
    db
      .prepare(
        `INSERT INTO qr_scan_events (
           id, preset_id, user_id, country, country_code, region, city, timezone, os, browser, device, channel, scanned_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        event.id,
        event.presetId,
        userId,
        event.country,
        event.countryCode,
        event.region,
        event.city,
        event.timezone,
        event.os,
        event.browser,
        event.device,
        event.channel,
        event.scannedAt
      )
      .run(),
  ]);

  await recordAuditEventForUserId(db, userId, {
    category: 'qr',
    eventType: 'qr_scan_recorded',
    action: `Recorded QR Scan (${owned.label})`,
    detail: `${event.channel} · ${event.os} (${event.device})`,
    status: 'success',
    meta,
  });

  return event;
}

export async function listQrScans(
  db: SqlDatabase,
  userId: string,
  presetId: string
): Promise<QrScanEvent[]> {
  const safePresetId = sanitizeId(presetId, 'qr');
  const res = await db
    .prepare(
      `SELECT id, preset_id, country, country_code, region, city, timezone, os, browser, device, channel, scanned_at
       FROM qr_scan_events
       WHERE preset_id = ? AND user_id = ?
       ORDER BY scanned_at DESC
       LIMIT 100`
    )
    .bind(safePresetId, userId)
    .all<Record<string, unknown>>();

  return (res.results || []).map((row) => ({
    id: String(row.id),
    presetId: String(row.preset_id),
    country: String(row.country || 'Unknown Region'),
    countryCode: String(row.country_code || ''),
    region: String(row.region || ''),
    city: String(row.city || ''),
    timezone: String(row.timezone || ''),
    os: normalizeOs(row.os),
    browser: String(row.browser || 'Other'),
    device: normalizeDevice(row.device),
    channel: String(row.channel || 'Direct QR Test Scan'),
    scannedAt: String(row.scanned_at || new Date().toISOString()),
  }));
}

export async function incrementMetric(
  db: SqlDatabase,
  userId: string,
  metricKey: keyof SuiteMetrics
): Promise<void> {
  const now = new Date().toISOString();
  const qrInc = metricKey === 'qrGenerated' ? 1 : 0;
  const linkInc = metricKey === 'linksShortened' ? 1 : 0;
  const sigInc = metricKey === 'signaturesCreated' ? 1 : 0;
  const logoInc = metricKey === 'logosDownloaded' ? 1 : 0;

  await db
    .prepare(
      `INSERT INTO suite_metrics (
         user_id, qr_generated, links_shortened, signatures_created, logos_downloaded, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         qr_generated = suite_metrics.qr_generated + ?,
         links_shortened = suite_metrics.links_shortened + ?,
         signatures_created = suite_metrics.signatures_created + ?,
         logos_downloaded = suite_metrics.logos_downloaded + ?,
         updated_at = excluded.updated_at`
    )
    .bind(userId, qrInc, linkInc, sigInc, logoInc, now, qrInc, linkInc, sigInc, logoInc)
    .run();
}

export async function addActivity(
  db: SqlDatabase,
  userId: string,
  entry: Omit<ActivityEntry, 'id' | 'timestamp'>,
  meta?: AuditRequestMeta
): Promise<ActivityEntry> {
  const id = makeId('act');
  const now = new Date().toISOString();
  const tool = VALID_TOOLS.has(entry.tool) ? entry.tool : 'qr';
  const action = (entry.action.trim() || 'Workspace Action').slice(0, 160);
  const detail = (entry.detail.trim() || '').slice(0, 240);

  await db
    .prepare(
      `INSERT INTO activity_logs (id, user_id, tool, action, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(id, userId, tool, action, detail, now)
    .run();

  await recordAuditEventForUserId(db, userId, {
    category: tool,
    eventType: 'tool_activity',
    action,
    detail,
    status: 'success',
    meta,
    createdAt: now,
  });

  return {
    id,
    tool,
    action,
    detail,
    timestamp: now,
  };
}

// ============================================================================
// Schema Upgrade Runner (Cloudflare D1 + Local SQLite Safe Migration)
// ============================================================================

const upgradedDbs = new WeakSet<object>();

export async function ensureSchemaUpgraded(db: SqlDatabase): Promise<void> {
  if (upgradedDbs.has(db)) return;

  const colsRes = await db
    .prepare(`SELECT name FROM pragma_table_info('users')`)
    .all<{ name: string }>();
  const existingCols = new Set((colsRes.results || []).map((r) => String(r.name)));

  if (existingCols.size > 0) {
    const migrations: Array<[string, string]> = [
      ['role', `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'employee'`],
      ['totp_enabled', `ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0`],
      ['totp_secret', `ALTER TABLE users ADD COLUMN totp_secret TEXT NOT NULL DEFAULT ''`],
      [
        'totp_pending_secret',
        `ALTER TABLE users ADD COLUMN totp_pending_secret TEXT NOT NULL DEFAULT ''`,
      ],
      [
        'totp_last_used_step',
        `ALTER TABLE users ADD COLUMN totp_last_used_step INTEGER NOT NULL DEFAULT -1`,
      ],
      [
        'totp_backup_codes_json',
        `ALTER TABLE users ADD COLUMN totp_backup_codes_json TEXT NOT NULL DEFAULT '[]'`,
      ],
    ];

    for (const [col, ddl] of migrations) {
      if (!existingCols.has(col)) {
        try {
          await db.prepare(ddl).run();
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!/duplicate column name/i.test(msg)) {
            throw err;
          }
        }
      }
    }
  }

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS totp_challenges (
         token_hash TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         expires_at TEXT NOT NULL,
         created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
         FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       )`
    )
    .run();

  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_totp_challenges_user_id ON totp_challenges (user_id)`)
    .run();
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_totp_challenges_expires_at ON totp_challenges (expires_at)`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS app_settings (
         key TEXT PRIMARY KEY,
         value TEXT NOT NULL,
         updated_by TEXT NOT NULL DEFAULT '',
         updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS signature_generations (
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         full_name TEXT NOT NULL DEFAULT '',
         job_title TEXT NOT NULL DEFAULT '',
         department TEXT NOT NULL DEFAULT '',
         contact_number TEXT NOT NULL DEFAULT '',
         email TEXT NOT NULL DEFAULT '',
         company TEXT NOT NULL DEFAULT 'MULTIFLEX RNC PHILS., INC.',
         office_location TEXT NOT NULL DEFAULT '',
         branch_label TEXT NOT NULL DEFAULT '',
         geo_location TEXT NOT NULL DEFAULT '',
         source_action TEXT NOT NULL DEFAULT 'copy_signature',
         generated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
         FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
       )`
    )
    .run();

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_signature_generations_user_time
       ON signature_generations (user_id, generated_at DESC)`
    )
    .run();
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_signature_generations_time
       ON signature_generations (generated_at DESC)`
    )
    .run();

  // One-time safe backfill for users who generated email signatures before signature_generations existed
  try {
    const existingGenCount = await db
      .prepare(`SELECT COUNT(*) AS total FROM signature_generations`)
      .first<{ total: number }>();

    if (Number(existingGenCount?.total ?? 0) === 0) {
      const priorRows = await db
        .prepare(
          `SELECT al.id AS act_id, al.user_id AS user_id, al.created_at AS created_at,
                  u.display_name AS u_name, u.username AS u_username, u.email AS u_email,
                  sp.full_name AS sp_name, sp.job_title AS sp_job, sp.department AS sp_dept,
                  sp.contact_number AS sp_phone, sp.email AS sp_email, sp.company AS sp_company, sp.address AS sp_addr,
                  ep.full_name AS ep_name, ep.job_title AS ep_job, ep.department AS ep_dept,
                  ep.mobile_phone AS ep_phone, ep.email AS ep_email, ep.company AS ep_company, ep.office_location AS ep_addr
           FROM activity_logs al
           INNER JOIN users u ON u.id = al.user_id
           LEFT JOIN signature_profiles sp ON sp.user_id = al.user_id
           LEFT JOIN employee_profiles ep ON ep.user_id = al.user_id
           WHERE al.tool = 'signature'
           ORDER BY al.created_at DESC
           LIMIT 500`
        )
        .all<Record<string, unknown>>();

      for (const row of priorRows.results || []) {
        const officeLoc = String(row.sp_addr || row.ep_addr || DEFAULT_ADDRESS);
        const branchLabel = deriveBranchLabel(officeLoc);
        const fullName = String(
          row.sp_name || row.ep_name || row.u_name || row.u_username || 'Uratex Employee'
        );
        await db
          .prepare(
            `INSERT OR IGNORE INTO signature_generations (
               id, user_id, full_name, job_title, department, contact_number, email,
               company, office_location, branch_label, geo_location, source_action, generated_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'historical_backfill', ?)`
          )
          .bind(
            `sig-bf-${String(row.act_id)}`,
            String(row.user_id),
            fullName.slice(0, 120),
            String(row.sp_job || row.ep_job || '').slice(0, 120),
            String(row.sp_dept || row.ep_dept || '').slice(0, 120),
            String(row.sp_phone || row.ep_phone || '').slice(0, 64),
            String(row.sp_email || row.ep_email || row.u_email || '').slice(0, 254),
            String(row.sp_company || row.ep_company || DEFAULT_COMPANY).slice(0, 160),
            officeLoc.slice(0, 300),
            branchLabel.slice(0, 80),
            String(row.created_at || new Date().toISOString())
          )
          .run();
      }
    }
  } catch {
    // Ignore if activity_logs does not exist yet on fresh DB initialization
  }

  // Guarantee jenor.ricafort@uratex.com.ph is always Super Admin
  await db
    .prepare(
      `UPDATE users SET role = 'super_admin' WHERE email = ? COLLATE NOCASE AND role != 'super_admin'`
    )
    .bind(SUPER_ADMIN_EMAIL)
    .run();

  // Organization-wide audit logs table
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS system_event_logs (
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL DEFAULT '',
         actor_email TEXT NOT NULL DEFAULT '',
         actor_username TEXT NOT NULL DEFAULT '',
         actor_display_name TEXT NOT NULL DEFAULT '',
         actor_role TEXT NOT NULL DEFAULT '',
         category TEXT NOT NULL CHECK (category IN ('auth', 'security', 'admin', 'profile', 'card', 'qr', 'shortener', 'signature', 'logos', 'system')),
         event_type TEXT NOT NULL,
         action TEXT NOT NULL,
         detail TEXT NOT NULL DEFAULT '',
         status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'warning', 'failure')),
         ip_or_geo TEXT NOT NULL DEFAULT '',
         user_agent TEXT NOT NULL DEFAULT '',
         created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       )`
    )
    .run();

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_system_event_logs_created ON system_event_logs (created_at DESC)`
    )
    .run();
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_system_event_logs_category_created ON system_event_logs (category, created_at DESC)`
    )
    .run();
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_system_event_logs_user_created ON system_event_logs (user_id, created_at DESC)`
    )
    .run();

  // Safe one-time backfill from prior activity_logs if system_event_logs is empty
  try {
    const existingLogCount = await db
      .prepare(`SELECT COUNT(*) AS total FROM system_event_logs`)
      .first<{ total: number }>();

    if (Number(existingLogCount?.total ?? 0) === 0) {
      const priorActivities = await db
        .prepare(
          `SELECT al.id, al.user_id AS userId, al.tool, al.action, al.detail, al.created_at AS createdAt,
                  u.email, u.username, u.display_name AS displayName, u.role
           FROM activity_logs al
           INNER JOIN users u ON u.id = al.user_id
           ORDER BY al.created_at DESC
           LIMIT 500`
        )
        .all<Record<string, unknown>>();

      for (const row of priorActivities.results || []) {
        const email = String(row.email || '').trim().toLowerCase();
        await db
          .prepare(
            `INSERT OR IGNORE INTO system_event_logs (
               id, user_id, actor_email, actor_username, actor_display_name, actor_role,
               category, event_type, action, detail, status, ip_or_geo, user_agent, created_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, 'historical_activity', ?, ?, 'success', '', '', ?)`
          )
          .bind(
            `log-bf-${String(row.id)}`,
            String(row.userId),
            email,
            String(row.username || ''),
            String(row.displayName || row.username || ''),
            normalizeRole(row.role, email),
            normalizeAuditCategory(row.tool),
            String(row.action || 'Workspace Action').slice(0, 160),
            String(row.detail || '').slice(0, 240),
            String(row.createdAt || new Date().toISOString())
          )
          .run();
      }
    }
  } catch {
    // Ignore if activity_logs does not exist yet
  }

  upgradedDbs.add(db);
}

// ============================================================================
// Google Authenticator (RFC 6238 TOTP) 2FA Lifecycle
// ============================================================================

function parseBackupHashes(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export async function createTotpChallenge(
  db: SqlDatabase,
  userId: string,
  tokenHash: string,
  ttlMinutes = 5
): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString();

  await db
    .prepare(`DELETE FROM totp_challenges WHERE user_id = ? AND expires_at <= ?`)
    .bind(userId, now.toISOString())
    .run();

  await db
    .prepare(
      `INSERT INTO totp_challenges (token_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`
    )
    .bind(tokenHash, userId, expiresAt, now.toISOString())
    .run();
}

export async function verifyTotpChallengeAndLogin(
  db: SqlDatabase,
  tokenHash: string,
  rawCode: unknown,
  meta?: AuditRequestMeta
): Promise<AuthUserRecord> {
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (!code) {
    throw new ValidationError('Enter your 6-digit Google Authenticator code or backup code.');
  }

  const now = new Date().toISOString();
  const [row, settings] = await Promise.all([
    db
      .prepare(
        `SELECT u.id AS uid, u.username AS username, u.email AS email,
                u.display_name AS displayName, u.photo_url AS photoURL,
                u.role AS role, u.totp_enabled AS totpEnabled,
                u.totp_secret AS totpSecret, u.totp_last_used_step AS totpLastUsedStep,
                u.totp_backup_codes_json AS totpBackupCodesJson
         FROM totp_challenges c
         INNER JOIN users u ON u.id = c.user_id
         WHERE c.token_hash = ? AND c.expires_at > ?
         LIMIT 1`
      )
      .bind(tokenHash, now)
      .first<Record<string, unknown>>(),
    getAppSettings(db),
  ]);

  if (!row) {
    await recordAuditEvent(db, {
      category: 'security',
      eventType: 'totp_verify_failed',
      action: 'Failed 2FA Verification',
      detail: 'Expired or invalid two-factor challenge token',
      status: 'failure',
      meta,
    });
    throw new InvalidCredentialsError(
      'Two-factor authentication challenge expired. Please sign in with your password again.'
    );
  }

  const secret = String(row.totpSecret || '');
  const lastUsedStep = Number(row.totpLastUsedStep ?? -1);
  const totpCheck = secret
    ? await verifyTotpCode(secret, code, { window: 1, lastUsedStep })
    : { valid: false, matchedStep: null };

  const uid = String(row.uid);

  if (totpCheck.valid && totpCheck.matchedStep !== null) {
    await Promise.all([
      db
        .prepare(
          `UPDATE users SET totp_last_used_step = ?, last_login_at = ?, updated_at = ? WHERE id = ?`
        )
        .bind(totpCheck.matchedStep, now, now, uid)
        .run(),
      db.prepare(`DELETE FROM totp_challenges WHERE token_hash = ?`).bind(tokenHash).run(),
    ]);
    const authedUser = buildAuthUserRecord(row, settings.totpPolicy);
    await recordAuditEvent(db, {
      user: authedUser,
      category: 'security',
      eventType: 'login_totp_verified',
      action: 'Signed In with Google Authenticator 2FA',
      detail: authedUser.email,
      status: 'success',
      meta,
    });
    return authedUser;
  }

  const backupHashes = parseBackupHashes(row.totpBackupCodesJson);
  const backupResult = await matchAndConsumeBackupCode(code, backupHashes);
  if (backupResult.matched) {
    await Promise.all([
      db
        .prepare(
          `UPDATE users SET totp_backup_codes_json = ?, last_login_at = ?, updated_at = ? WHERE id = ?`
        )
        .bind(JSON.stringify(backupResult.remainingHashes), now, now, uid)
        .run(),
      db.prepare(`DELETE FROM totp_challenges WHERE token_hash = ?`).bind(tokenHash).run(),
    ]);
    const authedUser = buildAuthUserRecord(row, settings.totpPolicy);
    await recordAuditEvent(db, {
      user: authedUser,
      category: 'security',
      eventType: 'login_totp_backup_verified',
      action: 'Signed In via 2FA Backup Recovery Code',
      detail: `${authedUser.email} (${backupResult.remainingHashes.length} backup codes remaining)`,
      status: 'warning',
      meta,
    });
    return authedUser;
  }

  const emailLower = String(row.email || '').trim().toLowerCase();
  await recordAuditEvent(db, {
    userId: uid,
    actorEmail: emailLower,
    actorUsername: String(row.username || ''),
    actorDisplayName: String(row.displayName || row.username || ''),
    actorRole: normalizeRole(row.role, emailLower),
    category: 'security',
    eventType: 'totp_verify_failed',
    action: 'Failed 2FA Verification',
    detail: `Invalid Google Authenticator or backup code submitted for ${emailLower}`,
    status: 'failure',
    meta,
  });

  throw new ValidationError('Invalid Google Authenticator code or backup recovery code.');
}

export async function beginTotpEnrollment(
  db: SqlDatabase,
  userId: string,
  meta?: AuditRequestMeta
): Promise<{ secret: string; otpauthUri: string; accountName: string }> {
  const row = await db
    .prepare(`SELECT email, username, display_name AS displayName, role FROM users WHERE id = ? LIMIT 1`)
    .bind(userId)
    .first<{ email: string; username: string; displayName: string; role: string }>();

  if (!row) {
    throw new InvalidCredentialsError('User account not found.');
  }

  const secret = generateTotpSecret(20);
  const accountName = String(row.email || row.username);
  const otpauthUri = buildOtpAuthUri({
    secret,
    accountName,
    issuer: 'UratexHub',
  });
  const now = new Date().toISOString();

  await db
    .prepare(`UPDATE users SET totp_pending_secret = ?, updated_at = ? WHERE id = ?`)
    .bind(secret, now, userId)
    .run();

  const emailLower = String(row.email || '').trim().toLowerCase();
  await recordAuditEvent(db, {
    userId,
    actorEmail: emailLower,
    actorUsername: String(row.username || ''),
    actorDisplayName: String(row.displayName || row.username || ''),
    actorRole: normalizeRole(row.role, emailLower),
    category: 'security',
    eventType: 'totp_setup_started',
    action: 'Started Google Authenticator 2FA Setup',
    detail: accountName,
    status: 'success',
    meta,
  });

  return { secret, otpauthUri, accountName };
}

export async function confirmTotpEnrollment(
  db: SqlDatabase,
  userId: string,
  rawCode: unknown,
  meta?: AuditRequestMeta
): Promise<{ user: AuthUserRecord; backupCodes: string[] }> {
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (!code) {
    throw new ValidationError('Enter the 6-digit code shown in Google Authenticator.');
  }

  const [row, settings] = await Promise.all([
    db
      .prepare(
        `SELECT id AS uid, username, email, display_name AS displayName, photo_url AS photoURL,
                role, totp_pending_secret AS totpPendingSecret
         FROM users WHERE id = ? LIMIT 1`
      )
      .bind(userId)
      .first<Record<string, unknown>>(),
    getAppSettings(db),
  ]);

  if (!row) {
    throw new InvalidCredentialsError('User account not found.');
  }

  const pendingSecret = String(row.totpPendingSecret || '');
  if (!pendingSecret) {
    throw new ValidationError('Start Google Authenticator setup first to generate a QR key.');
  }

  const verified = await verifyTotpCode(pendingSecret, code, { window: 1 });
  if (!verified.valid || verified.matchedStep === null) {
    throw new ValidationError(
      'The 6-digit Google Authenticator code did not match. Check your device clock and try again.'
    );
  }

  const { plainCodes, hashedCodes } = await generateBackupCodes(8);
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE users
       SET totp_enabled = 1,
           totp_secret = ?,
           totp_pending_secret = '',
           totp_last_used_step = ?,
           totp_backup_codes_json = ?,
           updated_at = ?
       WHERE id = ?`
    )
    .bind(pendingSecret, verified.matchedStep, JSON.stringify(hashedCodes), now, userId)
    .run();

  const user = buildAuthUserRecord({ ...row, totpEnabled: 1 }, settings.totpPolicy);

  await recordAuditEvent(db, {
    user,
    category: 'security',
    eventType: 'totp_enabled',
    action: 'Activated Google Authenticator 2FA',
    detail: `${user.email} (8 backup codes issued)`,
    status: 'success',
    meta,
  });

  return { user, backupCodes: plainCodes };
}

export async function disableTotpEnrollment(
  db: SqlDatabase,
  userId: string,
  rawPassword: unknown,
  rawCode: unknown,
  meta?: AuditRequestMeta
): Promise<AuthUserRecord> {
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';

  if (!password) {
    throw new ValidationError('Enter your account password to disable Google Authenticator.');
  }

  const [row, settings] = await Promise.all([
    db
      .prepare(
        `SELECT id AS uid, username, email, display_name AS displayName, photo_url AS photoURL,
                password_hash AS passwordHash, role, totp_enabled AS totpEnabled,
                totp_secret AS totpSecret, totp_last_used_step AS totpLastUsedStep,
                totp_backup_codes_json AS totpBackupCodesJson
         FROM users WHERE id = ? LIMIT 1`
      )
      .bind(userId)
      .first<Record<string, unknown>>(),
    getAppSettings(db),
  ]);

  if (!row) {
    throw new InvalidCredentialsError('User account not found.');
  }

  const role = normalizeRole(row.role, String(row.email || ''));
  if (computeNeedsTotpSetup(role, false, settings.totpPolicy)) {
    throw new ForbiddenError(
      'Your organization 2FA policy requires Google Authenticator to remain enabled for your account level.'
    );
  }

  const validPass = await verifyPasswordHash(password, String(row.passwordHash || ''));
  if (!validPass) {
    throw new InvalidCredentialsError('Incorrect password.');
  }

  if (Number(row.totpEnabled) === 1) {
    const secret = String(row.totpSecret || '');
    const lastUsedStep = Number(row.totpLastUsedStep ?? -1);
    const totpCheck = secret
      ? await verifyTotpCode(secret, code, { window: 1, lastUsedStep })
      : { valid: false, matchedStep: null };

    if (!totpCheck.valid) {
      const backupHashes = parseBackupHashes(row.totpBackupCodesJson);
      const backupResult = await matchAndConsumeBackupCode(code, backupHashes);
      if (!backupResult.matched) {
        throw new ValidationError(
          'Enter a valid 6-digit Google Authenticator code or backup recovery code to confirm disabling 2FA.'
        );
      }
    }
  }

  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE users
       SET totp_enabled = 0,
           totp_secret = '',
           totp_pending_secret = '',
           totp_last_used_step = -1,
           totp_backup_codes_json = '[]',
           updated_at = ?
       WHERE id = ?`
    )
    .bind(now, userId)
    .run();

  const updatedUser = buildAuthUserRecord({ ...row, totpEnabled: 0 }, settings.totpPolicy);

  await recordAuditEvent(db, {
    user: updatedUser,
    category: 'security',
    eventType: 'totp_disabled',
    action: 'Disabled Google Authenticator 2FA',
    detail: updatedUser.email,
    status: 'warning',
    meta,
  });

  return updatedUser;
}

// ============================================================================
// App Settings & Admin User Level Management
// ============================================================================

const DEFAULT_APP_SETTINGS: AppSettings = {
  portalName: 'UratexHub',
  portalSubtitle: 'Employee Productivity Portal',
  maintenanceNotice: '',
  allowRegistration: true,
  enforceMxValidation: true,
  requirePreApprovedEmails: false,
  preApprovedEmails: [],
  totpPolicy: 'optional',
  defaultCompany: DEFAULT_COMPANY,
  defaultWebsite: 'https://www.uratex.com.ph',
  urlShortenerProviderDefault: 'yourls',
};

function parseBoolSetting(raw: string | undefined, fallback: boolean): boolean {
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return fallback;
}

export async function getAppSettings(db: SqlDatabase): Promise<AppSettings> {
  const res = await db
    .prepare(`SELECT key, value, updated_by, updated_at FROM app_settings`)
    .all<{ key: string; value: string; updated_by: string; updated_at: string }>();

  const map = new Map<string, string>();
  let latestUpdatedAt = '';
  let latestUpdatedBy = '';

  for (const row of res.results || []) {
    map.set(String(row.key), String(row.value));
    const ts = String(row.updated_at || '');
    if (ts > latestUpdatedAt) {
      latestUpdatedAt = ts;
      latestUpdatedBy = String(row.updated_by || '');
    }
  }

  let preApprovedEmails: string[] = [];
  const rawPreApproved = map.get('preApprovedEmails');
  if (rawPreApproved) {
    try {
      const parsed = JSON.parse(rawPreApproved);
      if (Array.isArray(parsed)) {
        preApprovedEmails = parsed
          .map((item) => (typeof item === 'string' ? item.trim().toLowerCase() : ''))
          .filter((email) => validateCorporateEmail(email).valid);
      }
    } catch {
      preApprovedEmails = [];
    }
  }

  const rawTotpPolicy = map.get('totpPolicy');
  const totpPolicy: TotpPolicy =
    rawTotpPolicy && VALID_TOTP_POLICIES.includes(rawTotpPolicy as TotpPolicy)
      ? (rawTotpPolicy as TotpPolicy)
      : DEFAULT_APP_SETTINGS.totpPolicy;

  const rawProvider = map.get('urlShortenerProviderDefault');
  const urlShortenerProviderDefault: 'yourls' | 'portable' =
    rawProvider === 'portable' ? 'portable' : 'yourls';

  return {
    portalName: map.get('portalName')?.trim() || DEFAULT_APP_SETTINGS.portalName,
    portalSubtitle: map.get('portalSubtitle') ?? DEFAULT_APP_SETTINGS.portalSubtitle,
    maintenanceNotice: map.get('maintenanceNotice') ?? DEFAULT_APP_SETTINGS.maintenanceNotice,
    allowRegistration: parseBoolSetting(
      map.get('allowRegistration'),
      DEFAULT_APP_SETTINGS.allowRegistration
    ),
    enforceMxValidation: parseBoolSetting(
      map.get('enforceMxValidation'),
      DEFAULT_APP_SETTINGS.enforceMxValidation
    ),
    requirePreApprovedEmails: parseBoolSetting(
      map.get('requirePreApprovedEmails'),
      DEFAULT_APP_SETTINGS.requirePreApprovedEmails
    ),
    preApprovedEmails,
    totpPolicy,
    defaultCompany: map.get('defaultCompany')?.trim() || DEFAULT_APP_SETTINGS.defaultCompany,
    defaultWebsite: map.get('defaultWebsite')?.trim() || DEFAULT_APP_SETTINGS.defaultWebsite,
    urlShortenerProviderDefault,
    updatedAt: latestUpdatedAt || undefined,
    updatedBy: latestUpdatedBy || undefined,
  };
}

export async function getPublicAppConfig(
  db: SqlDatabase,
  options?: { yourlsConfigured?: boolean }
): Promise<PublicAppConfig> {
  const settings = await getAppSettings(db);
  return {
    portalName: settings.portalName,
    portalSubtitle: settings.portalSubtitle,
    maintenanceNotice: settings.maintenanceNotice,
    allowRegistration: settings.allowRegistration,
    requirePreApprovedEmails: settings.requirePreApprovedEmails,
    totpPolicy: settings.totpPolicy,
    requiredEmailDomain: REQUIRED_EMAIL_DOMAIN,
    defaultCompany: settings.defaultCompany,
    defaultWebsite: settings.defaultWebsite,
    urlShortenerProviderDefault: settings.urlShortenerProviderDefault,
    yourlsConfigured: options?.yourlsConfigured,
  };
}

export async function updateAppSettings(
  db: SqlDatabase,
  actor: AuthUserRecord,
  patch: Partial<AppSettings>,
  meta?: AuditRequestMeta
): Promise<AppSettings> {
  if (!isAdminRole(actor.role)) {
    throw new ForbiddenError('Administrator access is required to update application settings.');
  }

  const current = await getAppSettings(db);
  const next: AppSettings = { ...current };
  const changedKeys: string[] = [];

  if (typeof patch.portalName === 'string') {
    const cleaned = patch.portalName.trim().slice(0, 80);
    if (cleaned.length < 2) {
      throw new ValidationError('Portal name must be at least 2 characters.');
    }
    if (cleaned !== current.portalName) changedKeys.push('portalName');
    next.portalName = cleaned;
  }

  if (typeof patch.portalSubtitle === 'string') {
    const cleaned = patch.portalSubtitle.trim().slice(0, 140);
    if (cleaned !== current.portalSubtitle) changedKeys.push('portalSubtitle');
    next.portalSubtitle = cleaned;
  }

  if (typeof patch.maintenanceNotice === 'string') {
    const cleaned = patch.maintenanceNotice.trim().slice(0, 300);
    if (cleaned !== current.maintenanceNotice) changedKeys.push('maintenanceNotice');
    next.maintenanceNotice = cleaned;
  }

  if (typeof patch.allowRegistration === 'boolean') {
    if (patch.allowRegistration !== current.allowRegistration) {
      changedKeys.push(`allowRegistration=${patch.allowRegistration}`);
    }
    next.allowRegistration = patch.allowRegistration;
  }

  if (typeof patch.enforceMxValidation === 'boolean') {
    if (patch.enforceMxValidation !== current.enforceMxValidation) {
      changedKeys.push(`enforceMxValidation=${patch.enforceMxValidation}`);
    }
    next.enforceMxValidation = patch.enforceMxValidation;
  }

  if (typeof patch.requirePreApprovedEmails === 'boolean') {
    if (patch.requirePreApprovedEmails !== current.requirePreApprovedEmails) {
      changedKeys.push(`requirePreApprovedEmails=${patch.requirePreApprovedEmails}`);
    }
    next.requirePreApprovedEmails = patch.requirePreApprovedEmails;
  }

  if (Array.isArray(patch.preApprovedEmails)) {
    const validList: string[] = [];
    const seen = new Set<string>();
    for (const raw of patch.preApprovedEmails) {
      if (typeof raw !== 'string') continue;
      const trimmed = raw.trim().toLowerCase();
      if (!trimmed) continue;
      const check = validateCorporateEmail(trimmed);
      if (!check.valid) {
        throw new ValidationError(
          `Pre-approved list entry "${trimmed}" is invalid: ${check.reason || 'must be @uratex.com.ph'}`
        );
      }
      if (!seen.has(check.email)) {
        seen.add(check.email);
        validList.push(check.email);
      }
      if (validList.length >= 500) break;
    }
    if (JSON.stringify(validList) !== JSON.stringify(current.preApprovedEmails)) {
      changedKeys.push(`preApprovedEmails(${validList.length})`);
    }
    next.preApprovedEmails = validList;
  }

  if (typeof patch.totpPolicy === 'string') {
    if (!VALID_TOTP_POLICIES.includes(patch.totpPolicy)) {
      throw new ValidationError('Invalid 2FA policy selection.');
    }
    if (patch.totpPolicy !== current.totpPolicy) {
      changedKeys.push(`totpPolicy=${patch.totpPolicy}`);
    }
    next.totpPolicy = patch.totpPolicy;
  }

  if (typeof patch.defaultCompany === 'string') {
    const cleaned = patch.defaultCompany.trim().slice(0, 160);
    if (!cleaned) {
      throw new ValidationError('Default company name cannot be empty.');
    }
    if (cleaned !== current.defaultCompany) changedKeys.push('defaultCompany');
    next.defaultCompany = cleaned;
  }

  if (typeof patch.defaultWebsite === 'string') {
    const safeUrl = validateDestinationUrl(patch.defaultWebsite);
    if (!safeUrl) {
      throw new ValidationError('Default website must be a valid http:// or https:// URL.');
    }
    if (safeUrl !== current.defaultWebsite) changedKeys.push('defaultWebsite');
    next.defaultWebsite = safeUrl;
  }

  if (typeof patch.urlShortenerProviderDefault === 'string') {
    if (
      patch.urlShortenerProviderDefault !== 'yourls' &&
      patch.urlShortenerProviderDefault !== 'portable'
    ) {
      throw new ValidationError('Invalid URL shortener default provider.');
    }
    if (patch.urlShortenerProviderDefault !== current.urlShortenerProviderDefault) {
      changedKeys.push(`urlShortenerProviderDefault=${patch.urlShortenerProviderDefault}`);
    }
    next.urlShortenerProviderDefault = patch.urlShortenerProviderDefault;
  }

  const now = new Date().toISOString();
  const actorLabel = actor.email || actor.username;
  const entries: Array<[string, string]> = [
    ['portalName', next.portalName],
    ['portalSubtitle', next.portalSubtitle],
    ['maintenanceNotice', next.maintenanceNotice],
    ['allowRegistration', String(next.allowRegistration)],
    ['enforceMxValidation', String(next.enforceMxValidation)],
    ['requirePreApprovedEmails', String(next.requirePreApprovedEmails)],
    ['preApprovedEmails', JSON.stringify(next.preApprovedEmails)],
    ['totpPolicy', next.totpPolicy],
    ['defaultCompany', next.defaultCompany],
    ['defaultWebsite', next.defaultWebsite],
    ['urlShortenerProviderDefault', next.urlShortenerProviderDefault],
  ];

  for (const [key, value] of entries) {
    await db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_by, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(key, value, actorLabel, now)
      .run();
  }

  await recordAuditEvent(db, {
    user: actor,
    category: 'admin',
    eventType: 'admin_settings_updated',
    action: 'Updated Admin App Settings',
    detail:
      changedKeys.length > 0
        ? `Updated: ${changedKeys.join(', ')}`
        : 'Saved workspace configuration',
    status: 'success',
    meta,
  });

  return {
    ...next,
    updatedAt: now,
    updatedBy: actorLabel,
  };
}

function toAdminUserSummary(row: Record<string, unknown>): AdminUserSummary {
  const email = String(row.email || '').trim().toLowerCase();
  const role = normalizeRole(row.role, email);
  return {
    uid: String(row.uid),
    username: String(row.username || ''),
    email,
    displayName: String(row.displayName || row.username || ''),
    role,
    totpEnabled: Boolean(Number(row.totpEnabled ?? 0)),
    createdAt: String(row.createdAt || ''),
    lastLoginAt: String(row.lastLoginAt || ''),
    isSuperAdminProtected: email === SUPER_ADMIN_EMAIL,
  };
}

export async function listAdminUsers(
  db: SqlDatabase,
  actor: AuthUserRecord
): Promise<AdminUserSummary[]> {
  if (!isAdminRole(actor.role)) {
    throw new ForbiddenError('Administrator access is required to view workspace users.');
  }

  const res = await db
    .prepare(
      `SELECT id AS uid, username, email, display_name AS displayName, role,
              totp_enabled AS totpEnabled, created_at AS createdAt, last_login_at AS lastLoginAt
       FROM users
       ORDER BY
         CASE role
           WHEN 'super_admin' THEN 1
           WHEN 'admin' THEN 2
           WHEN 'manager' THEN 3
           ELSE 4
         END ASC,
         created_at DESC`
    )
    .all<Record<string, unknown>>();

  return (res.results || []).map(toAdminUserSummary);
}

export async function updateUserRole(
  db: SqlDatabase,
  actor: AuthUserRecord,
  targetUid: string,
  nextRoleRaw: unknown,
  meta?: AuditRequestMeta
): Promise<AdminUserSummary> {
  if (!isAdminRole(actor.role)) {
    throw new ForbiddenError('Administrator access is required to change user roles.');
  }

  if (typeof nextRoleRaw !== 'string' || !VALID_ROLES.includes(nextRoleRaw as UserRole)) {
    throw new ValidationError('Invalid user role selected.');
  }
  const nextRole = nextRoleRaw as UserRole;

  const target = await db
    .prepare(
      `SELECT id AS uid, username, email, display_name AS displayName, role,
              totp_enabled AS totpEnabled, created_at AS createdAt, last_login_at AS lastLoginAt
       FROM users WHERE id = ? LIMIT 1`
    )
    .bind(targetUid)
    .first<Record<string, unknown>>();

  if (!target) {
    throw new ValidationError('Target user account was not found.');
  }

  const targetEmail = String(target.email || '').trim().toLowerCase();
  const currentRole = normalizeRole(target.role, targetEmail);

  if (targetEmail === SUPER_ADMIN_EMAIL && nextRole !== 'super_admin') {
    throw new ForbiddenError(
      `The primary Super Admin account (${SUPER_ADMIN_EMAIL}) cannot be demoted.`
    );
  }

  if (actor.role !== 'super_admin') {
    if (
      nextRole === 'super_admin' ||
      nextRole === 'admin' ||
      currentRole === 'super_admin' ||
      currentRole === 'admin'
    ) {
      throw new ForbiddenError(
        'Only a Super Admin can assign or modify Admin and Super Admin user levels.'
      );
    }
  }

  const now = new Date().toISOString();
  await db
    .prepare(`UPDATE users SET role = ?, updated_at = ? WHERE id = ?`)
    .bind(nextRole, now, targetUid)
    .run();

  await recordAuditEvent(db, {
    user: actor,
    category: 'admin',
    eventType: 'user_role_changed',
    action: `Changed User Level (${targetEmail})`,
    detail: `${currentRole} → ${nextRole}`,
    status: 'warning',
    meta,
  });

  return toAdminUserSummary({ ...target, role: nextRole });
}

export async function adminResetUserTotp(
  db: SqlDatabase,
  actor: AuthUserRecord,
  targetUid: string,
  meta?: AuditRequestMeta
): Promise<AdminUserSummary> {
  if (!isAdminRole(actor.role)) {
    throw new ForbiddenError('Administrator access is required to reset user 2FA.');
  }

  const target = await db
    .prepare(
      `SELECT id AS uid, username, email, display_name AS displayName, role,
              totp_enabled AS totpEnabled, created_at AS createdAt, last_login_at AS lastLoginAt
       FROM users WHERE id = ? LIMIT 1`
    )
    .bind(targetUid)
    .first<Record<string, unknown>>();

  if (!target) {
    throw new ValidationError('Target user account was not found.');
  }

  const targetEmail = String(target.email || '').trim().toLowerCase();
  const targetRole = normalizeRole(target.role, targetEmail);

  if (
    (targetRole === 'super_admin' || targetRole === 'admin') &&
    actor.role !== 'super_admin' &&
    actor.uid !== targetUid
  ) {
    throw new ForbiddenError('Only a Super Admin can reset 2FA for another administrator.');
  }

  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE users
       SET totp_enabled = 0,
           totp_secret = '',
           totp_pending_secret = '',
           totp_last_used_step = -1,
           totp_backup_codes_json = '[]',
           updated_at = ?
       WHERE id = ?`
    )
    .bind(now, targetUid)
    .run();

  await recordAuditEvent(db, {
    user: actor,
    category: 'security',
    eventType: 'admin_reset_totp',
    action: `Reset 2FA for ${targetEmail}`,
    detail: `Google Authenticator reset by ${actor.email}`,
    status: 'warning',
    meta,
  });

  return toAdminUserSummary({ ...target, totpEnabled: 0 });
}

// ============================================================================
// Email Signature Generation Tracking & Analytics
// ============================================================================

export interface RecordSignatureGenerationInput {
  fullName?: unknown;
  jobTitle?: unknown;
  department?: unknown;
  contactNumber?: unknown;
  email?: unknown;
  company?: unknown;
  address?: unknown;
  officeLocation?: unknown;
  branchLabel?: unknown;
  sourceAction?: unknown;
}

function mapSignatureGenerationRow(row: Record<string, unknown>): SignatureGenerationEvent {
  const accountEmail = String(row.accountEmail || '').trim().toLowerCase();
  const officeLocation = String(row.officeLocation || '');
  const branchLabel = deriveBranchLabel(officeLocation, String(row.branchLabel || ''));
  return {
    id: String(row.id),
    userId: String(row.userId),
    accountEmail,
    accountDisplayName: String(row.accountDisplayName || ''),
    userRole: normalizeRole(row.userRole, accountEmail),
    fullName: String(row.fullName || ''),
    jobTitle: String(row.jobTitle || ''),
    department: String(row.department || ''),
    contactNumber: String(row.contactNumber || ''),
    signatureEmail: String(row.signatureEmail || accountEmail),
    company: String(row.company || DEFAULT_COMPANY),
    officeLocation,
    branchLabel,
    geoLocation: String(row.geoLocation || ''),
    sourceAction: String(row.sourceAction || 'copy_signature'),
    generatedAt: String(row.generatedAt || new Date().toISOString()),
  };
}

export async function recordSignatureGeneration(
  db: SqlDatabase,
  user: AuthUserRecord,
  input: RecordSignatureGenerationInput,
  clientContext?: Partial<RequestClientContext>
): Promise<SignatureGenerationEvent> {
  await ensureSchemaUpgraded(db);

  const id = makeId('sig');
  const now = new Date().toISOString();
  const fullName =
    typeof input.fullName === 'string' && input.fullName.trim()
      ? input.fullName.trim().slice(0, 120)
      : (user.displayName || user.username || user.email).slice(0, 120);
  const jobTitle =
    typeof input.jobTitle === 'string' ? input.jobTitle.trim().slice(0, 120) : '';
  const department =
    typeof input.department === 'string' ? input.department.trim().slice(0, 120) : '';
  const contactNumber =
    typeof input.contactNumber === 'string' ? input.contactNumber.trim().slice(0, 64) : '';
  const signatureEmail =
    typeof input.email === 'string' && input.email.trim()
      ? input.email.trim().slice(0, 254)
      : user.email;
  const company =
    typeof input.company === 'string' && input.company.trim()
      ? input.company.trim().slice(0, 160)
      : DEFAULT_COMPANY;
  const rawAddress =
    typeof input.officeLocation === 'string' && input.officeLocation.trim()
      ? input.officeLocation.trim()
      : typeof input.address === 'string' && input.address.trim()
        ? input.address.trim()
        : DEFAULT_ADDRESS;
  const officeLocation = rawAddress.slice(0, 300);
  const explicitBranch = typeof input.branchLabel === 'string' ? input.branchLabel : undefined;
  const branchLabel = deriveBranchLabel(officeLocation, explicitBranch);
  const geoLocation = buildGeoLocationLabel({
    city: clientContext?.city,
    region: clientContext?.region,
    country: clientContext?.country,
  });
  const sourceAction =
    typeof input.sourceAction === 'string' && input.sourceAction.trim()
      ? input.sourceAction.trim().slice(0, 48)
      : 'copy_signature';

  await db
    .prepare(
      `INSERT INTO signature_generations (
         id, user_id, full_name, job_title, department, contact_number, email,
         company, office_location, branch_label, geo_location, source_action, generated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      user.uid,
      fullName,
      jobTitle,
      department,
      contactNumber,
      signatureEmail,
      company,
      officeLocation,
      branchLabel,
      geoLocation,
      sourceAction,
      now
    )
    .run();

  return {
    id,
    userId: user.uid,
    accountEmail: user.email,
    accountDisplayName: user.displayName,
    userRole: user.role,
    fullName,
    jobTitle,
    department,
    contactNumber,
    signatureEmail,
    company,
    officeLocation,
    branchLabel,
    geoLocation,
    sourceAction,
    generatedAt: now,
  };
}

export async function getSignatureAnalyticsReport(
  db: SqlDatabase,
  actor: AuthUserRecord
): Promise<SignatureAnalyticsReport> {
  if (!canViewSignatureAnalytics(actor.role)) {
    throw new ForbiddenError(
      'Email signature analytics is restricted to Super Admin, Admin, and Manager accounts.'
    );
  }

  await ensureSchemaUpgraded(db);

  const allRes = await db
    .prepare(
      `SELECT sg.id, sg.user_id AS userId, u.email AS accountEmail, u.display_name AS accountDisplayName,
              u.role AS userRole, sg.full_name AS fullName, sg.job_title AS jobTitle,
              sg.department, sg.contact_number AS contactNumber, sg.email AS signatureEmail,
              sg.company, sg.office_location AS officeLocation, sg.branch_label AS branchLabel,
              sg.geo_location AS geoLocation, sg.source_action AS sourceAction, sg.generated_at AS generatedAt
       FROM signature_generations sg
       INNER JOIN users u ON u.id = sg.user_id
       ORDER BY sg.generated_at DESC
       LIMIT 1000`
    )
    .all<Record<string, unknown>>();

  const allEvents = (allRes.results || []).map(mapSignatureGenerationRow);
  return aggregateSignatureAnalytics(allEvents, { scope: 'organization' });
}

// ============================================================================
// Organization-Wide Activity & Event Audit Logs (Admin Settings)
// ============================================================================

export interface RecordAuditEventInput {
  user?: AuthUserRecord | null;
  userId?: string;
  actorEmail?: string;
  actorUsername?: string;
  actorDisplayName?: string;
  actorRole?: UserRole | '';
  category: AuditLogCategory;
  eventType: string;
  action: string;
  detail?: string;
  status?: AuditLogStatus;
  meta?: AuditRequestMeta;
  createdAt?: string;
}

export async function recordAuditEvent(
  db: SqlDatabase,
  input: RecordAuditEventInput
): Promise<AuditLogEntry> {
  await ensureSchemaUpgraded(db);

  const id = makeId('log');
  const createdAt = input.createdAt || new Date().toISOString();
  const userId = (input.user?.uid ?? input.userId ?? '').slice(0, 128);
  const actorEmail = (input.user?.email ?? input.actorEmail ?? '').trim().toLowerCase().slice(0, 254);
  const actorUsername = (input.user?.username ?? input.actorUsername ?? '').trim().slice(0, 64);
  const actorDisplayName = (input.user?.displayName ?? input.actorDisplayName ?? actorUsername ?? actorEmail).trim().slice(0, 120);
  const actorRole: UserRole | '' = input.user?.role
    ? input.user.role
    : input.actorRole
    ? normalizeRole(input.actorRole, actorEmail)
    : '';
  const category = normalizeAuditCategory(input.category);
  const eventType = (input.eventType.trim() || 'workspace_event').slice(0, 80);
  const action = (input.action.trim() || 'Workspace Activity').slice(0, 160);
  const detail = (input.detail?.trim() || '').slice(0, 300);
  const status = normalizeAuditStatus(input.status);
  const ipOrGeo = (input.meta?.ipOrGeo?.trim() || '').slice(0, 140);
  const userAgent = (input.meta?.userAgent?.trim() || '').slice(0, 160);

  await db
    .prepare(
      `INSERT INTO system_event_logs (
         id, user_id, actor_email, actor_username, actor_display_name, actor_role,
         category, event_type, action, detail, status, ip_or_geo, user_agent, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      userId,
      actorEmail,
      actorUsername,
      actorDisplayName,
      actorRole,
      category,
      eventType,
      action,
      detail,
      status,
      ipOrGeo,
      userAgent,
      createdAt
    )
    .run();

  return {
    id,
    userId,
    actorEmail,
    actorUsername,
    actorDisplayName,
    actorRole,
    category,
    eventType,
    action,
    detail,
    status,
    ipOrGeo,
    userAgent,
    createdAt,
  };
}

async function recordAuditEventForUserId(
  db: SqlDatabase,
  userId: string,
  input: Omit<RecordAuditEventInput, 'user' | 'userId' | 'actorEmail' | 'actorUsername' | 'actorDisplayName' | 'actorRole'>
): Promise<void> {
  try {
    const row = await db
      .prepare(
        `SELECT email, username, display_name AS displayName, role FROM users WHERE id = ? LIMIT 1`
      )
      .bind(userId)
      .first<{ email: string; username: string; displayName: string; role: string }>();

    const email = row ? String(row.email || '').trim().toLowerCase() : '';
    await recordAuditEvent(db, {
      ...input,
      userId,
      actorEmail: email,
      actorUsername: row ? String(row.username || '') : '',
      actorDisplayName: row ? String(row.displayName || row.username || '') : '',
      actorRole: row ? normalizeRole(row.role, email) : '',
    });
  } catch {
    // Non-blocking audit logging for background event helpers
  }
}

function mapAuditLogRow(row: Record<string, unknown>): AuditLogEntry {
  const actorEmail = String(row.actorEmail || '').trim().toLowerCase();
  const rawRole = String(row.actorRole || '').trim();
  const actorRole: UserRole | '' = rawRole ? normalizeRole(rawRole, actorEmail) : '';
  return {
    id: String(row.id),
    userId: String(row.userId || ''),
    actorEmail,
    actorUsername: String(row.actorUsername || ''),
    actorDisplayName: String(row.actorDisplayName || ''),
    actorRole,
    category: normalizeAuditCategory(row.category),
    eventType: String(row.eventType || 'workspace_event'),
    action: String(row.action || ''),
    detail: String(row.detail || ''),
    status: normalizeAuditStatus(row.status),
    ipOrGeo: String(row.ipOrGeo || ''),
    userAgent: String(row.userAgent || ''),
    createdAt: String(row.createdAt || new Date().toISOString()),
  };
}

export async function listAdminAuditLogs(
  db: SqlDatabase,
  actor: AuthUserRecord,
  options: AuditLogFilterOptions & { limit?: number } = {}
): Promise<AdminAuditLogsResponse> {
  if (!isAdminRole(actor.role)) {
    throw new ForbiddenError('Administrator access is required to view activity and event logs.');
  }

  await ensureSchemaUpgraded(db);

  const safeLimit = Math.min(1000, Math.max(10, Math.floor(options.limit || 500)));

  const [countRes, rowsRes] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS total FROM system_event_logs`).first<{ total: number }>(),
    db
      .prepare(
        `SELECT l.id,
                l.user_id AS userId,
                COALESCE(NULLIF(l.actor_email, ''), u.email, '') AS actorEmail,
                COALESCE(NULLIF(l.actor_username, ''), u.username, '') AS actorUsername,
                COALESCE(NULLIF(l.actor_display_name, ''), u.display_name, u.username, '') AS actorDisplayName,
                COALESCE(NULLIF(l.actor_role, ''), u.role, '') AS actorRole,
                l.category,
                l.event_type AS eventType,
                l.action,
                l.detail,
                l.status,
                l.ip_or_geo AS ipOrGeo,
                l.user_agent AS userAgent,
                l.created_at AS createdAt
         FROM system_event_logs l
         LEFT JOIN users u ON u.id = l.user_id
         ORDER BY l.created_at DESC
         LIMIT ?`
      )
      .bind(safeLimit)
      .all<Record<string, unknown>>(),
  ]);

  const entries = (rowsRes.results || []).map(mapAuditLogRow);
  const totalStored = Number(countRes?.total ?? entries.length);

  return buildAdminAuditLogsResponse(entries, options, totalStored);
}
