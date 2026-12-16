import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  type AuthUser,
  exchangeGoogleToken,
  fetchAuthConfig,
  logoutSession,
  setSessionToken,
  setUnauthorizedHandler,
} from '../services/suiteApiService';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

interface AuthContextValue {
  user: AuthUser | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  googleClientConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let gsiScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In requires a browser environment.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiScriptPromise = null;
          reject(new Error('Unable to load Google Sign-In script. Check your network connection.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Unable to load Google Sign-In script. Check your network connection.'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

function getEnvGoogleClientId(): string {
  const raw = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';
  if (!raw || raw.includes('YOUR_GOOGLE_OAUTH_CLIENT_ID')) {
    return '';
  }
  return raw;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string>(() => getEnvGoogleClientId());
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSessionToken(null);
      setUser(null);
      setAuthError('Your session expired. Please sign in with Google again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    const resolveConfig = async () => {
      const envId = getEnvGoogleClientId();
      if (envId) {
        if (active) {
          setGoogleClientId(envId);
          setAuthReady(true);
        }
        return;
      }
      try {
        const cfg = await fetchAuthConfig();
        if (active && cfg.googleClientId) {
          setGoogleClientId(cfg.googleClientId);
        }
      } catch {
        // Non-blocking: UI will guide the user if Client ID is missing
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    };
    void resolveConfig();
    return () => {
      active = false;
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);

    if (!googleClientId) {
      setAuthError(
        'Google Sign-In Client ID is not configured. Set VITE_GOOGLE_CLIENT_ID (or GOOGLE_CLIENT_ID) to your Google OAuth 2.0 Web Client ID.'
      );
      return;
    }

    setSigningIn(true);
    try {
      await loadGoogleIdentityScript();
      const oauth2 = window.google?.accounts?.oauth2;
      if (!oauth2) {
        throw new Error('Google Identity Services failed to initialize in this browser.');
      }

      const accessToken = await new Promise<string>((resolve, reject) => {
        const client = oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'openid email profile',
          callback: (resp) => {
            if (resp.error) {
              if (resp.error === 'access_denied') {
                reject(
                  new Error(
                    'Google Sign-In permission was cancelled. Click "Sign in with Google" to continue.'
                  )
                );
              } else {
                reject(
                  new Error(
                    resp.error_description || `Google Sign-In error (${resp.error}).`
                  )
                );
              }
              return;
            }
            if (!resp.access_token) {
              reject(new Error('Google did not return an access token.'));
              return;
            }
            resolve(resp.access_token);
          },
          error_callback: (err) => {
            if (err?.type === 'popup_closed') {
              reject(
                new Error(
                  'Sign-in was cancelled before completing. Click "Sign in with Google" to continue.'
                )
              );
            } else if (err?.type === 'popup_failed_to_open') {
              reject(
                new Error(
                  'Your browser blocked the Google Sign-In popup. Allow popups for this site and try again.'
                )
              );
            } else {
              reject(
                new Error(err?.message || 'Unable to open Google Sign-In popup.')
              );
            }
          },
        });

        client.requestAccessToken({ prompt: 'select_account' });
      });

      const session = await exchangeGoogleToken(accessToken);
      setSessionToken(session.sessionToken);
      setUser(session.user);
    } catch (error) {
      setSessionToken(null);
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Unable to complete Google Sign-In. Please try again.'
      );
    } finally {
      setSigningIn(false);
    }
  }, [googleClientId]);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await logoutSession();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        authError,
        googleClientConfigured: Boolean(googleClientId),
        signInWithGoogle,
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
