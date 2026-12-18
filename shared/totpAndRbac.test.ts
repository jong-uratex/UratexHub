import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256Hex } from './crypto';
import { validateCorporateEmail, verifyEmailDomainMx } from './emailValidation';
import { NodeSqliteD1Adapter } from './nodeSqliteAdapter';
import {
  AccountConflictError,
  adminResetUserTotp,
  authenticateWithPassword,
  beginTotpEnrollment,
  confirmTotpEnrollment,
  createTotpChallenge,
  disableTotpEnrollment,
  ensureSchemaUpgraded,
  ForbiddenError,
  getPublicAppConfig,
  listAdminUsers,
  registerUserWithPassword,
  SUPER_ADMIN_EMAIL,
  updateAppSettings,
  updateUserRole,
  validateRegistrationEmail,
  ValidationError,
  verifyTotpChallengeAndLogin,
} from './suiteRepository';
import {
  base32Encode,
  buildOtpAuthUri,
  computeTotpForStep,
  generateBackupCodes,
  generateTotpCode,
  matchAndConsumeBackupCode,
  verifyTotpCode,
} from './totp';

const SCHEMA_SQL = fs.readFileSync(path.resolve(process.cwd(), 'schema.sql'), 'utf8');

const MOCK_MX_OK: typeof fetch = async () =>
  new Response(
    JSON.stringify({
      Status: 0,
      Answer: [{ type: 15, data: '1 aspmx.l.google.com.' }],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );

const MOCK_MX_NXDOMAIN: typeof fetch = async () =>
  new Response(JSON.stringify({ Status: 3 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

test('RFC 6238 TOTP SHA-1 test vector & replay protection', async () => {
  // ASCII "12345678901234567890" -> Base32 "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
  const secret = base32Encode(new TextEncoder().encode('12345678901234567890'));
  assert.equal(secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');

  // At t=59s (step 1), 8-digit vector is 94287082 -> 6-digit is 287082
  const codeAt59s = await computeTotpForStep(secret, 1);
  assert.equal(codeAt59s, '287082');

  const uri = buildOtpAuthUri({
    secret,
    accountName: SUPER_ADMIN_EMAIL,
    issuer: 'UratexHub',
  });
  assert.ok(uri.startsWith('otpauth://totp/UratexHub:'));
  assert.ok(uri.includes(`secret=${secret}`));
  assert.ok(uri.includes('digits=6'));

  const nowMs = 1_700_000_000_000;
  const currentStep = Math.floor(nowMs / 1000 / 30);
  const generated = await generateTotpCode(secret, nowMs);
  assert.ok(generated && /^\d{6}$/.test(generated));

  const firstVerify = await verifyTotpCode(secret, generated, { nowMs, lastUsedStep: -1 });
  assert.equal(firstVerify.valid, true);
  assert.equal(firstVerify.matchedStep, currentStep);

  // Replay protection blocks reusing the same step
  const replayVerify = await verifyTotpCode(secret, generated, {
    nowMs,
    lastUsedStep: currentStep,
  });
  assert.equal(replayVerify.valid, false);
});

test('Backup recovery codes are single-use', async () => {
  const { plainCodes, hashedCodes } = await generateBackupCodes(4);
  assert.equal(plainCodes.length, 4);
  assert.equal(hashedCodes.length, 4);

  const firstConsume = await matchAndConsumeBackupCode(plainCodes[1], hashedCodes);
  assert.equal(firstConsume.matched, true);
  assert.equal(firstConsume.remainingHashes.length, 3);

  // Cannot reuse consumed code
  const secondConsume = await matchAndConsumeBackupCode(
    plainCodes[1],
    firstConsume.remainingHashes
  );
  assert.equal(secondConsume.matched, false);
});

test('Corporate email validation strictly enforces @uratex.com.ph & MX checks', async () => {
  assert.equal(validateCorporateEmail('jenor.ricafort@uratex.com.ph').valid, true);
  assert.equal(validateCorporateEmail('employee@gmail.com').valid, false);
  assert.equal(validateCorporateEmail('employee@uratex.com').valid, false);
  assert.equal(validateCorporateEmail('employee@evil-uratex.com.ph').valid, false);
  assert.equal(validateCorporateEmail('bad..dots@uratex.com.ph').valid, false);

  const mxGood = await verifyEmailDomainMx('uratex.com.ph', MOCK_MX_OK);
  assert.equal(mxGood.checked, true);
  assert.equal(mxGood.valid, true);
  assert.deepEqual(mxGood.mxHosts, ['aspmx.l.google.com']);

  const mxBad = await verifyEmailDomainMx('nonexistent.invalid', MOCK_MX_NXDOMAIN);
  assert.equal(mxBad.checked, true);
  assert.equal(mxBad.valid, false);
});

test('Super Admin enforcement, RBAC guards, App Settings, and 2FA lifecycle', async () => {
  const db = new NodeSqliteD1Adapter(':memory:', SCHEMA_SQL);
  await ensureSchemaUpgraded(db);

  // Non-@uratex.com.ph email is blocked
  await assert.rejects(
    () =>
      registerUserWithPassword(
        db,
        {
          username: 'outsider',
          email: 'outsider@gmail.com',
          password: 'Password123!',
        },
        MOCK_MX_OK
      ),
    ValidationError
  );

  // Failed MX check blocks registration
  await assert.rejects(
    () =>
      registerUserWithPassword(
        db,
        {
          username: 'no_mx',
          email: 'user@uratex.com.ph',
          password: 'Password123!',
        },
        MOCK_MX_NXDOMAIN
      ),
    ValidationError
  );

  // Register Super Admin
  const superAdmin = await registerUserWithPassword(
    db,
    {
      username: 'jenor.ricafort',
      email: SUPER_ADMIN_EMAIL,
      displayName: 'Jenor Ricafort',
      password: 'SuperPassword123!',
    },
    MOCK_MX_OK
  );
  assert.equal(superAdmin.role, 'super_admin');
  assert.equal(superAdmin.totpEnabled, false);

  // Duplicate email validation detects existing account
  const dupCheck = await validateRegistrationEmail(db, SUPER_ADMIN_EMAIL, MOCK_MX_OK);
  assert.equal(dupCheck.ok, false);
  assert.equal(dupCheck.alreadyRegistered, true);

  await assert.rejects(
    () =>
      registerUserWithPassword(
        db,
        {
          username: 'jenor2',
          email: SUPER_ADMIN_EMAIL,
          password: 'Password123!',
        },
        MOCK_MX_OK
      ),
    AccountConflictError
  );

  // Register standard employee
  const employee = await registerUserWithPassword(
    db,
    {
      username: 'maria.santos',
      email: 'maria.santos@uratex.com.ph',
      displayName: 'Maria Santos',
      password: 'EmployeePassword123!',
    },
    MOCK_MX_OK
  );
  assert.equal(employee.role, 'employee');

  // Employee cannot access admin functions
  await assert.rejects(() => listAdminUsers(db, employee), ForbiddenError);
  await assert.rejects(
    () => updateAppSettings(db, employee, { portalName: 'HackedHub' }),
    ForbiddenError
  );

  // Super Admin enrolls Google Authenticator
  const enroll = await beginTotpEnrollment(db, superAdmin.uid);
  const validCode = await generateTotpCode(enroll.secret);
  assert.ok(validCode);

  const confirm = await confirmTotpEnrollment(db, superAdmin.uid, validCode);
  assert.equal(confirm.user.totpEnabled, true);
  assert.equal(confirm.backupCodes.length, 8);

  // Logging in now requires 2FA challenge
  const loginRes = await authenticateWithPassword(db, {
    identifier: SUPER_ADMIN_EMAIL,
    password: 'SuperPassword123!',
  });
  assert.equal(loginRes.requiresTwoFactor, true);

  const challengeHash = await sha256Hex('test-challenge-token');
  await createTotpChallenge(db, superAdmin.uid, challengeHash, 5);

  // Using backup code consumes it and completes login
  const verifiedUser = await verifyTotpChallengeAndLogin(
    db,
    challengeHash,
    confirm.backupCodes[0]
  );
  assert.equal(verifiedUser.uid, superAdmin.uid);
  assert.equal(verifiedUser.role, 'super_admin');

  // Super Admin promotes employee -> admin, configures App Settings & 2FA policy
  const promotedAdmin = await updateUserRole(db, superAdmin, employee.uid, 'admin');
  assert.equal(promotedAdmin.role, 'admin');

  // Admin cannot demote Super Admin jenor.ricafort@uratex.com.ph
  const promotedAuth = { ...employee, role: 'admin' as const };
  await assert.rejects(
    () => updateUserRole(db, promotedAuth, superAdmin.uid, 'employee'),
    ForbiddenError
  );

  // Super Admin updates App Settings with pre-approved list + mandatory admin 2FA
  const savedSettings = await updateAppSettings(db, superAdmin, {
    portalName: 'UratexHub Enterprise',
    maintenanceNotice: 'System test banner',
    requirePreApprovedEmails: true,
    preApprovedEmails: ['approved.staff@uratex.com.ph'],
    totpPolicy: 'admins_required',
    urlShortenerProviderDefault: 'portable',
  });
  assert.equal(savedSettings.portalName, 'UratexHub Enterprise');
  assert.equal(savedSettings.requirePreApprovedEmails, true);

  const publicCfg = await getPublicAppConfig(db);
  assert.equal(publicCfg.portalName, 'UratexHub Enterprise');
  assert.equal(publicCfg.totpPolicy, 'admins_required');

  // Disabling TOTP is blocked when admins_required policy applies
  await assert.rejects(
    () => disableTotpEnrollment(db, superAdmin.uid, 'SuperPassword123!', confirm.backupCodes[1]),
    ForbiddenError
  );

  // Unlisted employee email rejected while pre-approved roster is active
  await assert.rejects(
    () =>
      registerUserWithPassword(
        db,
        {
          username: 'unlisted.user',
          email: 'unlisted.user@uratex.com.ph',
          password: 'Password123!',
        },
        MOCK_MX_OK
      ),
    ValidationError
  );

  // Listed pre-approved employee succeeds
  const approvedUser = await registerUserWithPassword(
    db,
    {
      username: 'approved.staff',
      email: 'approved.staff@uratex.com.ph',
      password: 'Password123!',
    },
    MOCK_MX_OK
  );
  assert.equal(approvedUser.role, 'employee');

  // Super Admin can reset another admin's 2FA if needed
  const resetResult = await adminResetUserTotp(db, superAdmin, superAdmin.uid);
  assert.equal(resetResult.totpEnabled, false);

  db.close();
});

test('ensureSchemaUpgraded migrates legacy pre-RBAC users table safely', async () => {
  const legacyDb = new NodeSqliteD1Adapter(':memory:');
  legacyDb.rawDb.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT '',
      last_login_at TEXT NOT NULL DEFAULT ''
    );
    INSERT INTO users (id, username, email, password_hash, display_name)
    VALUES ('usr-legacy', 'jenor', '${SUPER_ADMIN_EMAIL}', 'pbkdf2_sha256$100000$aa$bb', 'Jenor');
  `);

  await ensureSchemaUpgraded(legacyDb);

  const row = await legacyDb
    .prepare(`SELECT role, totp_enabled FROM users WHERE id = 'usr-legacy'`)
    .first<{ role: string; totp_enabled: number }>();

  assert.equal(row?.role, 'super_admin');
  assert.equal(row?.totp_enabled, 0);

  const tables = await legacyDb
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('totp_challenges', 'app_settings')`)
    .all<{ name: string }>();
  assert.equal(tables.results.length, 2);

  legacyDb.close();
});
