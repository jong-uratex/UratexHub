import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  type AuthUser,
  type LoginPayload,
  type PendingTwoFactorChallenge,
  type RegisterPayload,
  fetchPublicAppConfig,
  loginWithPassword,
  logoutSession,
  registerAccount,
  setSessionToken,
  setUnauthorizedHandler,
  verifyTotpLogin,
} from '../services/suiteApiService';
import type { PublicAppConfig } from '../types/suite';

const DEFAULT_PUBLIC_CONFIG: PublicAppConfig = {
  portalName: 'UratexHub',
  portalSubtitle: 'Employee Productivity Portal',
  maintenanceNotice: '',
  allowRegistration: true,
  requirePreApprovedEmails: false,
  totpPolicy: 'optional',
  requiredEmailDomain: 'uratex.com.ph',
  defaultCompany: 'MULTIFLEX RNC PHILS., INC.',
  defaultWebsite: 'https://www.uratex.com.ph',
  urlShortenerProviderDefault: 'yourls',
};

interface AuthContextValue {
  user: AuthUser | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  pendingChallenge: PendingTwoFactorChallenge | null;
  publicConfig: PublicAppConfig;
  refreshPublicConfig: () => Promise<void>;
  signInWithPassword: (payload: LoginPayload) => Promise<void>;
  verifyTwoFactorCode: (code: string) => Promise<void>;
  cancelTwoFactorChallenge: () => void;
  registerWithPassword: (payload: RegisterPayload) => Promise<void>;
  updateAuthUser: (nextUser: AuthUser) => void;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [pendingChallenge, setPendingChallenge] = useState<PendingTwoFactorChallenge | null>(
    null
  );
  const [publicConfig, setPublicConfig] = useState<PublicAppConfig>(DEFAULT_PUBLIC_CONFIG);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const cfg = await fetchPublicAppConfig();
      setPublicConfig(cfg);
    } catch {
      // Keep defaults if offline
    }
  }, []);

  useEffect(() => {
    void refreshPublicConfig();
  }, [refreshPublicConfig]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSessionToken(null);
      setPendingChallenge(null);
      setUser(null);
      setAuthError('Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const signInWithPassword = useCallback(async (payload: LoginPayload) => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const res = await loginWithPassword(payload);
      if (res.requiresTwoFactor) {
        setSessionToken(null);
        setPendingChallenge({
          challengeToken: res.challengeToken,
          userPreview: res.userPreview,
        });
      } else {
        setPendingChallenge(null);
        setSessionToken(res.sessionToken);
        setUser(res.user);
      }
    } catch (error) {
      setSessionToken(null);
      setPendingChallenge(null);
      setAuthError(
        error instanceof Error ? error.message : 'Unable to sign in. Please try again.'
      );
    } finally {
      setSigningIn(false);
    }
  }, []);

  const verifyTwoFactorCode = useCallback(
    async (code: string) => {
      if (!pendingChallenge) {
        setAuthError('Your verification session expired. Please sign in again.');
        return;
      }
      setAuthError(null);
      setSigningIn(true);
      try {
        const res = await verifyTotpLogin(pendingChallenge.challengeToken, code);
        setSessionToken(res.sessionToken);
        setPendingChallenge(null);
        setUser(res.user);
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Invalid Google Authenticator code. Please try again.';
        setAuthError(msg);
        if (/expired/i.test(msg)) {
          setPendingChallenge(null);
        }
      } finally {
        setSigningIn(false);
      }
    },
    [pendingChallenge]
  );

  const cancelTwoFactorChallenge = useCallback(() => {
    setPendingChallenge(null);
    setAuthError(null);
  }, []);

  const registerWithPassword = useCallback(async (payload: RegisterPayload) => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const session = await registerAccount(payload);
      setPendingChallenge(null);
      setSessionToken(session.sessionToken);
      setUser(session.user);
    } catch (error) {
      setSessionToken(null);
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Unable to create your account. Please try again.'
      );
    } finally {
      setSigningIn(false);
    }
  }, []);

  const updateAuthUser = useCallback((nextUser: AuthUser) => {
    setUser(nextUser);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    setPendingChallenge(null);
    await logoutSession();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady: true,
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
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
