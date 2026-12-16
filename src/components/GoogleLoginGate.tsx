import React from 'react';
import {
  AlertCircle,
  ImageDown,
  Link2,
  Loader2,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { UratexBrandMark } from './UratexBrandMark';

interface GoogleLoginGateProps {
  signingIn: boolean;
  authError: string | null;
  googleClientConfigured: boolean;
  onSignIn: () => void;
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
    detail: 'Self-hosted /s/ short links & UTM builder',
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

export const GoogleLoginGate: React.FC<GoogleLoginGateProps> = ({
  signingIn,
  authError,
  googleClientConfigured,
  onSignIn,
}) => {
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
                  UratexHub
                </div>
                <div className="text-xs text-slate-400">
                  Employee Productivity Portal
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed pt-2">
              Centralized brand, communication, and link management workspace for Uratex employees.
              Your presets, shortened links, and email signatures stay synced to your Google account.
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
            <span>Protected by Google Single Sign-On (SSO)</span>
          </div>
        </div>

        {/* Right Sign-In Action Panel */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0054A6] dark:text-blue-400">
                <Lock className="w-3.5 h-3.5" />
                <span>Employee Sign-In Required</span>
              </div>
              <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Sign in to UratexHub
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Authenticate with your Google account to unlock the Uratex productivity workspace.
              </p>
            </div>

            {!googleClientConfigured && !authError && (
              <div
                role="status"
                className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Set <span className="font-mono font-semibold">VITE_GOOGLE_CLIENT_ID</span> (or{' '}
                  <span className="font-mono font-semibold">GOOGLE_CLIENT_ID</span>) in your environment
                  variables to enable Google Sign-In.
                </span>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold rounded-lg border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white shadow-xs transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0054A6]"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin text-[#0054A6] dark:text-blue-400" />
                  <span>Signing in with Google...</span>
                </>
              ) : (
                <>
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Sign in with Google</span>
                </>
              )}
            </button>

            <div className="pt-4 border-t border-[#dee2e6] dark:border-slate-800 text-center text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Sign in with your Google Workspace or authorized Google account to open UratexHub.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
