import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  type AuthUser,
  type LoginPayload,
  type RegisterPayload,
  loginWithPassword,
  logoutSession,
  registerAccount,
  setSessionToken,
  setUnauthorizedHandler,
} from '../services/suiteApiService';

interface AuthContextValue {
  user: AuthUser | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithPassword: (payload: LoginPayload) => Promise<void>;
  registerWithPassword: (payload: RegisterPayload) => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSessionToken(null);
      setUser(null);
      setAuthError('Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const signInWithPassword = useCallback(async (payload: LoginPayload) => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const session = await loginWithPassword(payload);
      setSessionToken(session.sessionToken);
      setUser(session.user);
    } catch (error) {
      setSessionToken(null);
      setAuthError(
        error instanceof Error ? error.message : 'Unable to sign in. Please try again.'
      );
    } finally {
      setSigningIn(false);
    }
  }, []);

  const registerWithPassword = useCallback(async (payload: RegisterPayload) => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const session = await registerAccount(payload);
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

  const signOut = useCallback(async () => {
    setAuthError(null);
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
        signInWithPassword,
        registerWithPassword,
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
