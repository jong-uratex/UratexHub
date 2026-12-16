import type { AuthUserRecord } from './suiteRepository';

export class GoogleAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'GoogleAuthError';
    this.status = status;
  }
}

export async function verifyGoogleAccessToken(
  accessToken: string,
  expectedClientId?: string
): Promise<AuthUserRecord> {
  const token = accessToken.trim();
  if (!token || token.length > 4096) {
    throw new GoogleAuthError('Missing or invalid Google access token.', 400);
  }

  // If a Google Client ID is configured, verify token audience first to prevent token substitution
  if (expectedClientId && !expectedClientId.includes('YOUR_GOOGLE_OAUTH_CLIENT_ID')) {
    const tokenInfoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`
    );
    if (!tokenInfoRes.ok) {
      throw new GoogleAuthError('Google token verification failed or token expired.', 401);
    }
    const tokenInfo = (await tokenInfoRes.json()) as {
      aud?: string;
      azp?: string;
      sub?: string;
      email_verified?: string | boolean;
    };
    const tokenAudience = tokenInfo.aud || tokenInfo.azp || '';
    if (tokenAudience && tokenAudience !== expectedClientId) {
      throw new GoogleAuthError(
        'Google token was not issued for this application client ID.',
        401
      );
    }
  }

  const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!userInfoRes.ok) {
    throw new GoogleAuthError('Unable to verify Google profile. Please sign in again.', 401);
  }

  const profile = (await userInfoRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (!profile.sub || !profile.email) {
    throw new GoogleAuthError('Google account did not return a verified email identity.', 401);
  }

  return {
    uid: `google-${profile.sub}`,
    email: profile.email,
    displayName: profile.name || profile.email.split('@')[0] || 'Uratex Employee',
    photoURL: profile.picture || '',
  };
}
