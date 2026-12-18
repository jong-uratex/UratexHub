import { sha256Hex } from './crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function base32Decode(raw: string): Uint8Array | null {
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '').replace(/=+$/, '');
  if (!cleaned) return null;

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return new Uint8Array(bytes);
}

export function generateTotpSecret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return base32Encode(bytes);
}

export function buildOtpAuthUri(params: {
  secret: string;
  accountName: string;
  issuer?: string;
}): string {
  const issuer = (params.issuer || 'UratexHub').trim();
  const account = params.accountName.trim();
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const query = new URLSearchParams({
    secret: params.secret.trim().toUpperCase(),
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

function constantTimeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeTotpForStep(
  secret: string,
  step: number
): Promise<string | null> {
  const secretBytes = base32Decode(secret);
  if (!secretBytes || secretBytes.length < 10) return null;

  const counterBytes = new Uint8Array(8);
  const high = Math.floor(step / 0x100000000);
  const low = step >>> 0;
  counterBytes[0] = (high >>> 24) & 0xff;
  counterBytes[1] = (high >>> 16) & 0xff;
  counterBytes[2] = (high >>> 8) & 0xff;
  counterBytes[3] = high & 0xff;
  counterBytes[4] = (low >>> 24) & 0xff;
  counterBytes[5] = (low >>> 16) & 0xff;
  counterBytes[6] = (low >>> 8) & 0xff;
  counterBytes[7] = low & 0xff;

  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const signature = new Uint8Array(
    await globalThis.crypto.subtle.sign('HMAC', key, counterBytes as BufferSource)
  );
  const offset = signature[signature.length - 1] & 0x0f;
  const binary =
    ((signature[offset] & 0x7f) << 24) |
    ((signature[offset + 1] & 0xff) << 16) |
    ((signature[offset + 2] & 0xff) << 8) |
    (signature[offset + 3] & 0xff);

  return String(binary % 1_000_000).padStart(TOTP_DIGITS, '0');
}

export async function generateTotpCode(secret: string, nowMs = Date.now()): Promise<string | null> {
  const step = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  return computeTotpForStep(secret, step);
}

export async function verifyTotpCode(
  secret: string,
  rawCode: string,
  options: {
    window?: number;
    nowMs?: number;
    lastUsedStep?: number | null;
  } = {}
): Promise<{ valid: boolean; matchedStep: number | null }> {
  const cleanCode = rawCode.trim().replace(/[\s-]+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false, matchedStep: null };
  }

  const window = Math.max(0, Math.min(2, options.window ?? 1));
  const nowMs = options.nowMs ?? Date.now();
  const currentStep = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);

  for (let offset = -window; offset <= window; offset += 1) {
    const step = currentStep + offset;
    if (step < 0) continue;
    if (typeof options.lastUsedStep === 'number' && step <= options.lastUsedStep) {
      continue;
    }
    const expected = await computeTotpForStep(secret, step);
    if (expected && constantTimeStringEqual(cleanCode, expected)) {
      return { valid: true, matchedStep: step };
    }
  }

  return { valid: false, matchedStep: null };
}

const BACKUP_CHARSET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export async function generateBackupCodes(count = 8): Promise<{
  plainCodes: string[];
  hashedCodes: string[];
}> {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const bytes = new Uint8Array(8);
    globalThis.crypto.getRandomValues(bytes);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_CHARSET[bytes[j] % BACKUP_CHARSET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plainCodes.push(formatted);
    hashedCodes.push(await sha256Hex(raw));
  }

  return { plainCodes, hashedCodes };
}

export async function matchAndConsumeBackupCode(
  rawCode: string,
  storedHashes: string[]
): Promise<{ matched: boolean; remainingHashes: string[] }> {
  const normalized = rawCode.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (!/^[2-9A-Z]{8}$/.test(normalized)) {
    return { matched: false, remainingHashes: storedHashes };
  }

  const candidateHash = await sha256Hex(normalized);
  const idx = storedHashes.findIndex((h) => constantTimeStringEqual(h, candidateHash));
  if (idx === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }

  const remainingHashes = [...storedHashes.slice(0, idx), ...storedHashes.slice(idx + 1)];
  return { matched: true, remainingHashes };
}
