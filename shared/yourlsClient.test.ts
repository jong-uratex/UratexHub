import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { NodeSqliteD1Adapter } from './nodeSqliteAdapter';
import { createShortLinkWithProvider, getShortLinkClicksWithSync } from './shortLinkService';
import { registerUserWithPassword, SlugConflictError } from './suiteRepository';
import {
  resolveYourlsConfig,
  shortenWithYourls,
  YourlsApiError,
  YourlsConfigError,
  YourlsConflictError,
} from './yourlsClient';

function createMemoryDb() {
  return new NodeSqliteD1Adapter(':memory:', fs.readFileSync('schema.sql', 'utf8'));
}

test('resolveYourlsConfig defaults to https://utx.ph and rejects private/loopback URLs', () => {
  const cfg = resolveYourlsConfig({ YOURLS_SIGNATURE: 'test-token' });
  assert.equal(cfg.apiUrl, 'https://utx.ph/yourls-api.php');
  assert.equal(cfg.origin, 'https://utx.ph');
  assert.equal(cfg.hostname, 'utx.ph');

  assert.throws(
    () => resolveYourlsConfig({ YOURLS_API_URL: 'http://127.0.0.1/yourls-api.php' }),
    YourlsConfigError
  );
  assert.throws(
    () => resolveYourlsConfig({ YOURLS_API_URL: 'http://169.254.169.254/latest' }),
    YourlsConfigError
  );
  assert.throws(
    () => resolveYourlsConfig({ YOURLS_API_URL: 'ftp://utx.ph/yourls-api.php' }),
    YourlsConfigError
  );
});

test('shortenWithYourls parses success, duplicate URL, keyword conflict, and auth failure', async () => {
  const cfg = resolveYourlsConfig({ YOURLS_SIGNATURE: 'mock-secret' });

  // 1. Success response
  const okRes = await shortenWithYourls(
    cfg,
    { url: 'https://www.uratex.com.ph/mattresses', keyword: 'sleep-2026', title: 'Sleep 2026' },
    (async (_url, init) => {
      const body = String(init?.body || '');
      assert.ok(body.includes('signature=mock-secret'));
      assert.ok(body.includes('action=shorturl'));
      assert.ok(body.includes('keyword=sleep-2026'));
      return new Response(
        JSON.stringify({
          status: 'success',
          shorturl: 'https://utx.ph/sleep-2026',
          title: 'Sleep 2026',
          url: { keyword: 'sleep-2026', url: 'https://www.uratex.com.ph/mattresses' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch
  );
  assert.equal(okRes.shortUrl, 'https://utx.ph/sleep-2026');
  assert.equal(okRes.slug, 'sleep-2026');
  assert.equal(okRes.alreadyExisted, false);

  // 2. Existing URL returned by YOURLS (`code: error:url`)
  const dupRes = await shortenWithYourls(
    cfg,
    { url: 'https://www.uratex.com.ph/mattresses' },
    (async () =>
      new Response(
        JSON.stringify({
          status: 'fail',
          code: 'error:url',
          shorturl: 'https://utx.ph/sleep-2026',
          url: { keyword: 'sleep-2026' },
        }),
        { status: 200 }
      )) as typeof fetch
  );
  assert.equal(dupRes.shortUrl, 'https://utx.ph/sleep-2026');
  assert.equal(dupRes.alreadyExisted, true);

  // 3. Keyword collision (`code: error:keyword`)
  await assert.rejects(
    () =>
      shortenWithYourls(
        cfg,
        { url: 'https://www.uratex.com.ph/promo', keyword: 'taken' },
        (async () =>
          new Response(
            JSON.stringify({
              status: 'fail',
              code: 'error:keyword',
              message: 'Short URL taken already exists in database or is reserved',
            }),
            { status: 200 }
          )) as typeof fetch
      ),
    YourlsConflictError
  );

  // 4. Invalid signature (`statusCode: 403`)
  await assert.rejects(
    () =>
      shortenWithYourls(
        cfg,
        { url: 'https://www.uratex.com.ph/promo' },
        (async () =>
          new Response(
            JSON.stringify({
              statusCode: 403,
              message: 'Invalid signature',
            }),
            { status: 403 }
          )) as typeof fetch
      ),
    YourlsApiError
  );
});

test('createShortLinkWithProvider persists YOURLS links, handles legacy D1 CHECK constraints, and syncs url-stats', async () => {
  const db = createMemoryDb();
  const user = await registerUserWithPassword(db, {
    username: 'yourls.tester',
    email: 'yourls.tester@uratex.com.ph',
    password: 'StrongPassword123!',
    displayName: 'YOURLS Tester',
  });

  // Missing signature returns YourlsConfigError for default YOURLS mode
  await assert.rejects(
    () =>
      createShortLinkWithProvider(
        db,
        user.uid,
        'https://uratexhub.pages.dev',
        { url: 'https://www.uratex.com.ph/foam' },
        {}
      ),
    YourlsConfigError
  );

  // Creates YOURLS short link and persists in SQLite/D1
  const created = await createShortLinkWithProvider(
    db,
    user.uid,
    'https://uratexhub.pages.dev',
    { url: 'https://www.uratex.com.ph/foam', slug: 'uratex-foam', title: 'Foam Catalog' },
    { YOURLS_SIGNATURE: 'mock-secret' },
    (async () =>
      new Response(
        JSON.stringify({
          status: 'success',
          shorturl: 'https://utx.ph/uratex-foam',
          title: 'Foam Catalog',
          url: { keyword: 'uratex-foam' },
        }),
        { status: 200 }
      )) as typeof fetch
  );

  assert.equal(created.link.provider, 'yourls');
  assert.equal(created.link.shortUrl, 'https://utx.ph/uratex-foam');
  assert.equal(created.link.slug, 'uratex-foam');
  assert.equal(created.alreadyExisted, false);

  // Conflict propagates as SlugConflictError
  await assert.rejects(
    () =>
      createShortLinkWithProvider(
        db,
        user.uid,
        'https://uratexhub.pages.dev',
        { url: 'https://www.uratex.com.ph/other', slug: 'uratex-foam' },
        { YOURLS_SIGNATURE: 'mock-secret' },
        (async () =>
          new Response(
            JSON.stringify({
              status: 'fail',
              code: 'error:keyword',
              message: 'Short URL uratex-foam already exists in database or is reserved',
            }),
            { status: 200 }
          )) as typeof fetch
      ),
    SlugConflictError
  );

  // Syncs live click count via YOURLS action=url-stats
  const stats = await getShortLinkClicksWithSync(
    db,
    user.uid,
    created.link.id,
    { YOURLS_SIGNATURE: 'mock-secret' },
    (async (_url, init) => {
      assert.ok(String(init?.body || '').includes('action=url-stats'));
      return new Response(
        JSON.stringify({
          statusCode: 200,
          link: { shorturl: 'https://utx.ph/uratex-foam', clicks: '42' },
        }),
        { status: 200 }
      );
    }) as typeof fetch
  );
  assert.equal(stats.totalClicks, 42);

  // Verify legacy D1 schema CHECK (provider IN ('native', 'portable')) compatibility
  const legacySql = fs
    .readFileSync('schema.sql', 'utf8')
    .replace(
      "provider TEXT NOT NULL DEFAULT 'yourls' CHECK (provider IN ('yourls', 'native', 'portable'))",
      "provider TEXT NOT NULL DEFAULT 'native' CHECK (provider IN ('native', 'portable'))"
    );
  const legacyDb = new NodeSqliteD1Adapter(':memory:', legacySql);
  const legacyUser = await registerUserWithPassword(legacyDb, {
    username: 'legacy.user',
    email: 'legacy@uratex.com.ph',
    password: 'StrongPassword123!',
  });

  const legacyCreated = await createShortLinkWithProvider(
    legacyDb,
    legacyUser.uid,
    'https://uratexhub.pages.dev',
    { url: 'https://www.uratex.com.ph/pillows', slug: 'pillows' },
    { YOURLS_SIGNATURE: 'mock-secret' },
    (async () =>
      new Response(
        JSON.stringify({
          status: 'success',
          shorturl: 'https://utx.ph/pillows',
          url: { keyword: 'pillows' },
        }),
        { status: 200 }
      )) as typeof fetch
  );
  assert.equal(legacyCreated.link.provider, 'yourls');
  assert.equal(legacyCreated.link.shortUrl, 'https://utx.ph/pillows');
});
