import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Building2,
  Clock,
  Download,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { SignatureAnalyticsReport, UserRole } from '../types/suite';

interface SignatureAnalyticsPanelProps {
  report: SignatureAnalyticsReport | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const ROLE_BADGE_MAP: Record<UserRole, { label: string; cls: string }> = {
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

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function escapeCsvCell(raw: string | number): string {
  const str = String(raw ?? '');
  // Guard against spreadsheet formula execution when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const SignatureAnalyticsPanel: React.FC<SignatureAnalyticsPanelProps> = ({
  report,
  loading,
  error,
  onRefresh,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [breakdownMode, setBreakdownMode] = useState<'department' | 'company'>('department');

  const filteredPeople = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.people.filter((person) => {
      if (branchFilter !== 'all' && person.branchLabel !== branchFilter) return false;
      if (companyFilter !== 'all' && person.company !== companyFilter) return false;
      if (!q) return true;
      return (
        person.fullName.toLowerCase().includes(q) ||
        person.signatureEmail.toLowerCase().includes(q) ||
        person.accountEmail.toLowerCase().includes(q) ||
        person.jobTitle.toLowerCase().includes(q) ||
        person.department.toLowerCase().includes(q) ||
        person.company.toLowerCase().includes(q) ||
        person.branchLabel.toLowerCase().includes(q) ||
        person.officeLocation.toLowerCase().includes(q) ||
        person.contactNumber.toLowerCase().includes(q)
      );
    });
  }, [report, searchQuery, branchFilter, companyFilter]);

  const filteredRecentEvents = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.recentEvents
      .filter((evt) => {
        if (branchFilter !== 'all' && evt.branchLabel !== branchFilter) return false;
        if (companyFilter !== 'all' && evt.company !== companyFilter) return false;
        if (!q) return true;
        return (
          evt.fullName.toLowerCase().includes(q) ||
          evt.signatureEmail.toLowerCase().includes(q) ||
          evt.department.toLowerCase().includes(q) ||
          evt.branchLabel.toLowerCase().includes(q) ||
          evt.company.toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [report, searchQuery, branchFilter, companyFilter]);

  const handleExportCsv = () => {
    if (!filteredPeople.length) return;
    const headers = [
      'Full Name',
      'Job Title',
      'Department',
      'Company Entity',
      'Branch / Location',
      'Office Address',
      'Geo Location',
      'Signature Email',
      'Account Email',
      'Contact Number',
      'User Level',
      'Signatures Generated',
      'First Generated',
      'Last Generated',
    ];
    const rows = filteredPeople.map((p) => [
      p.fullName,
      p.jobTitle,
      p.department,
      p.company,
      p.branchLabel,
      p.officeLocation,
      p.geoLocation,
      p.signatureEmail,
      p.accountEmail,
      p.contactNumber,
      ROLE_BADGE_MAP[p.userRole]?.label || p.userRole,
      p.generationCount,
      p.firstGeneratedAt,
      p.lastGeneratedAt,
    ]);
    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ].join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uratex-email-signature-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading && !report) {
    return (
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg py-16 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-[#0054A6] dark:text-blue-400" />
        <span>Loading email signature analytics...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-[#161b22] border border-red-200 dark:border-red-900/60 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Unable to load signature analytics</div>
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

  if (!report) return null;

  const maxBranchCount = Math.max(1, ...report.byLocation.map((item) => item.uniquePeople));
  const secondaryBreakdown =
    breakdownMode === 'department' ? report.byDepartment : report.byCompany;
  const maxSecondaryCount = Math.max(1, ...secondaryBreakdown.map((item) => item.uniquePeople));

  return (
    <div className="space-y-5">
      {report.scope === 'personal' && (
        <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Organization Summary + Your Activity: </span>
            <span>
              Viewing organization adoption totals by location and your own generated signatures. The full employee contact list is restricted to Admins &amp; Super Admins.
            </span>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                People Generated
              </div>
              <div
                data-testid="sig-kpi-people"
                className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums"
              >
                {report.summary.orgUniquePeople}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#0054A6] dark:text-blue-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            Distinct @uratex.com.ph employees
          </div>
        </div>

        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Signatures Generated
              </div>
              <div
                data-testid="sig-kpi-total"
                className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums"
              >
                {report.summary.orgTotalGenerations}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            Total rich HTML signature copies
          </div>
        </div>

        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Locations Active
              </div>
              <div
                data-testid="sig-kpi-branches"
                className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums"
              >
                {report.byLocation.length}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 truncate">
            Top: {report.byLocation[0]?.label || 'None yet'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Departments &amp; Activity
              </div>
              <div className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {report.summary.uniqueDepartments}
              </div>
            </div>
            <div className="w-9 h-9 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 truncate">
            Latest: {formatDateTime(report.summary.lastGeneratedAt)}
          </div>
        </div>
      </div>

      {/* Location & Department/Company Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Office / Plant Location Breakdown */}
        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#0054A6] dark:text-blue-400" />
              <h2 className="text-xs font-display font-semibold uppercase tracking-wider text-slate-800 dark:text-white">
                Adoption by Office / Plant Location
              </h2>
            </div>
            {branchFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setBranchFilter('all')}
                className="text-[11px] font-medium text-[#0054A6] dark:text-blue-400 hover:underline"
              >
                Clear filter
              </button>
            )}
          </div>
          <div className="p-5">
            {report.byLocation.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No signature generations recorded yet. Click Copy Signature in the Builder tab to track adoption.
              </p>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {report.byLocation.map((loc) => {
                  const pct = Math.max(8, Math.round((loc.uniquePeople / maxBranchCount) * 100));
                  const isSelected = branchFilter === loc.label;
                  return (
                    <button
                      key={loc.label}
                      type="button"
                      onClick={() => setBranchFilter(isSelected ? 'all' : loc.label)}
                      title={loc.officeLocation || loc.label}
                      className={`w-full text-left p-2 rounded-md transition-colors border ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/30 border-[#0054A6]/40 dark:border-blue-700'
                          : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-900/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {loc.label}
                        </span>
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                          <strong>{loc.uniquePeople}</strong>{' '}
                          {loc.uniquePeople === 1 ? 'person' : 'people'} · {loc.totalGenerations} gen
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0054A6] dark:bg-blue-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Department / Company Entity Breakdown */}
        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0054A6] dark:text-blue-400" />
              <h2 className="text-xs font-display font-semibold uppercase tracking-wider text-slate-800 dark:text-white">
                {breakdownMode === 'department' ? 'By Department' : 'By Company Entity'}
              </h2>
            </div>
            <div className="inline-flex p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-[#dee2e6] dark:border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setBreakdownMode('department')}
                className={`px-2 py-0.5 rounded font-medium ${
                  breakdownMode === 'department'
                    ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Department
              </button>
              <button
                type="button"
                onClick={() => setBreakdownMode('company')}
                className={`px-2 py-0.5 rounded font-medium ${
                  breakdownMode === 'company'
                    ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Company
              </button>
            </div>
          </div>
          <div className="p-5">
            {secondaryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No department or company data recorded yet.
              </p>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {secondaryBreakdown.map((item) => {
                  const pct = Math.max(8, Math.round((item.uniquePeople / maxSecondaryCount) * 100));
                  return (
                    <div key={item.label} className="p-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {item.label}
                        </span>
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                          <strong>{item.uniquePeople}</strong>{' '}
                          {item.uniquePeople === 1 ? 'person' : 'people'} · {item.totalGenerations} gen
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* People Who Generated Email Signatures Directory Table */}
      <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#dee2e6] dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Employees Who Generated Email Signatures ({filteredPeople.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Includes full name, job title, department, company entity, office location, email, contact number, and generation count.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, branch..."
                aria-label="Search signature analytics"
                className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white w-52 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />
            </div>

            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by branch location"
              className="px-2.5 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
            >
              <option value="all">All Locations</option>
              {report.byLocation.map((loc) => (
                <option key={loc.label} value={loc.label}>
                  {loc.label} ({loc.uniquePeople})
                </option>
              ))}
            </select>

            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              aria-label="Filter by company entity"
              className="px-2.5 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 max-w-[180px] focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
            >
              <option value="all">All Companies</option>
              {report.byCompany.map((comp) => (
                <option key={comp.label} value={comp.label}>
                  {comp.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredPeople.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-[#dee2e6] dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Employee &amp; Role</th>
                <th className="py-3 px-4">Department &amp; Company</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Email &amp; Contact</th>
                <th className="py-3 px-4 text-center">Generated</th>
                <th className="py-3 px-4 text-right">Last Generated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800 text-xs">
              {filteredPeople.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-4 text-center text-slate-500 dark:text-slate-400"
                  >
                    {report.people.length === 0
                      ? 'No email signatures have been generated yet.'
                      : 'No matching employees found for your current filters.'}
                  </td>
                </tr>
              ) : (
                filteredPeople.map((person) => {
                  const roleBadge = ROLE_BADGE_MAP[person.userRole] || ROLE_BADGE_MAP.employee;
                  return (
                    <tr
                      key={person.key}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors align-top"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {person.fullName}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${roleBadge.cls}`}
                          >
                            {roleBadge.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {person.jobTitle || 'Role not specified'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {person.department || 'Unspecified Dept.'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[220px] truncate" title={person.company}>
                          {person.company}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-50 dark:bg-blue-950/50 text-[#0054A6] dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>{person.branchLabel}</span>
                        </span>
                        {person.officeLocation && (
                          <div
                            className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[240px] truncate"
                            title={person.officeLocation}
                          >
                            {person.officeLocation}
                          </div>
                        )}
                        {person.geoLocation && (
                          <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            Network Geo: {person.geoLocation}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[210px]">{person.signatureEmail}</span>
                        </div>
                        {person.contactNumber && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{person.contactNumber}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 text-xs font-bold rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 tabular-nums">
                          {person.generationCount}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="text-slate-800 dark:text-slate-200 font-medium">
                          {formatDateTime(person.lastGeneratedAt)}
                        </div>
                        {person.generationCount > 1 && (
                          <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            First: {formatDateTime(person.firstGeneratedAt)}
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

      {/* Recent Generation Events Timeline */}
      {filteredRecentEvents.length > 0 && (
        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0054A6] dark:text-blue-400" />
              <h2 className="text-xs font-display font-semibold uppercase tracking-wider text-slate-800 dark:text-white">
                Recent Signature Generation Log (Latest {filteredRecentEvents.length})
              </h2>
            </div>
          </div>
          <div className="divide-y divide-[#dee2e6] dark:divide-slate-800">
            {filteredRecentEvents.map((evt) => (
              <div
                key={evt.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {evt.fullName}
                  </span>
                  {evt.jobTitle && (
                    <span className="text-slate-500 dark:text-slate-400">· {evt.jobTitle}</span>
                  )}
                  <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {evt.branchLabel}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {evt.signatureEmail}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {formatDateTime(evt.generatedAt)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
