import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';
import {
  beginTotpSetup,
  confirmTotpSetup,
  disableTotp,
  type AuthUser,
} from '../services/suiteApiService';
import type { TotpPolicy, UserRole } from '../types/suite';

interface TotpEnrollmentCardProps {
  user: AuthUser;
  totpPolicy: TotpPolicy;
  onUserUpdated: (nextUser: AuthUser) => void;
  mandatoryNotice?: boolean;
}

const ROLE_LABELS: Record<UserRole, { label: string; badgeClass: string }> = {
  super_admin: {
    label: 'Super Admin',
    badgeClass:
      'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  },
  admin: {
    label: 'Admin',
    badgeClass:
      'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  },
  manager: {
    label: 'Manager',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  employee: {
    label: 'Employee',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export const TotpEnrollmentCard: React.FC<TotpEnrollmentCardProps> = ({
  user,
  totpPolicy,
  onUserUpdated,
  mandatoryNotice = false,
}) => {
  const [setupData, setSetupData] = useState<{
    secret: string;
    otpauthUri: string;
    accountName: string;
    qrDataUrl: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [showDisableForm, setShowDisableForm] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const policyMandates2fa =
    totpPolicy === 'all_required' ||
    (totpPolicy === 'admins_required' &&
      (user.role === 'super_admin' || user.role === 'admin'));

  const roleMeta = ROLE_LABELS[user.role] || ROLE_LABELS.employee;

  useEffect(() => {
    setErrorMsg(null);
  }, [user.totpEnabled]);

  const handleStartSetup = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBackupCodes(null);
    setLoading(true);
    try {
      const setup = await beginTotpSetup();
      const qrDataUrl = await QRCode.toDataURL(setup.otpauthUri, {
        width: 220,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setSetupData({ ...setup, qrDataUrl });
      setVerifyCode('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to initialize Google Authenticator setup.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!verifyCode.trim()) {
      setErrorMsg('Enter the 6-digit code shown in Google Authenticator.');
      return;
    }

    setLoading(true);
    try {
      const result = await confirmTotpSetup(verifyCode.trim());
      setSetupData(null);
      setVerifyCode('');
      setBackupCodes(result.backupCodes);
      setStatusMsg('Google Authenticator two-factor authentication is now enabled.');
      onUserUpdated(result.user);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Invalid 6-digit verification code. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDisableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!disablePassword) {
      setErrorMsg('Enter your password to disable Google Authenticator.');
      return;
    }
    if (!disableCode.trim()) {
      setErrorMsg('Enter a 6-digit Google Authenticator code or backup code.');
      return;
    }

    setLoading(true);
    try {
      const res = await disableTotp(disablePassword, disableCode.trim());
      setShowDisableForm(false);
      setDisablePassword('');
      setDisableCode('');
      setBackupCodes(null);
      setStatusMsg('Google Authenticator two-factor authentication has been disabled.');
      onUserUpdated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to disable Google Authenticator.');
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (text: string, which: 'secret' | 'backup') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'secret') {
        setCopiedSecret(true);
        window.setTimeout(() => setCopiedSecret(false), 2000);
      } else {
        setCopiedBackup(true);
        window.setTimeout(() => setCopiedBackup(false), 2000);
      }
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#dee2e6] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[#0054A6] dark:text-blue-400" />
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            3. Security, User Level &amp; Google Authenticator (2FA)
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-0.5 text-[11px] font-semibold rounded border ${roleMeta.badgeClass}`}
          >
            {roleMeta.label}
          </span>
          <span
            className={`px-2.5 py-0.5 text-[11px] font-semibold rounded border ${
              user.totpEnabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
            }`}
          >
            {user.totpEnabled ? '2FA Enabled' : '2FA Off'}
          </span>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {mandatoryNotice && (
          <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Google Authenticator Setup Required</div>
              <p className="mt-0.5">
                Your organization security policy requires Google Authenticator 2FA for your{' '}
                <strong>{roleMeta.label}</strong> account before accessing UratexHub tools.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {backupCodes && backupCodes.length > 0 && (
          <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0054A6] dark:text-blue-300">
                <KeyRound className="w-4 h-4" />
                <span>One-Time Backup Recovery Codes (Save Now)</span>
              </div>
              <button
                type="button"
                onClick={() => void copyText(backupCodes.join('\n'), 'backup')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 text-[#0054A6] dark:text-blue-300 hover:bg-blue-50"
              >
                {copiedBackup ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedBackup ? 'Copied' : 'Copy All Codes'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Store these codes safely. Each code can be used once if you lose access to Google Authenticator. They will not be shown again.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {backupCodes.map((code) => (
                <code
                  key={code}
                  className="px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 text-center text-xs font-mono font-semibold text-slate-800 dark:text-slate-100"
                >
                  {code}
                </code>
              ))}
            </div>
          </div>
        )}

        {setupData ? (
          <div className="p-4 rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-4 flex flex-col items-center">
                <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <img
                    src={setupData.qrDataUrl}
                    alt="Google Authenticator QR Code"
                    className="w-44 h-44"
                  />
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 text-center">
                  Scan with Google Authenticator
                </span>
              </div>

              <div className="md:col-span-8 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Step 1: Add account to Google Authenticator
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Open Google Authenticator, tap <strong>+</strong>, and scan the QR code or enter this setup key manually:
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <code
                    data-testid="totp-setup-secret"
                    className="flex-1 px-3 py-2 rounded bg-white dark:bg-slate-900 border border-[#dee2e6] dark:border-slate-700 text-xs font-mono font-semibold tracking-wider text-slate-800 dark:text-slate-100 break-all"
                  >
                    {setupData.secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText(setupData.secret, 'secret')}
                    className="px-3 py-2 text-xs font-medium rounded border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap inline-flex items-center gap-1.5"
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSecret ? 'Copied' : 'Copy Key'}</span>
                  </button>
                </div>

                <form onSubmit={handleConfirmSetup} className="space-y-2.5 pt-1">
                  <label
                    htmlFor="totp-enroll-code"
                    className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    Step 2: Enter the 6-digit code to activate
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="totp-enroll-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="123456"
                      className="w-40 px-3 py-2 text-center font-mono text-sm tracking-[0.2em] rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors disabled:opacity-60"
                    >
                      {loading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      <span>Verify &amp; Activate 2FA</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSetupData(null);
                        setVerifyCode('');
                        setErrorMsg(null);
                      }}
                      className="px-3 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        ) : !user.totpEnabled ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Protect your UratexHub account with Google Authenticator
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Require a rotating 6-digit verification code from Google Authenticator whenever you sign in with your password.
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleStartSetup()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] hover:bg-[#004488] text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Smartphone className="w-3.5 h-3.5" />
              )}
              <span>Set Up Google Authenticator</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Google Authenticator is active on this account</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {policyMandates2fa
                    ? 'Required by current organization policy.'
                    : 'A 6-digit code is required after entering your password.'}
                </p>
              </div>

              {!policyMandates2fa && !showDisableForm && (
                <button
                  type="button"
                  onClick={() => {
                    setShowDisableForm(true);
                    setErrorMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldOff className="w-3.5 h-3.5" />
                  <span>Disable 2FA</span>
                </button>
              )}
            </div>

            {showDisableForm && !policyMandates2fa && (
              <form
                onSubmit={handleDisableTotp}
                className="p-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 space-y-3"
              >
                <div className="text-xs font-semibold text-red-700 dark:text-red-300">
                  Confirm Disabling Google Authenticator
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="disable-totp-password"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Current Password
                    </label>
                    <input
                      id="disable-totp-password"
                      type="password"
                      required
                      value={disablePassword}
                      onChange={(e) => setDisablePassword(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="disable-totp-code"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      6-Digit Authenticator Code
                    </label>
                    <input
                      id="disable-totp-code"
                      type="text"
                      required
                      value={disableCode}
                      onChange={(e) => setDisableCode(e.target.value)}
                      placeholder="123456 or backup code"
                      className="w-full px-3 py-2 text-xs font-mono rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-red-600 hover:bg-red-700 text-white disabled:opacity-60"
                  >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Confirm Disable</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDisableForm(false);
                      setDisablePassword('');
                      setDisableCode('');
                      setErrorMsg(null);
                    }}
                    className="px-3 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
