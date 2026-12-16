import type {
  ActivityEntry,
  BannerAnimationId,
  CardThemeId,
  ClickDeviceType,
  EmployeeProfile,
  PublicBusinessCard,
  QrOsType,
  QrPayloadType,
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
  SignatureProfile,
  SuiteMetrics,
} from '../src/types/suite';
import {
  hashPassword,
  verifyDummyPassword,
  verifyPasswordHash,
} from './crypto';
import type { SqlDatabase } from './sqlTypes';
import {
  buildShortUrl,
  deriveLinkTitle,
  generateShortSlug,
  RequestClientContext,
  sanitizeShortSlug,
  validateDestinationUrl,
} from './shortenerLogic';
import { isYourlsUrl } from './yourlsClient';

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

export interface AuthUserRecord {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  photoURL: string;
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
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export async function registerUserWithPassword(
  db: SqlDatabase,
  input: RegisterUserInput
): Promise<AuthUserRecord> {
  const usernameRaw = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
  if (!USERNAME_REGEX.test(usernameRaw)) {
    throw new ValidationError(
      'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.'
    );
  }

  const emailRaw = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!emailRaw || emailRaw.length > 254 || !EMAIL_REGEX.test(emailRaw)) {
    throw new ValidationError('Enter a valid email address.');
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 8 || password.length > 128) {
    throw new ValidationError('Password must be between 8 and 128 characters.');
  }

  const displayNameRaw = typeof input.displayName === 'string' ? input.displayName.trim() : '';
  const displayName = (displayNameRaw || usernameRaw).slice(0, 120);

  const existingUsername = await db
    .prepare(`SELECT id FROM users WHERE username = ? COLLATE NOCASE LIMIT 1`)
    .bind(usernameRaw)
    .first<{ id: string }>();
  if (existingUsername) {
    throw new AccountConflictError('username', 'That username is already taken.');
  }

  const existingEmail = await db
    .prepare(`SELECT id FROM users WHERE email = ? COLLATE NOCASE LIMIT 1`)
    .bind(emailRaw)
    .first<{ id: string }>();
  if (existingEmail) {
    throw new AccountConflictError('email', 'An account with this email address already exists.');
  }

  const uid = makeId('usr');
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO users (id, username, email, password_hash, display_name, photo_url, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, '', ?, ?, ?)`
    )
    .bind(uid, usernameRaw, emailRaw, passwordHash, displayName, now, now, now)
    .run();

  return {
    uid,
    username: usernameRaw,
    email: emailRaw,
    displayName,
    photoURL: '',
  };
}

export async function authenticateWithPassword(
  db: SqlDatabase,
  input: LoginUserInput
): Promise<AuthUserRecord> {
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

  const row = await db
    .prepare(
      `SELECT id AS uid, username, email, password_hash AS passwordHash,
              display_name AS displayName, photo_url AS photoURL
       FROM users
       WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE
       LIMIT 1`
    )
    .bind(identifier, identifier)
    .first<{
      uid: string;
      username: string;
      email: string;
      passwordHash: string;
      displayName: string;
      photoURL: string;
    }>();

  if (!row || !row.passwordHash) {
    await verifyDummyPassword(password);
    throw new InvalidCredentialsError();
  }

  const valid = await verifyPasswordHash(password, String(row.passwordHash));
  if (!valid) {
    throw new InvalidCredentialsError();
  }

  const now = new Date().toISOString();
  await db
    .prepare(`UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?`)
    .bind(now, now, row.uid)
    .run();

  return {
    uid: String(row.uid),
    username: String(row.username),
    email: String(row.email),
    displayName: String(row.displayName || row.username || ''),
    photoURL: String(row.photoURL || ''),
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
  const row = await db
    .prepare(
      `SELECT u.id AS uid, u.username AS username, u.email AS email,
              u.display_name AS displayName, u.photo_url AS photoURL
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`
    )
    .bind(tokenHash, now)
    .first<{
      uid: string;
      username: string;
      email: string;
      displayName: string;
      photoURL: string;
    }>();

  if (!row) return null;
  return {
    uid: String(row.uid),
    username: String(row.username || ''),
    email: String(row.email),
    displayName: String(row.displayName || ''),
    photoURL: String(row.photoURL || ''),
  };
}

export async function deleteSession(db: SqlDatabase, tokenHash: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
}

export async function loadWorkspace(
  db: SqlDatabase,
  user: AuthUserRecord
): Promise<LoadedWorkspaceData> {
  const uid = user.uid;

  const [metricsRow, profileRow, signatureRow, linksRes, qrRes, activityRes] = await Promise.all([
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
        company: String(profileRow.company || DEFAULT_COMPANY),
        officeLocation: String(profileRow.office_location || DEFAULT_ADDRESS),
        email: String(profileRow.email ?? ''),
        mobilePhone: String(profileRow.mobile_phone ?? ''),
        workPhone: String(profileRow.work_phone ?? ''),
        website: String(profileRow.website || 'https://www.uratex.com.ph'),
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
        company: DEFAULT_COMPANY,
        officeLocation: DEFAULT_ADDRESS,
        email: user.email.slice(0, 254),
        mobilePhone: '',
        workPhone: '',
        website: 'https://www.uratex.com.ph',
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
        company: String(signatureRow.company || DEFAULT_COMPANY),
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
  linkId: string
): Promise<void> {
  const safeId = sanitizeId(linkId, 'lnk');
  await db
    .prepare(`DELETE FROM short_link_clicks WHERE link_id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();
  await db
    .prepare(`DELETE FROM short_links WHERE id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();
}

export async function resolveAndTrackShortSlug(
  db: SqlDatabase,
  rawSlug: string,
  ctx: RequestClientContext
): Promise<{ destinationUrl: string; linkId: string } | null> {
  const cleanSlug = rawSlug.trim();
  if (!cleanSlug || cleanSlug.length > 64) return null;

  const row = await db
    .prepare(`SELECT id, user_id, original_url FROM short_links WHERE slug = ? LIMIT 1`)
    .bind(cleanSlug)
    .first<{ id: string; user_id: string; original_url: string }>();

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
  shortLinkId?: string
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
}

export async function deleteQrPreset(
  db: SqlDatabase,
  userId: string,
  presetId: string
): Promise<void> {
  const safeId = sanitizeId(presetId, 'qr');
  await db
    .prepare(`DELETE FROM qr_scan_events WHERE preset_id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();
  await db
    .prepare(`DELETE FROM qr_presets WHERE id = ? AND user_id = ?`)
    .bind(safeId, userId)
    .run();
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
  }
): Promise<QrScanEvent | null> {
  const safePresetId = sanitizeId(presetId, 'qr');
  const owned = await db
    .prepare(`SELECT id FROM qr_presets WHERE id = ? AND user_id = ? LIMIT 1`)
    .bind(safePresetId, userId)
    .first<{ id: string }>();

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
  entry: Omit<ActivityEntry, 'id' | 'timestamp'>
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

  return {
    id,
    tool,
    action,
    detail,
    timestamp: now,
  };
}
