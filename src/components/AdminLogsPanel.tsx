import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import {
  filterAuditLogs,
  formatAuditLogsCsv,
  summarizeAuditLogs,
} from '../../shared/auditLogs';
import type {
  AdminAuditLogsResponse,
  AdminUserSummary,
  AuditLogCategory,
  AuditLogStatus,
  UserRole,
} from '../types/suite';

interface AdminLogsPanelProps {
  data: AdminAuditLogsResponse | null;
  users: AdminUserSummary[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const ROLE_LABELS: Record<UserRole, { label: string; cls: string }> = {
  super_admin: {
    label: 'Super Admin',
    cls: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  },
  admin: {
    label: 'Admin',
    cls: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  },
  manager: {
    label: 'Manager',
    cls: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  employee: {
    label: 'Employee',
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

const CATEGORY_META: Record<AuditLogCategory, { label: string; cls: string }> = {
  auth: {
    label: 'Auth',
    cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  },
  security: {
    label: 'Security & 2FA',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
  },
  admin: {
    label: 'Admin',
    cls: 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
  },
  profile: {
    label: 'Profile',
    cls: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800',
  },
  card: {
    label: 'Digital Card',
    cls: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
  },
  qr: {
    label: 'QR Generator',
    cls: 'bg-blue-50 text-[#0054A6] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
  shortener: {
    label: 'URL Shortener',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
  signature: {
    label: 'Email Signature',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  logos: {
    label: 'Logo Kit',
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  system: {
    label: 'System',
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

const STATUS_META: Record<
  AuditLogStatus,
  { label: string; cls: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    label: 'Success',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  warning: {
    label: 'Warning',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    Icon: AlertTriangle,
  },
  failure: {
    label: 'Failure',
    cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
    Icon: XCircle,
  },
};

const CATEGORY_FILTER_OPTIONS: Array<{ value: 'all' | AuditLogCategory; label: string }> = [
  { value: 'all', label: 'All Categories' },
  { value: 'auth', label: 'Authentication' },
  { value: 'security', label: 'Security & 2FA' },
  { value: 'admin', label: 'Admin Changes' },
  { value: 'profile', label: 'Profile' },
  { value: 'card', label: 'Digital Card' },
  { value: 'qr', label: 'QR Generator' },
  { value: 'shortener', label: 'URL Shortener' },
  { value: 'signature', label: 'Email Signature' },
  { value: 'logos', label: 'Logo Kit' },
];

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const AdminLogsPanel: React.FC<AdminLogsPanelProps> = ({
  data,
  users,
  loading,
  error,
  onRefresh,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AuditLogCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AuditLogStatus>('all');
  const [userFilter, setUserFilter] = useState('all');

  const allLogs = data?.logs ?? [];

  const filteredLogs = useMemo(
    () =>
      filterAuditLogs(allLogs, {
        category: categoryFilter,
        status: statusFilter,
        userId: userFilter,
        search: searchQuery,
      }),
    [allLogs, categoryFilter, statusFilter, userFilter, searchQuery]
  );

  const summary = useMemo(() => summarizeAuditLogs(filteredLogs), [filteredLogs]);

  const userOptions = useMemo(() => {
    const map = new Map<string, { uid: string; label: string }>();
    for (const u of users) {
      map.set(u.uid, {
        uid: u.uid,
        label: u.displayName ? `${u.displayName} (${u.email})` : u.email,
      });
    }
    for (const log of allLogs) {
      if (log.userId && !map.has(log.userId)) {
        const name = log.actorDisplayName || log.actorEmail || log.actorUsername || log.userId;
        map.set(log.userId, {
          uid: log.userId,
          label: log.actorEmail ? `${name} (${log.actorEmail})` : name,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [users, allLogs]);

  const hasActiveFilters =
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    userFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const handleClearFilters = () => {
    setCategoryFilter('all');
    setStatusFilter('all');
    setUserFilter('all');
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) return;
    const csv = formatAuditLogsCsv(filteredLogs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uratexhub-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg py-16 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-[#0054A6] dark:text-blue-400" />
        <span>Loading organization activity &amp; event logs...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-[#161b22] border border-red-200 dark:border-red-900/60 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Unable to load activity and event logs</div>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Matching Events
              </div>
              <div
                data-testid="admin-logs-kpi-total"
                className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums"
              >
                {summary.totalEvents}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#0054A6] dark:text-blue-400 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            {data ? `${data.totalStored} total events stored` : 'Workspace audit stream'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Users
              </div>
              <div
                data-testid="admin-logs-kpi-users"
                className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums"
              >
                {summary.uniqueUsers}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            Distinct actors in view
          </div>
        </div>

        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Auth &amp; Security
              </div>
              <div
                data-testid="admin-logs-kpi-security"
                className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums"
              >
                {summary.authSecurityEvents}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            Sign-ins, 2FA &amp; admin: {summary.adminEvents}
          </div>
        </div>

        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Alerts / Failures
              </div>
              <div
                data-testid="admin-logs-kpi-alerts"
                className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums"
              >
                {summary.alertOrFailureEvents}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 truncate">
            Latest: {formatTimestamp(summary.latestEventAt)}
          </div>
        </div>
      </div>

      {/* Main Audit Log Table Card */}
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#dee2e6] dark:border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Organization Activity &amp; Event Audit Trail ({filteredLogs.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tracks user sign-ins, failed attempts, 2FA enrollment, admin configuration edits, and tool actions across UratexHub.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Clear Filters
                </button>
              )}

              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Logs</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredLogs.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search event, user, email, IP, or detail..."
                aria-label="Search activity and event logs"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | AuditLogCategory)}
              aria-label="Filter logs by category"
              className="px-2.5 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
            >
              {CATEGORY_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | AuditLogStatus)}
              aria-label="Filter logs by status"
              className="px-2.5 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
            >
              <option value="all">All Statuses</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
              <option value="failure">Failure</option>
            </select>

            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              aria-label="Filter logs by user"
              className="px-2.5 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 max-w-[230px] focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
            >
              <option value="all">All Users</option>
              {userOptions.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table aria-label="Activity and event logs" className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-[#dee2e6] dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">User &amp; Level</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Event / Action</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Origin / Client</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800 text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-4 text-center text-slate-500 dark:text-slate-400"
                  >
                    {allLogs.length === 0
                      ? 'No activity or event logs recorded yet.'
                      : 'No logs match your current search or filter criteria.'}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((entry) => {
                  const categoryBadge = CATEGORY_META[entry.category] || CATEGORY_META.system;
                  const statusBadge = STATUS_META[entry.status] || STATUS_META.success;
                  const StatusIcon = statusBadge.Icon;
                  const roleBadge = entry.actorRole ? ROLE_LABELS[entry.actorRole] : null;
                  const actorPrimary =
                    entry.actorDisplayName ||
                    entry.actorEmail ||
                    entry.actorUsername ||
                    'Unauthenticated Visitor';

                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors align-top"
                    >
                      <td className="py-3 px-4 whitespace-nowrap text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        {formatTimestamp(entry.createdAt)}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {actorPrimary}
                          </span>
                          {roleBadge && (
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${roleBadge.cls}`}
                            >
                              {roleBadge.label}
                            </span>
                          )}
                        </div>
                        {(entry.actorEmail || entry.actorUsername) && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {[entry.actorEmail, entry.actorUsername ? `@${entry.actorUsername}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${categoryBadge.cls}`}
                        >
                          {categoryBadge.label}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {entry.action}
                        </div>
                        {entry.detail && (
                          <div
                            className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[340px] break-words"
                            title={entry.detail}
                          >
                            {entry.detail}
                          </div>
                        )}
                        <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                          {entry.eventType}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border ${statusBadge.cls}`}
                        >
                          <StatusIcon className="w-3 h-3 shrink-0" />
                          <span>{statusBadge.label}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4 text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="text-slate-700 dark:text-slate-300">
                          {entry.ipOrGeo || 'Workspace Session'}
                        </div>
                        {entry.userAgent && (
                          <div
                            className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 max-w-[200px] truncate"
                            title={entry.userAgent}
                          >
                            {entry.userAgent}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
