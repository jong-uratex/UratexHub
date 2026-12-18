/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { ExternalLink, ArrowLeft, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { AdminLayout } from './components/AdminLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { TotpEnrollmentCard } from './components/TotpEnrollmentCard';
import { UratexBrandMark } from './components/UratexBrandMark';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { OverviewView } from './views/OverviewView';
import { ProfileView } from './views/ProfileView';
import { DigitalCardView } from './views/DigitalCardView';
import { PublicCardPage } from './views/PublicCardPage';
import { QrGeneratorView } from './views/QrGeneratorView';
import { UrlShortenerView } from './views/UrlShortenerView';
import { EmailSignatureView } from './views/EmailSignatureView';
import { LogoDownloaderView } from './views/LogoDownloaderView';
import { AdminSettingsView } from './views/AdminSettingsView';
import {
  ActivityEntry,
  EmployeeProfile,
  QrScanEvent,
  SavedQrItem,
  ShortenedLinkItem,
  ShortLinkClickEvent,
  SignatureProfile,
  SuiteMetrics,
  ToolId,
} from './types/suite';
import {
  COMPANY_ENTITIES,
  DEFAULT_CARD_BANNER_URL,
  OFFICE_ADDRESSES,
} from './constants/uratexDirectory';
import {
  DEFAULT_SIGNATURE_PROFILE,
  decodePortableUrl,
  loadThemePreference,
  saveThemePreference,
} from './utils/storage';
import { resolveClickContext, resolveQrScanContext } from './utils/linkAnalytics';
import {
  addActivityDoc,
  createShortLinkApi,
  type CreateShortLinkPayload,
  type CreateShortLinkResponse,
  deleteQrPresetDoc,
  deleteShortLinkDoc,
  fetchQrScanEvents,
  fetchShortLinkAnalytics,
  incrementMetricDoc,
  linkQrPresetShortUrlDoc,
  loadUserSuiteWorkspace,
  recordQrScanEventDoc,
  recordShortLinkClickEventDoc,
  saveEmployeeProfileAndCard,
  saveQrPresetDoc,
  saveSignatureProfileDoc,
  SlugConflictError,
  UnauthorizedSessionError,
} from './services/suiteApiService';

const EMPTY_METRICS: SuiteMetrics = {
  qrGenerated: 0,
  linksShortened: 0,
  signaturesCreated: 0,
  logosDownloaded: 0,
};

const EMPTY_EMPLOYEE_PROFILE: EmployeeProfile = {
  fullName: '',
  jobTitle: '',
  department: '',
  company: COMPANY_ENTITIES[0],
  officeLocation: OFFICE_ADDRESSES[0].value,
  email: '',
  mobilePhone: '',
  workPhone: '',
  website: 'https://www.uratex.com.ph',
  bio: '',
  linkedinUrl: '',
  facebookUrl: '',
  viberNumber: '',
  whatsappNumber: '',
  avatarUrl: '',
  bannerUrl: DEFAULT_CARD_BANNER_URL,
  bannerPosition: '50% 50%',
  bannerAnimation: 'slice-kenburns',
  cardSlug: 'uratex-employee',
  cardTheme: 'classic-blue',
  accentColor: '#0054A6',
  cardPublished: true,
};

function SuiteAppContent() {
  const {
    user,
    signingIn,
    authError,
    pendingChallenge,
    publicConfig,
    refreshPublicConfig,
    signInWithPassword,
    verifyTwoFactorCode,
    cancelTwoFactorChallenge,
    registerWithPassword,
    updateAuthUser,
    signOut,
    clearAuthError,
  } = useAuth();

  const [activeTool, setActiveTool] = useState<ToolId>('overview');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [metrics, setMetrics] = useState<SuiteMetrics>(EMPTY_METRICS);
  const [qrHistory, setQrHistory] = useState<SavedQrItem[]>([]);
  const [shortLinks, setShortLinks] = useState<ShortenedLinkItem[]>([]);
  const [signatureProfile, setSignatureProfile] = useState<SignatureProfile>(
    DEFAULT_SIGNATURE_PROFILE
  );
  const [employeeProfile, setEmployeeProfile] =
    useState<EmployeeProfile>(EMPTY_EMPLOYEE_PROFILE);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [qrPrefillUrl, setQrPrefillUrl] = useState<string | undefined>(undefined);
  const [shortenerPrefill, setShortenerPrefill] = useState<
    { url: string; title: string } | undefined
  >(undefined);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Check if opened via Portable Uratex Short Link (?u=<encoded>)
  const [portableRedirectTarget, setPortableRedirectTarget] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('u');
    if (!encoded) return null;
    return decodePortableUrl(encoded);
  });

  // Check if opened via Digital Business Card share link (?card=<slug>)
  const [publicCardSlug, setPublicCardSlug] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const cardParam = params.get('card');
    return cardParam ? cardParam.trim() : null;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    if (!portableRedirectTarget) return;
    const timer = window.setTimeout(() => {
      window.location.replace(portableRedirectTarget);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [portableRedirectTarget]);

  useEffect(() => {
    if (publicCardSlug || portableRedirectTarget) return;
    if (!user) {
      setWorkspaceReady(false);
      setActiveTool('overview');
      setMetrics(EMPTY_METRICS);
      setQrHistory([]);
      setShortLinks([]);
      setSignatureProfile(DEFAULT_SIGNATURE_PROFILE);
      setEmployeeProfile(EMPTY_EMPLOYEE_PROFILE);
      setActivity([]);
      return;
    }

    let cancelled = false;
    setWorkspaceReady(false);

    loadUserSuiteWorkspace()
      .then((data) => {
        if (cancelled) return;
        setMetrics(data.metrics);
        setQrHistory(data.qrHistory);
        setShortLinks(data.shortLinks);
        setSignatureProfile(data.signatureProfile);
        setEmployeeProfile(data.employeeProfile);
        setActivity(data.activity);
        setWorkspaceReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled || err instanceof UnauthorizedSessionError) return;
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      });

    return () => {
      cancelled = true;
    };
  }, [user, publicCardSlug, portableRedirectTarget]);

  if (fatalError) {
    throw fatalError;
  }

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const reportAsyncError = (err: unknown) => {
    if (err instanceof UnauthorizedSessionError) return;
    setFatalError(err instanceof Error ? err : new Error(String(err)));
  };

  const recordToolActivity = (
    tool: Exclude<ToolId, 'overview' | 'admin'>,
    metricKey: keyof SuiteMetrics | null,
    action: string,
    detail: string
  ) => {
    if (!user) return;
    if (metricKey) {
      setMetrics((prev) => ({ ...prev, [metricKey]: prev[metricKey] + 1 }));
      void incrementMetricDoc(metricKey).catch(reportAsyncError);
    }
    void addActivityDoc({ tool, action, detail })
      .then((savedEntry) => {
        setActivity((prev) => [savedEntry, ...prev].slice(0, 20));
      })
      .catch(reportAsyncError);
  };

  const handleSaveEmployeeProfile = async (
    nextProfile: EmployeeProfile
  ): Promise<EmployeeProfile> => {
    if (!user) throw new Error('Please sign in first.');
    try {
      const saved = await saveEmployeeProfileAndCard(nextProfile);
      setEmployeeProfile(saved);

      const syncedSignature: SignatureProfile = {
        fullName: saved.fullName,
        jobTitle: saved.jobTitle,
        department: saved.department,
        contactNumber: saved.mobilePhone || saved.workPhone,
        email: saved.email,
        company: saved.company,
        address: saved.officeLocation,
      };
      setSignatureProfile(syncedSignature);
      void saveSignatureProfileDoc(syncedSignature).catch(reportAsyncError);

      recordToolActivity(
        'profile',
        null,
        `Updated Profile (${saved.fullName || 'Employee'})`,
        saved.cardPublished ? `Card live: ?card=${saved.cardSlug}` : 'Saved as draft'
      );
      return saved;
    } catch (err) {
      if (err instanceof SlugConflictError || err instanceof UnauthorizedSessionError) {
        throw err;
      }
      reportAsyncError(err);
      throw err;
    }
  };

  const handleSaveQrHistory = (item: SavedQrItem) => {
    if (!user) return;
    void saveQrPresetDoc(item)
      .then((saved) => {
        setQrHistory((prev) => [saved, ...prev.filter((q) => q.id !== saved.id)].slice(0, 25));
      })
      .catch(reportAsyncError);
    void addActivityDoc({
      tool: 'qr',
      action: `Saved QR Preset: ${item.label}`,
      detail: item.type.toUpperCase(),
    })
      .then((savedEntry) => {
        setActivity((prev) => [savedEntry, ...prev].slice(0, 20));
      })
      .catch(reportAsyncError);
  };

  const handleDeleteQrHistory = (id: string) => {
    if (!user) return;
    setQrHistory((prev) => prev.filter((q) => q.id !== id));
    void deleteQrPresetDoc(id).catch(reportAsyncError);
  };

  const handleCreateShortLink = async (
    payload: CreateShortLinkPayload
  ): Promise<CreateShortLinkResponse> => {
    if (!user) throw new Error('Please sign in first.');
    const result = await createShortLinkApi(payload);
    setShortLinks((prev) => [result.link, ...prev.filter((l) => l.id !== result.link.id)]);
    if (!result.alreadyExisted) {
      recordToolActivity(
        'shortener',
        'linksShortened',
        `Shortened ${result.link.title}`,
        result.link.shortUrl
      );
    }
    return result;
  };

  const handleDeleteShortLink = (id: string) => {
    if (!user) return;
    setShortLinks((prev) => prev.filter((l) => l.id !== id));
    void deleteShortLinkDoc(id).catch(reportAsyncError);
  };

  const handleIncrementLinkClick = async (id: string): Promise<ShortLinkClickEvent | null> => {
    if (!user) return null;
    const targetLink = shortLinks.find((l) => l.id === id);
    setShortLinks((prev) =>
      prev.map((l) => (l.id === id ? { ...l, clicks: l.clicks + 1 } : l))
    );
    try {
      const context = await resolveClickContext(targetLink);
      return await recordShortLinkClickEventDoc(id, context);
    } catch (err) {
      reportAsyncError(err);
      return null;
    }
  };

  const handleFetchLinkAnalytics = async (linkId: string): Promise<ShortLinkClickEvent[]> => {
    if (!user) return [];
    const { events, totalClicks } = await fetchShortLinkAnalytics(linkId);
    if (typeof totalClicks === 'number') {
      setShortLinks((prev) =>
        prev.map((item) =>
          item.id === linkId && totalClicks > item.clicks
            ? { ...item, clicks: totalClicks }
            : item
        )
      );
    }
    return events;
  };

  const handleFetchQrScans = async (presetId: string): Promise<QrScanEvent[]> => {
    if (!user) return [];
    return fetchQrScanEvents(presetId);
  };

  const handleRecordQrScan = async (
    preset: SavedQrItem,
    channel?: string
  ): Promise<QrScanEvent | null> => {
    if (!user) return null;
    setQrHistory((prev) =>
      prev.map((q) => (q.id === preset.id ? { ...q, scans: (q.scans || 0) + 1 } : q))
    );
    try {
      const context = await resolveQrScanContext(preset, channel);
      return await recordQrScanEventDoc(preset.id, context);
    } catch (err) {
      reportAsyncError(err);
      return null;
    }
  };

  const handleLinkQrShortUrl = async (
    presetId: string,
    shortUrl: string,
    shortLinkId?: string
  ): Promise<void> => {
    if (!user) return;
    setQrHistory((prev) =>
      prev.map((q) =>
        q.id === presetId ? { ...q, shortUrl, shortLinkId: shortLinkId ?? q.shortLinkId } : q
      )
    );
    try {
      await linkQrPresetShortUrlDoc(presetId, shortUrl, shortLinkId);
    } catch (err) {
      reportAsyncError(err);
    }
  };

  const handleGenerateQrForUrl = (url: string) => {
    setQrPrefillUrl(url);
    setActiveTool('qr');
  };

  const handleShortenCardUrl = (url: string) => {
    setShortenerPrefill({
      url,
      title: `${employeeProfile.fullName || 'Employee'} Digital Card`,
    });
    setActiveTool('shortener');
  };

  const handleSaveSignatureProfile = (nextProfile: SignatureProfile) => {
    if (!user) return;
    setSignatureProfile(nextProfile);
    void saveSignatureProfileDoc(nextProfile).catch(reportAsyncError);
  };

  if (portableRedirectTarget) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f6f9] dark:bg-[#0d1117] p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#161b22] border border-[#dee2e6] dark:border-slate-800 rounded-lg p-6 text-center space-y-4">
          <div className="flex justify-center">
            <UratexBrandMark className="w-12 h-12" />
          </div>
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              Redirecting via UratexHub
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-all font-mono">
              {portableRedirectTarget}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <a
              href={portableRedirectTarget}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0054A6] text-white hover:bg-[#004488]"
            >
              <span>Continue Now</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => {
                window.history.replaceState({}, '', window.location.pathname);
                setPortableRedirectTarget(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Open UratexHub</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (publicCardSlug) {
    return (
      <PublicCardPage
        cardSlug={publicCardSlug}
        onOpenSuite={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setPublicCardSlug(null);
        }}
      />
    );
  }

  if (!user) {
    return (
      <AuthGate
        signingIn={signingIn}
        authError={authError}
        pendingChallenge={pendingChallenge}
        publicConfig={publicConfig}
        onSignIn={signInWithPassword}
        onVerifyTwoFactor={verifyTwoFactorCode}
        onCancelTwoFactor={cancelTwoFactorChallenge}
        onRegister={registerWithPassword}
        onClearError={clearAuthError}
      />
    );
  }

  if (user.needsTotpSetup) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] dark:bg-[#0d1117] px-4 py-10 flex flex-col items-center justify-center">
        <div className="max-w-2xl w-full space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <UratexBrandMark className="w-10 h-10 shrink-0" />
              <div>
                <div className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {publicConfig.portalName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Signed in as {user.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#dee2e6] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          <TotpEnrollmentCard
            user={user}
            totpPolicy={publicConfig.totpPolicy}
            onUserUpdated={updateAuthUser}
            mandatoryNotice
          />
        </div>
      </div>
    );
  }

  if (!workspaceReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f4f6f9] dark:bg-[#0d1117] gap-3 p-6">
        <UratexBrandMark className="w-12 h-12" />
        <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#0054A6] dark:text-blue-400" />
          <span>Loading your UratexHub workspace...</span>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === 'super_admin' || user.role === 'admin';
  const effectiveTool: ToolId = activeTool === 'admin' && !isAdmin ? 'overview' : activeTool;

  return (
    <AdminLayout
      activeTool={effectiveTool}
      onSelectTool={setActiveTool}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      portalName={publicConfig.portalName}
      user={{
        displayName: employeeProfile.fullName || user.displayName,
        email: employeeProfile.email || user.email || `@${user.username}`,
        photoURL: employeeProfile.avatarUrl || user.photoURL,
        role: user.role,
      }}
      onSignOut={signOut}
    >
      {publicConfig.maintenanceNotice && (
        <div className="mb-5 p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{publicConfig.maintenanceNotice}</span>
        </div>
      )}

      {effectiveTool === 'overview' && (
        <OverviewView
          metrics={metrics}
          shortLinks={shortLinks}
          activity={activity}
          employeeProfile={employeeProfile}
          onSelectTool={setActiveTool}
          onDeleteShortLink={handleDeleteShortLink}
          onIncrementLinkClick={handleIncrementLinkClick}
        />
      )}

      {effectiveTool === 'profile' && (
        <ProfileView
          profile={employeeProfile}
          onSaveProfile={handleSaveEmployeeProfile}
          authUser={user}
          totpPolicy={publicConfig.totpPolicy}
          onAuthUserUpdated={updateAuthUser}
        />
      )}

      {effectiveTool === 'card' && (
        <DigitalCardView
          profile={employeeProfile}
          onEditProfile={() => setActiveTool('profile')}
          onUpdateProfile={handleSaveEmployeeProfile}
          onShortenCardUrl={handleShortenCardUrl}
          onExported={(action, detail) =>
            recordToolActivity('card', null, action, detail)
          }
        />
      )}

      {effectiveTool === 'qr' && (
        <QrGeneratorView
          initialUrl={qrPrefillUrl}
          employeeProfile={employeeProfile}
          history={qrHistory}
          shortLinks={shortLinks}
          onSaveHistory={handleSaveQrHistory}
          onDeleteHistory={handleDeleteQrHistory}
          onCreateShortLink={handleCreateShortLink}
          onFetchQrScans={handleFetchQrScans}
          onFetchLinkEvents={handleFetchLinkAnalytics}
          onRecordQrScan={handleRecordQrScan}
          onLinkQrShortUrl={handleLinkQrShortUrl}
          onShortenUrl={(url, title) => {
            setShortenerPrefill({
              url,
              title: title?.trim() || 'UTM Campaign Link',
            });
            setActiveTool('shortener');
          }}
          onExported={(action, detail) =>
            recordToolActivity('qr', 'qrGenerated', action, detail)
          }
        />
      )}

      {effectiveTool === 'shortener' && (
        <UrlShortenerView
          initialUrl={shortenerPrefill?.url}
          initialTitle={shortenerPrefill?.title}
          defaultProvider={publicConfig.urlShortenerProviderDefault}
          links={shortLinks}
          onCreateShortLink={handleCreateShortLink}
          onDeleteLink={handleDeleteShortLink}
          onIncrementClick={handleIncrementLinkClick}
          onFetchLinkEvents={handleFetchLinkAnalytics}
          onGenerateQrForUrl={handleGenerateQrForUrl}
        />
      )}

      {effectiveTool === 'signature' && (
        <EmailSignatureView
          profile={signatureProfile}
          canViewAnalytics={
            user.role === 'super_admin' || user.role === 'admin' || user.role === 'manager'
          }
          onSaveProfile={handleSaveSignatureProfile}
          onExported={(action, detail) =>
            recordToolActivity('signature', 'signaturesCreated', action, detail)
          }
        />
      )}

      {effectiveTool === 'logos' && (
        <LogoDownloaderView
          onExported={(action, detail) =>
            recordToolActivity('logos', 'logosDownloaded', action, detail)
          }
        />
      )}

      {effectiveTool === 'admin' && isAdmin && (
        <AdminSettingsView
          currentUser={user}
          onSettingsSaved={refreshPublicConfig}
        />
      )}
    </AdminLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SuiteAppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
