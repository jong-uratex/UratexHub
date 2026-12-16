import React, { useState } from 'react';
import {
  QrCode,
  Link2,
  Mail,
  ImageDown,
  ArrowRight,
  Search,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  CreditCard,
  UserCircle2,
} from 'lucide-react';
import {
  ActivityEntry,
  EmployeeProfile,
  ShortenedLinkItem,
  SuiteMetrics,
  ToolId,
} from '../types/suite';

interface OverviewViewProps {
  metrics: SuiteMetrics;
  shortLinks: ShortenedLinkItem[];
  activity: ActivityEntry[];
  employeeProfile?: EmployeeProfile;
  onSelectTool: (tool: ToolId) => void;
  onDeleteShortLink: (id: string) => void;
  onIncrementLinkClick: (id: string) => void;
}

const TOOL_CARDS: {
  id: Exclude<ToolId, 'overview'>;
  title: string;
  description: string;
  formats: string;
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
}[] = [
  {
    id: 'profile',
    title: 'Employee Profile',
    description:
      'Set up your Uratex role, branch address, headshot, and messaging links once to power your digital business card and signature.',
    formats: 'Identity · Branch · Socials',
    actionLabel: 'Edit My Profile',
    icon: UserCircle2,
    accentBg: 'bg-[#1D4ED8]',
  },
  {
    id: 'card',
    title: 'Digital Business Card',
    description:
      'Generate a mobile-ready Uratex digital business card with QR scan sharing, custom link, and one-tap vCard contact download.',
    formats: 'QR Scan · VCF · Share Link',
    actionLabel: 'Open Business Card',
    icon: CreditCard,
    accentBg: 'bg-[#0369A1]',
  },
  {
    id: 'qr',
    title: 'QR Code Generator',
    description:
      'Generate crisp high-resolution QR codes for showroom displays, product tags, UTM campaign links, and employee vCards.',
    formats: 'PNG · SVG · UTM · vCard',
    actionLabel: 'Open QR Generator',
    icon: QrCode,
    accentBg: 'bg-[#0054A6]',
  },
  {
    id: 'shortener',
    title: 'URL Shortener',
    description:
      'Create official utx.ph short links powered by your YOURLS API or portable static links with UTM campaign tagging.',
    formats: 'YOURLS (utx.ph) · Portable · UTM',
    actionLabel: 'Open URL Shortener',
    icon: Link2,
    accentBg: 'bg-[#0D6EFD]',
  },
  {
    id: 'signature',
    title: 'Email Signature Generator',
    description:
      'Build standardized Uratex employee signatures for Gmail and Outlook with corporate lockups and plant locations.',
    formats: 'Rich Copy · HTML · Official Seal',
    actionLabel: 'Open Signature Builder',
    icon: Mail,
    accentBg: 'bg-[#0F766E]',
  },
  {
    id: 'logos',
    title: 'Uratex Logo Downloader',
    description:
      'Customize 1:1 Uratex logos, validate against PDF brand guidelines, and export PNG, SVG, JPG, WEBP, GIF, and Favicon (.ico).',
    formats: 'PNG · SVG · ICO · PDF Rules',
    actionLabel: 'Open Brand Studio',
    icon: ImageDown,
    accentBg: 'bg-[#B45309]',
  },
];

export const OverviewView: React.FC<OverviewViewProps> = ({
  metrics,
  shortLinks,
  activity,
  employeeProfile,
  onSelectTool,
  onDeleteShortLink,
  onIncrementLinkClick,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredLinks = shortLinks.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.originalUrl.toLowerCase().includes(q) ||
      item.slug.toLowerCase().includes(q)
    );
  });

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const kpiBoxes = [
    {
      label: 'QR Codes Created',
      value: metrics.qrGenerated,
      tool: 'qr' as ToolId,
      icon: QrCode,
      headerColor: 'bg-[#0054A6] text-white',
      footerText: 'Generate new QR',
    },
    {
      label: 'Shortened Links',
      value: shortLinks.length,
      tool: 'shortener' as ToolId,
      icon: Link2,
      headerColor: 'bg-[#0D6EFD] text-white',
      footerText: 'Manage short links',
    },
    {
      label: 'Signatures Exported',
      value: metrics.signaturesCreated,
      tool: 'signature' as ToolId,
      icon: Mail,
      headerColor: 'bg-[#0F766E] text-white',
      footerText: 'Build signature',
    },
    {
      label: 'Brand Assets Exported',
      value: metrics.logosDownloaded,
      tool: 'logos' as ToolId,
      icon: ImageDown,
      headerColor: 'bg-[#B45309] text-white',
      footerText: 'Browse logo kit',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            {employeeProfile?.fullName
              ? `Welcome, ${employeeProfile.fullName}`
              : 'Uratex Employee Workspace'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {employeeProfile?.jobTitle || employeeProfile?.department
              ? [employeeProfile.jobTitle, employeeProfile.department, employeeProfile.company]
                  .filter(Boolean)
                  .join(' · ')
              : 'Daily brand, communication, and link utilities built for Uratex teams.'}
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <span>6 Workspace Utilities</span>
          <span aria-hidden="true">·</span>
          <span>Cloudflare D1 Sync</span>
        </div>
      </div>

      {/* AdminLTE Small-Box KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiBoxes.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden flex flex-col justify-between"
            >
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-3xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                    {kpi.value}
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                    {kpi.label}
                  </div>
                </div>
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 ${kpi.headerColor}`}>
                  <Icon className="w-6 h-6" />
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectTool(kpi.tool)}
                className="w-full px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 border-t border-[#dee2e6] dark:border-slate-800 flex items-center justify-between transition-colors"
              >
                <span>{kpi.footerText}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Mini-Apps Directory Grid */}
      <section aria-labelledby="mini-apps-heading">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="mini-apps-heading"
            className="text-base font-display font-semibold text-slate-900 dark:text-white"
          >
            Employee Mini-Apps
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select a utility to launch
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TOOL_CARDS.map((tool) => {
            const Icon = tool.icon;
            return (
              <div
                key={tool.id}
                className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-[#0054A6]/50 dark:hover:border-blue-500/40 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`w-11 h-11 rounded-lg flex items-center justify-center text-white shrink-0 ${tool.accentBg}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                      {tool.title}
                    </h3>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {tool.formats}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
                      {tool.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onSelectTool(tool.id)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-[#0054A6] dark:hover:bg-blue-500 dark:hover:text-white transition-colors whitespace-nowrap"
                  >
                    <span>{tool.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Split: Saved Short Links Table (8 cols) + Recent Activity Log (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* AdminLTE Table Card */}
        <div className="xl:col-span-8 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Saved Short Links
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter saved links..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />
            </div>
          </div>

          {filteredLinks.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {searchQuery
                  ? 'No saved links match your search.'
                  : 'No shortened links saved yet.'}
              </p>
              <button
                type="button"
                onClick={() => onSelectTool('shortener')}
                className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] text-white hover:bg-[#004488] transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Create First Short Link</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Label</th>
                    <th className="py-2.5 px-4">Destination</th>
                    <th className="py-2.5 px-4 text-right">Clicks</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800 text-xs">
                  {filteredLinks.slice(0, 6).map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {item.title}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 max-w-[240px] truncate font-mono">
                        {item.originalUrl}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-mono text-slate-700 dark:text-slate-300">
                        {item.clicks}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(item.id, item.shortUrl)}
                            className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title="Copy short link"
                            aria-label={`Copy short link for ${item.title}`}
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <a
                            href={/^https?:\/\//i.test(item.originalUrl) ? item.originalUrl : '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onIncrementLinkClick(item.id)}
                            className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title="Open destination"
                            aria-label={`Open ${item.title}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onDeleteShortLink(item.id)}
                            className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                            title="Remove link"
                            aria-label={`Delete ${item.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Workspace Activity Card */}
        <div className="xl:col-span-4 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Recent Activity
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {activity.length} events
            </span>
          </div>
          <div className="divide-y divide-[#dee2e6] dark:divide-slate-800">
            {activity.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Actions across QR, links, signatures, and brand logos will appear here.
              </div>
            ) : (
              activity.slice(0, 5).map((entry) => (
                <div key={entry.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {entry.action}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {entry.detail}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTool(entry.tool)}
                    className="text-[11px] font-medium text-[#0054A6] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
