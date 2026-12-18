import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  ImageDown,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  User,
  UserPlus,
} from 'lucide-react';
import {
  validateEmailForRegistration,
  type LoginPayload,
  type PendingTwoFactorChallenge,
  type RegisterPayload,
} from '../services/suiteApiService';
import type { EmailValidationResult, PublicAppConfig } from '../types/suite';
import { UratexBrandMark } from './UratexBrandMark';

interface AuthGateProps {
  signingIn: boolean;
  authError: string | null;
  pendingChallenge: PendingTwoFactorChallenge | null;
  publicConfig: PublicAppConfig;
  onSignIn: (payload: LoginPayload) => Promise<void>;
  onVerifyTwoFactor: (code: string) => Promise<void>;
  onCancelTwoFactor: () => void;
  onRegister: (payload: RegisterPayload) => Promise<void>;
  onClearError: () => void;
}

const SUITE_TOOLS_PREVIEW = [
  {
    icon: QrCode,
    label: 'QR Code Generator',
    detail: 'Branded Uratex PNG & vector SVG codes',
  },
  {
    icon: Link2,
    label: 'URL Shortener',
    detail: 'YOURLS (utx.ph) short links & UTM builder',
  },
  {
    icon: Mail,
    label: 'Email Signature',
    detail: 'Standardized Gmail & Outlook templates',
  },
  {
    icon: ImageDown,
    label: 'Uratex Logo Kit',
    detail: '1:1 brand-compliant asset exports',
  },
];

export const AuthGate: React.FC<AuthGateProps> = ({
  signingIn,
  authError,
  pendingChallenge,
  publicConfig,
  onSignIn,
  onVerifyTwoFactor,
  onCancelTwoFactor,
  onRegister,
  onClearError,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [localError, setLocalError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Sign-In state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);

  // Registration state
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailCheckLoading, setEmailCheckLoading] = useState(false);
  const [emailValidation, setEmailValidation] = useState<EmailValidationResult | null>(null);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setLocalError(null);
    setShowPassword(false);
    setEmailValidation(null);
    onClearError();
  };

  const handleValidateEmail = async (rawValue = email): Promise<EmailValidationResult | null> => {
    const clean = rawValue.trim().toLowerCase();
    if (!clean) {
      setEmailValidation(null);
      return null;
    }

    setEmailCheckLoading(true);
    try {
      const result = await validateEmailForRegistration(clean);
      setEmailValidation(result);
      return result;
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to validate email right now.');
      return null;
    } finally {
      setEmailCheckLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier) {
      setLocalError('Enter your username or email address.');
      return;
    }
    if (!loginPassword) {
      setLocalError('Enter your password.');
      return;
    }

    await onSignIn({
      identifier: cleanIdentifier,
      password: loginPassword,
    });
  };

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const cleaned = totpCode.trim();
    if (!cleaned) {
      setLocalError(
        useBackupCode
          ? 'Enter one of your 8-character backup recovery codes.'
          : 'Enter the 6-digit code from Google Authenticator.'
      );
      return;
    }

    await onVerifyTwoFactor(cleaned);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      setLocalError(
        'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }
    if (!cleanEmail.endsWith('@uratex.com.ph')) {
      setLocalError('Only official @uratex.com.ph email addresses are allowed to create an account.');
      return;
    }
    if (registerPassword.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    if (registerPassword !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    const check = await handleValidateEmail(cleanEmail);
    if (check && !check.ok) {
      setLocalError(check.message);
      return;
    }

    await onRegister({
      username: cleanUsername,
      email: cleanEmail,
      displayName: displayName.trim() || undefined,
      password: registerPassword,
    });
  };

  const activeError = localError || authError;

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-[#f4f6f9] dark:bg-[#0d1117] px-4 py-10">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-xl overflow-hidden shadow-lg">
        {/* Left Brand Panel (AdminLTE Dark Navy Accent) */}
        <div className="lg:col-span-6 bg-[#212529] text-slate-100 p-8 sm:p-10 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r border-slate-800">
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <UratexBrandMark className="w-12 h-12 shrink-0" />
              <div>
                <div className="font-display font-bold text-xl tracking-tight text-white">
                  {publicConfig.portalName || 'UratexHub'}
                </div>
                <div className="text-xs text-slate-400">
                  {publicConfig.portalSubtitle || 'Employee Productivity Portal'}
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed pt-2">
              Centralized brand, communication, and link management workspace restricted to
              verified <span className="text-white font-medium">@uratex.com.ph</span> employees.
            </p>
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Included Utilities
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
              {SUITE_TOOLS_PREVIEW.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 p-2.5 rounded-lg bg-white/5 border border-white/10"
                  >
                    <div className="w-8 h-8 rounded-md bg-[#0054A6] text-white flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-2 border-t border-white/10">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Protected with @uratex.com.ph verification &amp; Google Authenticator 2FA
            </span>
          </div>
        </div>

        {/* Right Sign-In / 2FA / Create Account Panel */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto space-y-5">
            {publicConfig.maintenanceNotice && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{publicConfig.maintenanceNotice}</span>
              </div>
            )}

            {pendingChallenge ? (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0054A6] dark:text-blue-400">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Google Authenticator Verification</span>
                  </div>
                  <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                    Two-Step Verification
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Signing in as{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {pendingChallenge.userPreview.email}
                    </span>
                    . Open Google Authenticator to enter your code.
                  </p>
                </div>

                {activeError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{activeError}</span>
                  </div>
                )}

                <form onSubmit={handleTotpSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="totp-login-code"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {useBackupCode ? '8-Character Backup Code' : '6-Digit Authenticator Code'}
                    </label>
                    <input
                      id="totp-login-code"
                      type="text"
                      inputMode={useBackupCode ? 'text' : 'numeric'}
                      autoComplete="one-time-code"
                      autoFocus
                      required
                      maxLength={useBackupCode ? 12 : 8}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder={useBackupCode ? 'XXXX-XXXX' : '123456'}
                      className="w-full px-3.5 py-2.5 text-center text-lg font-mono tracking-[0.25em] rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={signingIn}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white shadow-xs transition-colors disabled:opacity-60"
                  >
                    {signingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Verify &amp; Sign In</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setUseBackupCode((prev) => !prev);
                        setTotpCode('');
                        setLocalError(null);
                        onClearError();
                      }}
                      className="text-[#0054A6] dark:text-blue-400 hover:underline font-medium"
                    >
                      {useBackupCode ? 'Use 6-digit app code' : 'Use backup recovery code'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTotpCode('');
                        setUseBackupCode(false);
                        setLocalError(null);
                        onCancelTwoFactor();
                      }}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0054A6] dark:text-blue-400">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Corporate Employee Access</span>
                  </div>
                  <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                    {mode === 'login' ? 'Sign in to UratexHub' : 'Create UratexHub Account'}
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {mode === 'login'
                      ? 'Enter your username or @uratex.com.ph email and password.'
                      : 'Restricted to valid @uratex.com.ph corporate email addresses.'}
                  </p>
                </div>

                {/* Mode Switcher */}
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-[#dee2e6] dark:border-slate-700"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => switchMode('login')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                      mode === 'login'
                        ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-white border border-slate-200/80 dark:border-slate-700 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'register'}
                    onClick={() => switchMode('register')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${
                      mode === 'register'
                        ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-white border border-slate-200/80 dark:border-slate-700 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Create Account</span>
                  </button>
                </div>

                {activeError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{activeError}</span>
                  </div>
                )}

                {mode === 'login' ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="login-identifier"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Username or Email
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-identifier"
                          type="text"
                          autoComplete="username"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="username or name@uratex.com.ph"
                          className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full pl-9 pr-10 py-2.5 text-sm rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={signingIn}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white shadow-xs transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0054A6]"
                    >
                      {signingIn ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Signing in...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4" />
                          <span>Sign In</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : !publicConfig.allowRegistration ? (
                  <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-200 space-y-2">
                    <div className="font-semibold flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>Registration Temporarily Paused</span>
                    </div>
                    <p className="leading-relaxed">
                      New employee self-registration is currently disabled by an administrator.
                      Please contact your UratexHub administrator for access.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="register-username"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Username <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="register-username"
                          type="text"
                          autoComplete="username"
                          required
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="jenor.ricafort"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="register-display-name"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Full Name
                        </label>
                        <input
                          id="register-display-name"
                          type="text"
                          autoComplete="name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Jenor Ricafort"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="register-email"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Corporate Email (@uratex.com.ph) <span className="text-red-500">*</span>
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <input
                          id="register-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setEmailValidation(null);
                          }}
                          onBlur={() => {
                            if (email.includes('@')) void handleValidateEmail(email);
                          }}
                          placeholder="name@uratex.com.ph"
                          className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleValidateEmail(email)}
                          disabled={emailCheckLoading || !email.trim()}
                          className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          {emailCheckLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            'Verify Email'
                          )}
                        </button>
                      </div>

                      {emailValidation && (
                        <div
                          className={`mt-1.5 text-[11px] flex items-start gap-1.5 ${
                            emailValidation.ok
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {emailValidation.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <span>{emailValidation.message}</span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="register-password"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Password <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            id="register-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={8}
                            value={registerPassword}
                            onChange={(e) => setRegisterPassword(e.target.value)}
                            placeholder="Min 8 chars"
                            className="w-full pl-3 pr-9 py-2 text-sm rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            {showPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="register-confirm-password"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Confirm Password <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="register-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={signingIn}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white shadow-xs transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0054A6]"
                    >
                      {signingIn ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Creating account...</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" />
                          <span>Create Account</span>
                        </>
                      )}
                    </button>
                  </form>
                )}

                <div className="pt-3 border-t border-[#dee2e6] dark:border-slate-800 text-center text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {mode === 'login' ? (
                    <span>
                      Sign in with your UratexHub username or @uratex.com.ph email.
                    </span>
                  ) : (
                    <span>
                      Only verified @uratex.com.ph emails with active mail exchange records can register.
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
