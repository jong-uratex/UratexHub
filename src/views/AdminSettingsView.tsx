import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Crown,
  Loader2,
  RefreshCw,
  Save,
  ScrollText,
  Search,
  Settings2,
  ShieldCheck,
  ShieldOff,
  Users,
} from 'lucide-react';
import { AdminLogsPanel } from '../components/AdminLogsPanel';
import { COMPANY_ENTITIES } from '../constants/uratexDirectory';
import {
  fetchAdminAuditLogs,
  fetchAdminSettings,
  fetchAdminUsers,
  resetAdminUserTotp,
  updateAdminSettings,
  updateAdminUserRole,
  type AuthUser,
} from '../services/suiteApiService';
import type {
  AdminAuditLogsResponse,
  AdminUserSummary,
  AppSettings,
  TotpPolicy,
  UserRole,
} from '../types/suite';

interface AdminSettingsViewProps {
  currentUser: AuthUser;
  onSettingsSaved: () => Promise<void> | void;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string; description: string }> = [
  {
    value: 'super_admin',
    label: 'Super Admin',
    description: 'Full platform control, manages Admins & Super Admin settings',
  },
  {
    value: 'admin',
    label: 'Admin',
    description: 'Manages App Settings, email allowlist, managers & employees',
  },
  {
    value: 'manager',
    label: 'Manager',
    description: 'Standard UratexHub tools with Manager directory designation',
  },
  {
    value: 'employee',
    label: 'Employee',
    description: 'Standard UratexHub employee utilities access',
  },
];

const TOTP_POLICY_OPTIONS: Array<{ value: TotpPolicy; title: string; detail: string }> = [
  {
    value: 'optional',
    title: 'Optional per Employee',
    detail: 'Employees can enable Google Authenticator in My Profile at any time.',
  },
  {
    value: 'admins_required',
    title: 'Mandatory for Admins & Super Admin',
    detail: 'Admin and Super Admin accounts must configure Google Authenticator before using the portal.',
  },
  {
    value: 'all_required',
    title: 'Mandatory for All Users',
    detail: 'Every UratexHub user must enroll Google Authenticator on sign-in.',
  },
];

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  currentUser,
  onSettingsSaved,
}) => {
  const [activeTab, setActiveTab] = useState<'settings' | 'users' | 'logs'>('settings');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [preApprovedDraft, setPreApprovedDraft] = useState('');
  const [envInfo, setEnvInfo] = useState<{ yourlsConfigured: boolean; yourlsApiUrl: string }>({
    yourlsConfigured: false,
    yourlsApiUrl: 'https://utx.ph/yourls-api.php',
  });

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const [logsData, setLogsData] = useState<AdminAuditLogsResponse | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const refreshLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const report = await fetchAdminAuditLogs({ limit: 500 });
      setLogsData(report);
    } catch (err) {
      setLogsError(
        err instanceof Error ? err.message : 'Unable to load activity and event logs.'
      );
    } finally {
      setLogsLoading(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setLogsError(null);
    try {
      const [settingsRes, usersRes, logsRes] = await Promise.all([
        fetchAdminSettings(),
        fetchAdminUsers(),
        fetchAdminAuditLogs({ limit: 500 }),
      ]);
      setSettings(settingsRes.settings);
      setPreApprovedDraft(settingsRes.settings.preApprovedEmails.join('\n'));
      setEnvInfo(settingsRes.environment);
      setUsers(usersRes);
      setLogsData(logsRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Admin Settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);

    try {
      const parsedEmails = preApprovedDraft
        .split(/[\n,;]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);

      const res = await updateAdminSettings({
        ...settings,
        preApprovedEmails: parsedEmails,
      });
      setSettings(res.settings);
      setPreApprovedDraft(res.settings.preApprovedEmails.join('\n'));
      setStatusMsg('Application settings saved and applied across UratexHub.');
      await onSettingsSaved();
      void refreshLogs();
      window.setTimeout(() => setStatusMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (target: AdminUserSummary, nextRole: UserRole) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setUpdatingUid(target.uid);
    try {
      const updated = await updateAdminUserRole(target.uid, nextRole);
      setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      setStatusMsg(`Updated ${updated.email} to ${updated.role.replace('_', ' ')}.`);
      void refreshLogs();
      window.setTimeout(() => setStatusMsg(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update user level.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleResetUserTotp = async (target: AdminUserSummary) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setUpdatingUid(target.uid);
    try {
      const updated = await resetAdminUserTotp(target.uid);
      setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      setStatusMsg(`Reset Google Authenticator 2FA for ${updated.email}.`);
      void refreshLogs();
      window.setTimeout(() => setStatusMsg(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset user 2FA.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, roleFilter]);

  if (loading) {
    return (
      <div className="max-w-5xl py-16 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#0054A6]" />
        <span>Loading Admin Settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2">
            <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
              Admin Settings &amp; Access Control
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800">
              {currentUser.role === 'super_admin' ? 'Super Admin' : 'Admin'}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Configure corporate domain registration rules, Google Authenticator policies, tool defaults, and employee user levels.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAdminData()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tab Navigation */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 border border-[#dee2e6] dark:border-slate-700"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-all inline-flex items-center gap-1.5 ${
            activeTab === 'settings'
              ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>App Settings</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-all inline-flex items-center gap-1.5 ${
            activeTab === 'users'
              ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Users &amp; User Levels ({users.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'logs'}
          onClick={() => {
            setActiveTab('logs');
            void refreshLogs();
          }}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-all inline-flex items-center gap-1.5 ${
            activeTab === 'logs'
              ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          <ScrollText className="w-3.5 h-3.5" />
          <span>
            Activity &amp; Event Logs ({logsData?.totalStored ?? logsData?.summary.totalEvents ?? 0})
          </span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {activeTab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* Card 1: Portal Identity */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                1. Portal Identity &amp; Workspace Notice
              </h2>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="admin-portal-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Portal Name
                </label>
                <input
                  id="admin-portal-name"
                  type="text"
                  required
                  value={settings.portalName}
                  onChange={(e) => setSettings({ ...settings, portalName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-portal-subtitle"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Portal Subtitle
                </label>
                <input
                  id="admin-portal-subtitle"
                  type="text"
                  value={settings.portalSubtitle}
                  onChange={(e) => setSettings({ ...settings, portalSubtitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="admin-maintenance-notice"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  System Announcement / Maintenance Banner (Optional)
                </label>
                <input
                  id="admin-maintenance-notice"
                  type="text"
                  maxLength={300}
                  value={settings.maintenanceNotice}
                  onChange={(e) => setSettings({ ...settings, maintenanceNotice: e.target.value })}
                  placeholder="Leave blank to hide banner, e.g., Scheduled maintenance tonight at 10:00 PM."
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Domain & Registration Controls */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                2. Account Registration &amp; @uratex.com.ph Email Validation
              </h2>
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-50 text-[#0054A6] border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800">
                Locked to @uratex.com.ph
              </span>
            </div>
            <div className="p-5 space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowRegistration}
                  onChange={(e) =>
                    setSettings({ ...settings, allowRegistration: e.target.checked })
                  }
                  className="mt-0.5 rounded border-slate-300 text-[#0054A6]"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Allow Employee Self-Registration
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    When disabled, new signups are paused (the primary Super Admin account remains exempt).
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enforceMxValidation}
                  onChange={(e) =>
                    setSettings({ ...settings, enforceMxValidation: e.target.checked })
                  }
                  className="mt-0.5 rounded border-slate-300 text-[#0054A6]"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Verify Mail Exchange (DNS MX) Records on Account Creation
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Confirms active mail servers exist for @uratex.com.ph and rejects duplicate registrations.
                  </div>
                </div>
              </label>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.requirePreApprovedEmails}
                    onChange={(e) =>
                      setSettings({ ...settings, requirePreApprovedEmails: e.target.checked })
                    }
                    className="mt-0.5 rounded border-slate-300 text-[#0054A6]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Require Pre-Approved Employee Email Roster
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Only specific @uratex.com.ph emails listed below (plus Super Admin) can create accounts.
                    </div>
                  </div>
                </label>

                <div>
                  <label
                    htmlFor="admin-preapproved-emails"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Pre-Approved @uratex.com.ph Emails (One per line)
                  </label>
                  <textarea
                    id="admin-preapproved-emails"
                    rows={4}
                    value={preApprovedDraft}
                    onChange={(e) => setPreApprovedDraft(e.target.value)}
                    placeholder={'employee.one@uratex.com.ph\nemployee.two@uratex.com.ph'}
                    className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Google Authenticator 2FA Policy */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                3. Google Authenticator (2FA) Enforcement Policy
              </h2>
            </div>
            <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
              {TOTP_POLICY_OPTIONS.map((option) => {
                const selected = settings.totpPolicy === option.value;
                return (
                  <label
                    key={option.value}
                    className={`p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#0054A6] bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                        : 'border-[#dee2e6] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="totpPolicy"
                        value={option.value}
                        checked={selected}
                        onChange={() => setSettings({ ...settings, totpPolicy: option.value })}
                        className="text-[#0054A6]"
                      />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {option.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                      {option.detail}
                    </p>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Card 4: Default Tool Settings */}
          <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                4. Default Employee Tool &amp; YOURLS Settings
              </h2>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="admin-default-company"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Default Company Entity
                </label>
                <select
                  id="admin-default-company"
                  value={settings.defaultCompany}
                  onChange={(e) => setSettings({ ...settings, defaultCompany: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  {COMPANY_ENTITIES.map((entity) => (
                    <option key={entity} value={entity}>
                      {entity}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-default-website"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Default Corporate Website URL
                </label>
                <input
                  id="admin-default-website"
                  type="url"
                  required
                  value={settings.defaultWebsite}
                  onChange={(e) => setSettings({ ...settings, defaultWebsite: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-shortener-provider"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Default URL Shortener Mode
                </label>
                <select
                  id="admin-shortener-provider"
                  value={settings.urlShortenerProviderDefault}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      urlShortenerProviderDefault:
                        e.target.value === 'portable' ? 'portable' : 'yourls',
                    })
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="yourls">Official YOURLS (utx.ph)</option>
                  <option value="portable">Portable Self-Contained URL</option>
                </select>
              </div>

              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/60 border border-[#dee2e6] dark:border-slate-700 flex flex-col justify-center">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  YOURLS Server Status
                </div>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-1 flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      envInfo.yourlsConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  <span>
                    {envInfo.yourlsConfigured
                      ? `Connected (${envInfo.yourlsApiUrl})`
                      : 'YOURLS_SIGNATURE not set in server env'}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 py-4 bg-slate-50 dark:bg-slate-900/50 border-t border-[#dee2e6] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {settings.updatedAt
                  ? `Last saved ${new Date(settings.updatedAt).toLocaleString()}${
                      settings.updatedBy ? ` by ${settings.updatedBy}` : ''
                    }`
                  : 'Using default platform settings'}
              </span>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Settings...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save App Settings</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {activeTab === 'users' && (
        <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#dee2e6] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Workspace Accounts &amp; User Levels
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                <strong>jenor.ricafort@uratex.com.ph</strong> is locked as Super Admin. Only Super Admins can promote or demote Admins.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search user or email..."
                  aria-label="Search workspace users"
                  className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                aria-label="Filter by user level"
                className="px-2.5 py-1.5 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="all">All Levels</option>
                <option value="super_admin">Super Admin</option>
                <option value="admin">Admin</option>
                <option value="manager">Manager</option>
                <option value="employee">Employee</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#dee2e6] dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">User Level</th>
                  <th className="py-3 px-4">Google Authenticator</th>
                  <th className="py-3 px-4">Last Sign-In</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dee2e6] dark:divide-slate-800 text-xs">
                {filteredUsers.map((u) => {
                  const isUpdating = updatingUid === u.uid;
                  const canEditRole =
                    !u.isSuperAdminProtected &&
                    (currentUser.role === 'super_admin' ||
                      (u.role !== 'super_admin' && u.role !== 'admin'));
                  const canResetTotp =
                    u.totpEnabled &&
                    (currentUser.role === 'super_admin' ||
                      (u.role !== 'super_admin' && u.role !== 'admin') ||
                      u.uid === currentUser.uid);

                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {u.displayName || u.username}
                          </span>
                          {u.isSuperAdminProtected && (
                            <Crown
                              className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0"
                              aria-label="Primary Super Admin"
                            />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {u.email} · @{u.username}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <select
                          aria-label={`User level for ${u.email}`}
                          disabled={!canEditRole || isUpdating}
                          value={u.role}
                          onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 disabled:opacity-60"
                        >
                          {ROLE_OPTIONS.map((opt) => (
                            <option
                              key={opt.value}
                              value={opt.value}
                              disabled={
                                currentUser.role !== 'super_admin' &&
                                (opt.value === 'super_admin' || opt.value === 'admin')
                              }
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-4">
                        {u.totpEnabled ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 font-medium">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Enabled</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">Not set up</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : '—'}
                      </td>

                      <td className="py-3 px-4 text-right">
                        {u.totpEnabled && (
                          <button
                            type="button"
                            disabled={!canResetTotp || isUpdating}
                            onClick={() => void handleResetUserTotp(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                          >
                            <ShieldOff className="w-3 h-3" />
                            <span>Reset 2FA</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {filteredUsers.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No user accounts match your search filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'logs' && (
        <AdminLogsPanel
          data={logsData}
          users={users}
          loading={logsLoading}
          error={logsError}
          onRefresh={() => void refreshLogs()}
        />
      )}
    </div>
  );
};
