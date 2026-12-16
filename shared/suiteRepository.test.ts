import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { generateOpaqueToken, sha256Hex } from './crypto.ts';
import { NodeSqliteD1Adapter } from './nodeSqliteAdapter.ts';
import { classifyRequestContext } from './shortenerLogic.ts';
import {
  addActivity,
  createSession,
  createShortLink,
  deleteQrPreset,
  deleteSession,
  deleteShortLink,
  getPublicCardBySlug,
  getSessionUser,
  incrementMetric,
  linkQrPresetShortUrl,
  listQrScans,
  listShortLinkClicks,
  loadWorkspace,
  recordQrScan,
  resolveAndTrackShortSlug,
  saveEmployeeProfile,
  saveQrPreset,
  saveSignatureProfile,
  SlugConflictError,
  upsertUser,
  ValidationError,
} from './suiteRepository.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const schemaSql = fs.readFileSync(path.resolve(__dirname, '../schema.sql'), 'utf8');

function createTestDb(): NodeSqliteD1Adapter {
  return new NodeSqliteD1Adapter(':memory:', schemaSql);
}

test('auth sessions, workspace bootstrap, profiles, and public business card lookup', async () => {
  const db = createTestDb();
  try {
    const userA = await upsertUser(db, {
      uid: 'google-1001',
      email: 'maria.santos@uratex.com.ph',
      displayName: 'Maria Santos',
      photoURL: 'https://example.com/maria.jpg',
    });

    const token = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(token);
    await createSession(db, userA.uid, tokenHash, 7);

    const resolvedUser = await getSessionUser(db, tokenHash);
    assert.deepEqual(resolvedUser, userA);

    const workspace = await loadWorkspace(db, userA);
    assert.equal(workspace.metrics.qrGenerated, 0);
    assert.equal(workspace.employeeProfile.email, 'maria.santos@uratex.com.ph');
    assert.equal(workspace.shortLinks.length, 0);

    const savedProfile = await saveEmployeeProfile(db, userA.uid, {
      ...workspace.employeeProfile,
      fullName: 'Maria Santos',
      jobTitle: 'Brand Specialist',
      cardSlug: 'maria-santos',
      cardPublished: true,
    });
    assert.equal(savedProfile.cardSlug, 'maria-santos');

    const publicCard = await getPublicCardBySlug(db, 'maria-santos');
    assert.ok(publicCard);
    assert.equal(publicCard.fullName, 'Maria Santos');
    assert.equal(publicCard.jobTitle, 'Brand Specialist');

    // Second user cannot claim the same card slug
    const userB = await upsertUser(db, {
      uid: 'google-1002',
      email: 'juan.reyes@uratex.com.ph',
      displayName: 'Juan Reyes',
      photoURL: '',
    });
    await assert.rejects(
      () =>
        saveEmployeeProfile(db, userB.uid, {
          ...workspace.employeeProfile,
          fullName: 'Juan Reyes',
          cardSlug: 'maria-santos',
          cardPublished: true,
        }),
      SlugConflictError
    );

    await deleteSession(db, tokenHash);
    assert.equal(await getSessionUser(db, tokenHash), null);
  } finally {
    db.close();
  }
});

test('original /s/:slug URL shortener creation, collision prevention, redirect click tracking, and deletion', async () => {
  const db = createTestDb();
  try {
    const userA = await upsertUser(db, {
      uid: 'google-2001',
      email: 'promo@uratex.com.ph',
      displayName: 'Promo Team',
      photoURL: '',
    });
    const userB = await upsertUser(db, {
      uid: 'google-2002',
      email: 'sales@uratex.com.ph',
      displayName: 'Sales Team',
      photoURL: '',
    });

    // Rejects unsafe URLs
    await assert.rejects(
      () =>
        createShortLink(db, userA.uid, 'https://hub.uratex.com.ph', {
          url: 'javascript:alert(1)',
        }),
      ValidationError
    );

    // Creates native /s/ link
    const created = await createShortLink(db, userA.uid, 'https://hub.uratex.com.ph', {
      url: 'https://www.uratex.com.ph/pages/sleep-fair?utm_source=showroom',
      title: 'Sleep Fair',
      slug: 'sleep-fair',
      provider: 'native',
    });
    assert.equal(created.alreadyExisted, false);
    assert.equal(created.link.shortUrl, 'https://hub.uratex.com.ph/s/sleep-fair');
    assert.equal(created.link.provider, 'native');

    // Another user cannot hijack the same slug
    await assert.rejects(
      () =>
        createShortLink(db, userB.uid, 'https://hub.uratex.com.ph', {
          url: 'https://www.uratex.com.ph/other',
          slug: 'sleep-fair',
        }),
      SlugConflictError
    );

    // Simulate redirect hit with Cloudflare geo headers
    const headers = new Map([
      ['cf-ipcountry', 'PH'],
      ['cf-ipcity', 'Makati'],
      ['user-agent', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36'],
    ]);
    const resolved = await resolveAndTrackShortSlug(
      db,
      'sleep-fair',
      classifyRequestContext((n) => headers.get(n.toLowerCase()))
    );
    assert.ok(resolved);
    assert.equal(resolved.destinationUrl, 'https://www.uratex.com.ph/pages/sleep-fair?utm_source=showroom');

    const clicks = await listShortLinkClicks(db, userA.uid, created.link.id);
    assert.equal(clicks.length, 1);
    assert.equal(clicks[0].country, 'Philippines');
    assert.equal(clicks[0].city, 'Makati');
    assert.equal(clicks[0].device, 'Mobile');

    const workspaceAfterHit = await loadWorkspace(db, userA);
    assert.equal(workspaceAfterHit.shortLinks[0].clicks, 1);

    // Non-owner cannot delete userA's short link
    await deleteShortLink(db, userB.uid, created.link.id);
    assert.equal((await loadWorkspace(db, userA)).shortLinks.length, 1);

    // Owner deletes link cleanly
    await deleteShortLink(db, userA.uid, created.link.id);
    assert.equal((await loadWorkspace(db, userA)).shortLinks.length, 0);
  } finally {
    db.close();
  }
});

test('QR presets, scans, signatures, metrics, and activity logs persist in SQLite/D1', async () => {
  const db = createTestDb();
  try {
    const user = await upsertUser(db, {
      uid: 'google-3001',
      email: 'marketing@uratex.com.ph',
      displayName: 'Marketing Team',
      photoURL: '',
    });

    const sig = await saveSignatureProfile(db, user.uid, {
      fullName: 'Marketing Team',
      jobTitle: 'Campaign Manager',
      department: 'Brand',
      contactNumber: '+63 917 000 0000',
      email: 'marketing@uratex.com.ph',
      company: 'MULTIFLEX RNC PHILS., INC.',
      address: 'Muntinlupa City',
    });
    assert.equal(sig.jobTitle, 'Campaign Manager');

    const preset = await saveQrPreset(db, user.uid, {
      id: 'qr-test-1',
      label: 'Showroom Flyer',
      type: 'url',
      payload: 'https://www.uratex.com.ph',
      fgColor: '#0054A6',
      bgColor: '#FFFFFF',
      includeLogo: true,
      createdAt: new Date().toISOString(),
    });

    const short = await createShortLink(db, user.uid, 'https://hub.uratex.com.ph', {
      url: 'https://www.uratex.com.ph',
      title: 'Showroom Flyer',
      slug: 'flyer-2026',
    });
    await linkQrPresetShortUrl(db, user.uid, preset.id, short.link.shortUrl, short.link.id);

    const scan = await recordQrScan(db, user.uid, preset.id, {
      country: 'Philippines',
      countryCode: 'PH',
      region: 'Metro Manila',
      city: 'Manila',
      timezone: 'Asia/Manila',
      os: 'iOS',
      browser: 'Safari',
      device: 'Mobile',
      channel: 'Tracked Short Link QR',
    });
    assert.ok(scan);
    assert.equal((await listQrScans(db, user.uid, preset.id)).length, 1);

    await incrementMetric(db, user.uid, 'qrGenerated');
    await incrementMetric(db, user.uid, 'qrGenerated');
    await addActivity(db, user.uid, {
      tool: 'qr',
      action: 'Exported Showroom Flyer QR',
      detail: 'PNG 1024px',
    });

    const ws = await loadWorkspace(db, user);
    assert.equal(ws.metrics.qrGenerated, 2);
    assert.equal(ws.activity.length, 1);
    assert.equal(ws.qrHistory[0].shortUrl, 'https://hub.uratex.com.ph/s/flyer-2026');
    assert.equal(ws.qrHistory[0].scans, 1);

    await deleteQrPreset(db, user.uid, preset.id);
    assert.equal((await loadWorkspace(db, user)).qrHistory.length, 0);
  } finally {
    db.close();
  }
});
