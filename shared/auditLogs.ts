import type {
  AdminAuditLogsResponse,
  AuditLogCategory,
  AuditLogEntry,
  AuditLogStatus,
  AuditLogsSummary,
} from '../src/types/suite';
import { classifyRequestContext } from './shortenerLogic';

export const VALID_AUDIT_CATEGORIES: readonly AuditLogCategory[] = [
  'auth',
  'security',
  'admin',
  'profile',
  'card',
  'qr',
  'shortener',
  'signature',
  'logos',
  'system',
] as const;

export const VALID_AUDIT_STATUSES: readonly AuditLogStatus[] = [
  'success',
  'warning',
  'failure',
] as const;

export interface AuditRequestMeta {
  ipOrGeo?: string;
  userAgent?: string;
}

export interface AuditLogFilterOptions {
  category?: string;
  status?: string;
  userId?: string;
  search?: string;
}

export function normalizeAuditCategory(raw: unknown): AuditLogCategory {
  if (typeof raw === 'string' && VALID_AUDIT_CATEGORIES.includes(raw as AuditLogCategory)) {
    return raw as AuditLogCategory;
  }
  return 'system';
}

export function normalizeAuditStatus(raw: unknown): AuditLogStatus {
  if (typeof raw === 'string' && VALID_AUDIT_STATUSES.includes(raw as AuditLogStatus)) {
    return raw as AuditLogStatus;
  }
  return 'success';
}

/**
 * Extracts a concise, privacy-conscious origin & client label from request headers.
 * Works identically on Cloudflare Workers/Pages (cf-* headers) and local Express.
 */
export function extractAuditRequestMeta(
  getHeader: (name: string) => string | null | undefined,
  fallbackIp?: string | null
): AuditRequestMeta {
  const ctx = classifyRequestContext(getHeader);
  const geoParts = [ctx.city, ctx.region, ctx.countryCode || ctx.country]
    .map((p) => p.trim())
    .filter((p) => p && p !== 'Unknown Region');

  const rawIp =
    getHeader('cf-connecting-ip')?.trim() ||
    getHeader('x-forwarded-for')?.split(',')[0]?.trim() ||
    (fallbackIp ? fallbackIp.trim() : '');
  const cleanIp = rawIp.replace(/^::ffff:/i, '');

  let ipOrGeo = '';
  if (geoParts.length > 0 && cleanIp) {
    ipOrGeo = `${geoParts.join(', ')} (${cleanIp})`;
  } else if (geoParts.length > 0) {
    ipOrGeo = geoParts.join(', ');
  } else if (cleanIp) {
    ipOrGeo = cleanIp === '::1' || cleanIp === '127.0.0.1' ? `Localhost (${cleanIp})` : cleanIp;
  }

  const uaSummary = [ctx.browser, ctx.os, ctx.device]
    .filter((p) => p && p !== 'Other')
    .join(' · ');

  return {
    ipOrGeo: ipOrGeo.slice(0, 140),
    userAgent: (uaSummary || getHeader('user-agent') || '').trim().slice(0, 160),
  };
}

export function filterAuditLogs(
  entries: AuditLogEntry[],
  filters: AuditLogFilterOptions = {}
): AuditLogEntry[] {
  const cat =
    filters.category && filters.category !== 'all' ? filters.category.trim().toLowerCase() : '';
  const status =
    filters.status && filters.status !== 'all' ? filters.status.trim().toLowerCase() : '';
  const userId =
    filters.userId && filters.userId !== 'all' ? filters.userId.trim() : '';
  const search = filters.search ? filters.search.trim().toLowerCase() : '';

  return entries.filter((entry) => {
    if (cat && entry.category !== cat) return false;
    if (status && entry.status !== status) return false;
    if (userId && entry.userId !== userId) return false;
    if (search) {
      const haystack = [
        entry.actorDisplayName,
        entry.actorEmail,
        entry.actorUsername,
        entry.actorRole,
        entry.category,
        entry.eventType,
        entry.action,
        entry.detail,
        entry.ipOrGeo,
        entry.userAgent,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

export function summarizeAuditLogs(entries: AuditLogEntry[]): AuditLogsSummary {
  const uniqueActors = new Set<string>();
  let authSecurityEvents = 0;
  let adminEvents = 0;
  let toolEvents = 0;
  let alertOrFailureEvents = 0;

  for (const entry of entries) {
    const actorKey = (entry.userId || entry.actorEmail || entry.actorUsername).trim();
    if (actorKey) {
      uniqueActors.add(actorKey);
    }

    if (entry.category === 'auth' || entry.category === 'security') {
      authSecurityEvents += 1;
    } else if (entry.category === 'admin') {
      adminEvents += 1;
    } else {
      toolEvents += 1;
    }

    if (entry.status === 'warning' || entry.status === 'failure') {
      alertOrFailureEvents += 1;
    }
  }

  return {
    totalEvents: entries.length,
    uniqueUsers: uniqueActors.size,
    authSecurityEvents,
    adminEvents,
    toolEvents,
    alertOrFailureEvents,
    latestEventAt: entries[0]?.createdAt ?? null,
  };
}

export function buildAdminAuditLogsResponse(
  entries: AuditLogEntry[],
  filters: AuditLogFilterOptions = {},
  totalStored = entries.length
): AdminAuditLogsResponse {
  const filtered = filterAuditLogs(entries, filters);
  return {
    summary: summarizeAuditLogs(filtered),
    logs: filtered,
    totalStored,
  };
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatAuditLogsCsv(entries: AuditLogEntry[]): string {
  const headers = [
    'Timestamp',
    'User Name',
    'Email',
    'Username',
    'Role',
    'Category',
    'Event Type',
    'Status',
    'Action',
    'Detail',
    'Origin / Location',
    'Client',
  ];

  const rows = entries.map((entry) =>
    [
      entry.createdAt,
      entry.actorDisplayName || 'System / Anonymous',
      entry.actorEmail,
      entry.actorUsername,
      entry.actorRole || 'anonymous',
      entry.category,
      entry.eventType,
      entry.status,
      entry.action,
      entry.detail,
      entry.ipOrGeo,
      entry.userAgent,
    ]
      .map((val) => escapeCsvCell(String(val ?? '')))
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
