import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  extractAuditRequestMeta,
  filterAuditLogs,
  formatAuditLogsCsv,
  summarizeAuditLogs,
} from './auditLogs';
import { NodeSqliteD1Adapter } from './nodeSqliteAdapter';
import {
  addActivity,
  adminResetUserTotp,
  authenticateWithPassword,
  beginTotpEnrollment,
  confirmTotpEnrollment,
  ensureSchemaUpgraded,
  ForbiddenError,
  InvalidCredentialsError,
  listAdminAuditLogs,
  recordAuditEvent,
  registerUserWithPassword,
  SUPER_ADMIN_EMAIL,
  updateAppSettings,
  updateUserRole,
} from './suiteRepository';
import { generateTotpCode } from './totp';
import type { AuditLogEntry } from '../src/types/suite';

const SAMPLE_LOGS: AuditLogEntry[] = [
  {
    id: 'log-1',
    userId: 'usr-admin',
    actorEmail: SUPER_ADMIN_EMAIL,
    actorUsername: 'jenor',
    actorDisplayName: 'Jenor Ricafort',
    actorRole: 'super_admin',
    category: 'admin',
    eventType: 'admin_settings_updated',
    action: 'Updated Admin App Settings',
    detail: 'Updated: enforceMxValidation=false',
    status: 'success',
    ipOrGeo: 'Manila, NCR, PH (203.177.12.1)',
    userAgent: 'Chrome · Windows · Desktop',
    createdAt: '2026-12-17T10:05:00.000Z',
  },
  {
    id: 'log-2',
    userId: '',
    actorEmail: 'maria.cruz@uratex.com.ph',
    actorUsername: '',
    actorDisplayName: 'maria.cruz@uratex.com.ph',
    actorRole: '',
    category: 'security',
    eventType: 'login_failed',
    action: 'Failed Sign-In Attempt',
    detail: 'Invalid password submitted for maria.cruz@uratex.com.ph',
    status: 'failure',
    ipOrGeo: 'Localhost (127.0.0.1)',
    userAgent: 'Chrome · macOS · Desktop',
    createdAt: '2026-12-17T10:04:00.000Z',
  },
  {
    id: 'log-3',
    userId: 'usr-emp',
    actorEmail: 'maria.cruz@uratex.com.ph',
    actorUsername: 'maria.cruz',
    actorDisplayName: 'Maria Cruz',
    actorRole: 'employee',
    category: 'signature',
    eventType: 'tool_activity',
    action: 'Copied Email Signature (Maria Cruz)',
    detail: 'MULTIFLEX RNC PHILS., INC. · Head Office (Muntinlupa)',
    status: 'success',
    ipOrGeo: 'Localhost (127.0.0.1)',
    userAgent: 'Chrome · macOS · Desktop',
    createdAt: '2026-12-17T10:03:00.000Z',
  },
];

test('extractAuditRequestMeta summarizes geo/IP and client headers cleanly', () => {
  const headers: Record<string, string> = {
    'cf-ipcity': 'Muntinlupa',
    'cf-region': 'Metro Manila',
    'cf-ipcountry': 'PH',
    'cf-connecting-ip': '203.177.12.44',
    'user-agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
  };

  const meta = extractAuditRequestMeta((name) => headers[name.toLowerCase()]);
  assert.equal(meta.ipOrGeo, 'Muntinlupa, Metro Manila, PH (203.177.12.44)');
  assert.equal(meta.userAgent, 'Chrome · Windows · Desktop');
});

test('filterAuditLogs and summarizeAuditLogs filter by category, status, user, and search query', () => {
  const securityOnly = filterAuditLogs(SAMPLE_LOGS, { category: 'security', status: 'failure' });
  assert.equal(securityOnly.length, 1);
  assert.equal(securityOnly[0].id, 'log-2');

  const mariaOnly = filterAuditLogs(SAMPLE_LOGS, { userId: 'usr-emp' });
  assert.equal(mariaOnly.length, 1);
  assert.equal(mariaOnly[0].action, 'Copied Email Signature (Maria Cruz)');

  const searched = filterAuditLogs(SAMPLE_LOGS, { search: 'enforceMxValidation' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, 'log-1');

  const summary = summarizeAuditLogs(SAMPLE_LOGS);
  assert.equal(summary.totalEvents, 3);
  assert.equal(summary.uniqueUsers, 3);
  assert.equal(summary.authSecurityEvents, 1);
  assert.equal(summary.adminEvents, 1);
  assert.equal(summary.toolEvents, 1);
  assert.equal(summary.alertOrFailureEvents, 1);
});

test('formatAuditLogsCsv neutralizes formula cells and escapes quotes', () => {
  const csv = formatAuditLogsCsv([
    {
      ...SAMPLE_LOGS[0],
      action: '=HYPERLINK("https://evil.example","Click")',
      detail: 'Quoted "text" here',
    },
  ]);
  assert.match(csv, /^Timestamp,User Name,Email,/);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /"Quoted ""text"" here"/);
});

test('repository logs auth, failed logins, 2FA, admin edits, and tool actions end-to-end and restricts access to admins', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uratexhub-audit-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'schema.sql'), 'utf8');
  const db = new NodeSqliteD1Adapter(dbPath, schemaSql);

  try {
    await ensureSchemaUpgraded(db);

    const mockMxFetch = async () =>
      new Response(
        JSON.stringify({ Status: 0, Answer: [{ type: 15, data: '10 mx.uratex.com.ph.' }] }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );

    const meta = { ipOrGeo: 'Muntinlupa, PH (10.0.0.5)', userAgent: 'Chrome · Windows · Desktop' };

    const admin = await registerUserWithPassword(
      db,
      {
        username: 'jenor',
        email: SUPER_ADMIN_EMAIL,
        password: 'Password123!',
        displayName: 'Jenor Ricafort',
      },
      mockMxFetch,
      meta
    );

    const employee = await registerUserWithPassword(
      db,
      {
        username: 'maria.cruz',
        email: 'maria.cruz@uratex.com.ph',
        password: 'Password123!',
        displayName: 'Maria Cruz',
      },
      mockMxFetch,
      meta
    );

    // Trigger failed login attempt
    await assert.rejects(
      () =>
        authenticateWithPassword(
          db,
          { identifier: employee.email, password: 'WrongPassword!' },
          meta
        ),
      InvalidCredentialsError
    );

    // Employee TOTP enrollment + verification
    const setup = await beginTotpEnrollment(db, employee.uid, meta);
    const code = await generateTotpCode(setup.secret);
    await confirmTotpEnrollment(db, employee.uid, code, meta);

    // Admin updates settings, role, and resets employee TOTP
    await updateAppSettings(db, admin, { portalSubtitle: 'Corporate Workspace' }, meta);
    await updateUserRole(db, admin, employee.uid, 'manager', meta);
    await adminResetUserTotp(db, admin, employee.uid, meta);

    // Employee tool activity + explicit logout log
    await addActivity(
      db,
      employee.uid,
      {
        tool: 'signature',
        action: 'Copied Email Signature (Maria Cruz)',
        detail: 'MULTIFLEX RNC PHILS., INC. · Head Office (Muntinlupa)',
      },
      meta
    );
    await recordAuditEvent(db, {
      user: employee,
      category: 'auth',
      eventType: 'logout',
      action: 'Signed Out of Workspace',
      detail: employee.email,
      status: 'success',
      meta,
    });

    // Non-admin (promoted to manager) must still be forbidden from reading admin logs
    await assert.rejects(
      () => listAdminAuditLogs(db, { ...employee, role: 'manager' }),
      ForbiddenError
    );

    const allLogs = await listAdminAuditLogs(db, admin);
    const eventTypes = new Set(allLogs.logs.map((entry) => entry.eventType));

    for (const expected of [
      'user_registered',
      'login_failed',
      'totp_setup_started',
      'totp_enabled',
      'admin_settings_updated',
      'user_role_changed',
      'admin_reset_totp',
      'tool_activity',
      'logout',
    ]) {
      assert.ok(eventTypes.has(expected), `Expected eventType "${expected}" to be logged`);
    }

    const failures = await listAdminAuditLogs(db, admin, { status: 'failure' });
    assert.equal(failures.logs.length, 1);
    assert.equal(failures.logs[0].eventType, 'login_failed');
    assert.equal(failures.logs[0].ipOrGeo, 'Muntinlupa, PH (10.0.0.5)');
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
