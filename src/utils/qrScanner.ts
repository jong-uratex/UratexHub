import jsQR from 'jsqr';
import { PublicBusinessCard } from '../types/suite';
import {
  buildEmployeeVCard,
  buildViberAddUri,
  normalizeExternalUrl,
  sanitizeCardSlug,
  sanitizePhoneForHref,
} from './vcard';

export type ScannedQrKind =
  | 'vcard'
  | 'card-link'
  | 'viber'
  | 'email'
  | 'phone'
  | 'url'
  | 'text';

export interface ScannedContactInfo {
  fullName: string;
  jobTitle: string;
  department: string;
  company: string;
  mobilePhone: string;
  workPhone: string;
  email: string;
  website: string;
  officeLocation: string;
  viberNumber: string;
  bio: string;
}

export interface ScannedQrResult {
  raw: string;
  kind: ScannedQrKind;
  title: string;
  subtitle?: string;
  url?: string;
  cardSlug?: string;
  viberUri?: string;
  rawVCard?: string;
  contact?: ScannedContactInfo;
}

const EMPTY_CONTACT: ScannedContactInfo = {
  fullName: '',
  jobTitle: '',
  department: '',
  company: '',
  mobilePhone: '',
  workPhone: '',
  email: '',
  website: '',
  officeLocation: '',
  viberNumber: '',
  bio: '',
};

function unescapeVCardValue(val: string): string {
  return val
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function unfoldVCardLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const unfolded = normalized.replace(/\n[ \t]/g, '');
  return unfolded
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseVCard(raw: string): ScannedQrResult {
  const lines = unfoldVCardLines(raw);
  const contact: ScannedContactInfo = { ...EMPTY_CONTACT };

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const rawVal = line.slice(colonIdx + 1);
    const val = unescapeVCardValue(rawVal);
    if (!val) continue;

    const [propName, ...params] = keyPart.split(';');
    const paramStr = params.join(';');

    if (propName === 'FN') {
      contact.fullName = val;
    } else if (propName === 'N' && !contact.fullName) {
      const [last, first, middle] = rawVal.split(';').map(unescapeVCardValue);
      const assembled = [first, middle, last].filter(Boolean).join(' ').trim();
      if (assembled) contact.fullName = assembled;
    } else if (propName === 'ORG') {
      const orgParts = rawVal.split(';').map(unescapeVCardValue).filter(Boolean);
      if (orgParts[0]) contact.company = orgParts[0];
      if (orgParts[1]) contact.department = orgParts.slice(1).join(' · ');
    } else if (propName === 'TITLE') {
      contact.jobTitle = val;
    } else if (propName === 'TEL') {
      const isWork = /\b(WORK|FAX|VOICE_WORK)\b/.test(paramStr) && !/\bCELL\b/.test(paramStr);
      if (isWork && !contact.workPhone) {
        contact.workPhone = val;
      } else if (!contact.mobilePhone) {
        contact.mobilePhone = val;
      } else if (!contact.workPhone) {
        contact.workPhone = val;
      }
    } else if (propName === 'EMAIL' && !contact.email) {
      contact.email = val;
    } else if (propName === 'ADR' && !contact.officeLocation) {
      const adrParts = rawVal
        .split(';')
        .map(unescapeVCardValue)
        .filter(Boolean);
      if (adrParts.length > 0) {
        contact.officeLocation = adrParts.join(', ');
      }
    } else if (propName === 'URL' && !contact.website) {
      contact.website = val;
    } else if (propName === 'NOTE' && !contact.bio) {
      contact.bio = val;
    }
  }

  return {
    raw,
    kind: 'vcard',
    title: contact.fullName || contact.company || 'Contact Card (vCard)',
    subtitle: [contact.jobTitle, contact.department, contact.company].filter(Boolean).join(' · '),
    url: contact.website ? normalizeExternalUrl(contact.website) : undefined,
    rawVCard: raw,
    contact,
  };
}

function parseMeCard(raw: string): ScannedQrResult {
  const body = raw.slice('MECARD:'.length);
  const tokens = body.split(';').filter(Boolean);
  const contact: ScannedContactInfo = { ...EMPTY_CONTACT };

  for (const token of tokens) {
    const idx = token.indexOf(':');
    if (idx === -1) continue;
    const key = token.slice(0, idx).toUpperCase();
    const val = token.slice(idx + 1).trim();
    if (!val) continue;

    if (key === 'N') {
      const [last, first] = val.split(',').map((s) => s.trim());
      contact.fullName = [first, last].filter(Boolean).join(' ') || val;
    } else if (key === 'ORG') {
      contact.company = val;
    } else if (key === 'TITLE') {
      contact.jobTitle = val;
    } else if (key === 'TEL') {
      if (!contact.mobilePhone) contact.mobilePhone = val;
      else if (!contact.workPhone) contact.workPhone = val;
    } else if (key === 'EMAIL' && !contact.email) {
      contact.email = val;
    } else if (key === 'ADR' && !contact.officeLocation) {
      contact.officeLocation = val.replace(/,+/g, ', ').replace(/^,\s*|,\s*$/g, '');
    } else if (key === 'URL' && !contact.website) {
      contact.website = val;
    } else if (key === 'NOTE' && !contact.bio) {
      contact.bio = val;
    }
  }

  return {
    raw,
    kind: 'vcard',
    title: contact.fullName || 'Contact Card',
    subtitle: [contact.jobTitle, contact.company].filter(Boolean).join(' · '),
    url: contact.website ? normalizeExternalUrl(contact.website) : undefined,
    contact,
  };
}

export function extractCardSlugFromUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const cardParam = parsed.searchParams.get('card');
    if (!cardParam) return null;
    const clean = cardParam.trim().toLowerCase();
    return /^[a-z0-9-]{3,64}$/.test(clean) ? clean : null;
  } catch {
    return null;
  }
}

export function parseScannedQrPayload(rawText: string): ScannedQrResult {
  const raw = rawText.trim();
  const upper = raw.toUpperCase();

  if (upper.startsWith('BEGIN:VCARD')) {
    return parseVCard(raw);
  }

  if (upper.startsWith('MECARD:')) {
    return parseMeCard(raw);
  }

  if (/^viber:\/\//i.test(raw)) {
    let number = '';
    try {
      const queryPart = raw.split('?')[1] || '';
      const params = new URLSearchParams(queryPart);
      number = params.get('number') || '';
    } catch {
      // ignore
    }
    const displayNum = number ? (number.startsWith('+') ? number : `+${number}`) : raw;
    return {
      raw,
      kind: 'viber',
      title: 'Viber Contact',
      subtitle: displayNum,
      viberUri: raw,
      contact: {
        ...EMPTY_CONTACT,
        fullName: 'Viber Contact',
        mobilePhone: displayNum,
        viberNumber: displayNum,
      },
    };
  }

  if (/^tel:/i.test(raw)) {
    const phone = raw.replace(/^tel:/i, '').trim();
    return {
      raw,
      kind: 'phone',
      title: phone || 'Phone Number',
      subtitle: 'Direct Call Contact',
      contact: {
        ...EMPTY_CONTACT,
        fullName: phone || 'Phone Contact',
        mobilePhone: phone,
      },
    };
  }

  if (/^mailto:/i.test(raw)) {
    const withoutScheme = raw.slice(7);
    const [address, queryStr] = withoutScheme.split('?');
    const params = new URLSearchParams(queryStr || '');
    const email = decodeURIComponent(address || '').trim();
    const subject = params.get('subject') || '';
    return {
      raw,
      kind: 'email',
      title: email || 'Email Contact',
      subtitle: subject || 'Direct Email Address',
      contact: {
        ...EMPTY_CONTACT,
        fullName: email ? email.split('@')[0] : 'Email Contact',
        email,
      },
    };
  }

  if (/^https?:\/\//i.test(raw)) {
    const slug = extractCardSlugFromUrl(raw);
    if (slug) {
      return {
        raw,
        kind: 'card-link',
        title: `Digital Business Card (${slug})`,
        subtitle: 'Uratex Digital Business Card',
        url: raw,
        cardSlug: slug,
      };
    }

    let host = raw;
    try {
      host = new URL(raw).host;
    } catch {
      // keep raw
    }

    return {
      raw,
      kind: 'url',
      title: host,
      subtitle: raw,
      url: raw,
    };
  }

  return {
    raw,
    kind: 'text',
    title: 'Scanned QR Content',
    subtitle: `${raw.length} characters`,
  };
}

export function enrichResultWithPublicCard(
  base: ScannedQrResult,
  card: PublicBusinessCard
): ScannedQrResult {
  const viberSource = card.viberNumber || card.mobilePhone || card.workPhone;
  return {
    ...base,
    kind: 'card-link',
    title: card.fullName.trim() || base.title,
    subtitle: [card.jobTitle, card.department, card.company].filter(Boolean).join(' · '),
    viberUri: viberSource ? buildViberAddUri(viberSource) : undefined,
    contact: {
      fullName: card.fullName,
      jobTitle: card.jobTitle,
      department: card.department,
      company: card.company,
      mobilePhone: card.mobilePhone,
      workPhone: card.workPhone,
      email: card.email,
      website: card.website,
      officeLocation: card.officeLocation,
      viberNumber: card.viberNumber,
      bio: card.bio,
    },
  };
}

export function downloadScannedContactVCard(result: ScannedQrResult): void {
  if (result.rawVCard) {
    const blob = new Blob([result.rawVCard], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = result.contact?.fullName || result.title || 'scanned-contact';
    link.download = `${sanitizeCardSlug(baseName, 'scanned-contact')}.vcf`;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }

  if (!result.contact) return;

  const vcf = buildEmployeeVCard({
    fullName: result.contact.fullName || result.title || 'Contact',
    jobTitle: result.contact.jobTitle,
    department: result.contact.department,
    company: result.contact.company,
    officeLocation: result.contact.officeLocation,
    email: result.contact.email,
    mobilePhone: result.contact.mobilePhone,
    workPhone: result.contact.workPhone,
    website: result.contact.website || result.url || '',
    bio: result.contact.bio,
  });

  const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeCardSlug(result.contact.fullName || result.title || 'scanned-contact')}.vcf`;
  link.click();
  URL.revokeObjectURL(url);
}

export function decodeQrFromCanvasFrame(
  source: HTMLVideoElement | HTMLImageElement,
  workCanvas: HTMLCanvasElement
): string | null {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;

  if (!srcWidth || !srcHeight) return null;

  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  if (workCanvas.width !== width || workCanvas.height !== height) {
    workCanvas.width = width;
    workCanvas.height = height;
  }

  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const decoded = jsQR(imageData.data, width, height, {
    inversionAttempts: 'attemptBoth',
  });

  return decoded?.data ? decoded.data.trim() : null;
}

export function getPrimaryPhoneHref(contact?: ScannedContactInfo): string {
  const rawPhone = contact?.mobilePhone?.trim() || contact?.workPhone?.trim() || '';
  if (!rawPhone) return '';
  const cleaned = sanitizePhoneForHref(rawPhone);
  return cleaned ? `tel:${cleaned}` : '';
}
