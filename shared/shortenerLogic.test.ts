import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShortUrl,
  classifyReferrerSource,
  classifyRequestContext,
  deriveLinkTitle,
  generateShortSlug,
  sanitizeShortSlug,
  validateDestinationUrl,
} from './shortenerLogic.ts';

test('validateDestinationUrl allows safe http/https URLs and rejects unsafe protocols', () => {
  assert.equal(
    validateDestinationUrl('https://www.uratex.com.ph/collections/mattresses'),
    'https://www.uratex.com.ph/collections/mattresses'
  );
  assert.equal(
    validateDestinationUrl('uratex.com.ph/pages/store-locator'),
    'https://uratex.com.ph/pages/store-locator'
  );
  assert.equal(validateDestinationUrl('javascript:alert(1)'), null);
  assert.equal(validateDestinationUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(validateDestinationUrl('file:///etc/passwd'), null);
  assert.equal(validateDestinationUrl('   '), null);
});

test('sanitizeShortSlug normalizes valid keywords and rejects reserved paths', () => {
  assert.equal(sanitizeShortSlug('  Holiday Promo 2026! '), 'Holiday-Promo-2026');
  assert.equal(sanitizeShortSlug('uratex_vip-01'), 'uratex_vip-01');
  assert.equal(sanitizeShortSlug('api'), null);
  assert.equal(sanitizeShortSlug('s'), null);
  assert.equal(sanitizeShortSlug('card'), null);
  assert.equal(sanitizeShortSlug('a'), null);
});

test('generateShortSlug produces URL-safe slugs of requested length', () => {
  const slugA = generateShortSlug(6);
  const slugB = generateShortSlug(6);
  assert.equal(slugA.length, 6);
  assert.match(slugA, /^[2-9a-zA-Z]+$/);
  assert.notEqual(slugA, slugB);
});

test('buildShortUrl and deriveLinkTitle format native /s/ URLs consistently', () => {
  assert.equal(
    buildShortUrl('https://hub.uratex.com.ph/', 'sleep-fair'),
    'https://hub.uratex.com.ph/s/sleep-fair'
  );
  assert.equal(deriveLinkTitle('Sleep Promo', 'https://www.uratex.com.ph'), 'Sleep Promo');
  assert.equal(
    deriveLinkTitle('', 'https://www.uratex.com.ph/collections/pillows'),
    'uratex.com.ph/collections/pillows'
  );
});

test('classifyRequestContext reads Cloudflare geo headers, UA device/OS, and UTM source', () => {
  const headers = new Map<string, string>([
    ['cf-ipcountry', 'PH'],
    ['cf-ipcity', 'Muntinlupa'],
    ['cf-region', 'Metro%20Manila'],
    ['cf-timezone', 'Asia/Manila'],
    [
      'user-agent',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    ],
    ['referer', 'https://l.facebook.com/'],
  ]);

  const ctx = classifyRequestContext(
    (name) => headers.get(name.toLowerCase()),
    'https://www.uratex.com.ph/promo?utm_source=showroom&utm_medium=qr'
  );

  assert.equal(ctx.countryCode, 'PH');
  assert.equal(ctx.country, 'Philippines');
  assert.equal(ctx.city, 'Muntinlupa');
  assert.equal(ctx.region, 'Metro Manila');
  assert.equal(ctx.device, 'Mobile');
  assert.equal(ctx.os, 'iOS');
  assert.equal(ctx.browser, 'Safari');
  assert.equal(ctx.referrerHost, 'l.facebook.com');
  assert.equal(ctx.source, 'UTM: showroom / qr');

  assert.equal(classifyReferrerSource('facebook.com'), 'Social Media');
  assert.equal(classifyReferrerSource('www.google.com'), 'Organic Search');
});
