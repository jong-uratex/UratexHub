export const REQUIRED_EMAIL_DOMAIN = 'uratex.com.ph';

const URATEX_EMAIL_REGEX =
  /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?@uratex\.com\.ph$/;

export interface ParsedEmailCheck {
  valid: boolean;
  email: string;
  localPart: string;
  domain: string;
  reason?: string;
}

export function validateCorporateEmail(
  rawEmail: unknown,
  allowedDomains: string[] = [REQUIRED_EMAIL_DOMAIN]
): ParsedEmailCheck {
  if (typeof rawEmail !== 'string') {
    return {
      valid: false,
      email: '',
      localPart: '',
      domain: '',
      reason: 'Enter your @uratex.com.ph email address.',
    };
  }

  const email = rawEmail.trim().toLowerCase();
  if (!email || email.length > 254) {
    return {
      valid: false,
      email,
      localPart: '',
      domain: '',
      reason: 'Enter a valid email address under 254 characters.',
    };
  }

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) {
    return {
      valid: false,
      email,
      localPart: '',
      domain: '',
      reason: 'Enter a valid @uratex.com.ph email address.',
    };
  }

  const localPart = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (localPart.includes('..') || !/^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/.test(localPart)) {
    return {
      valid: false,
      email,
      localPart,
      domain,
      reason: 'Email username contains invalid characters or consecutive dots.',
    };
  }

  const normalizedAllowed = Array.from(
    new Set(
      [
        REQUIRED_EMAIL_DOMAIN,
        ...allowedDomains
          .map((d) => d.trim().toLowerCase())
          .filter((d) => d === REQUIRED_EMAIL_DOMAIN || /^[a-z0-9.-]+\.uratex\.com\.ph$/.test(d)),
      ].filter(Boolean)
    )
  );

  if (!normalizedAllowed.includes(domain)) {
    return {
      valid: false,
      email,
      localPart,
      domain,
      reason: 'Only official @uratex.com.ph email addresses are allowed to create an account.',
    };
  }

  if (domain === REQUIRED_EMAIL_DOMAIN && !URATEX_EMAIL_REGEX.test(email)) {
    return {
      valid: false,
      email,
      localPart,
      domain,
      reason: 'Only official @uratex.com.ph email addresses are allowed to create an account.',
    };
  }

  return {
    valid: true,
    email,
    localPart,
    domain,
  };
}

export interface MxValidationResult {
  checked: boolean;
  valid: boolean;
  mxHosts: string[];
  reason?: string;
}

export type FetchLike = typeof fetch;

export async function verifyEmailDomainMx(
  domain: string,
  fetchFn: FetchLike = fetch
): Promise<MxValidationResult> {
  const cleanDomain = domain.trim().toLowerCase();
  if (!cleanDomain || !/^[a-z0-9.-]+$/.test(cleanDomain)) {
    return {
      checked: false,
      valid: false,
      mxHosts: [],
      reason: 'Invalid email domain.',
    };
  }

  try {
    const endpoint = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(cleanDomain)}&type=MX`;
    const res = await fetchFn(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/dns-json' },
      signal:
        typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
          ? AbortSignal.timeout(5000)
          : undefined,
    });

    if (!res.ok) {
      return {
        checked: false,
        valid: true,
        mxHosts: [],
        reason: `DNS MX check returned HTTP ${res.status}.`,
      };
    }

    const payload = (await res.json()) as {
      Status?: number;
      Answer?: Array<{ type?: number; data?: string }>;
    };

    if (payload.Status === 3) {
      return {
        checked: true,
        valid: false,
        mxHosts: [],
        reason: `Email domain "${cleanDomain}" does not exist (NXDOMAIN).`,
      };
    }

    const mxHosts = (payload.Answer || [])
      .filter((record) => record.type === 15 && typeof record.data === 'string')
      .map((record) => {
        const parts = String(record.data).trim().split(/\s+/);
        return (parts[parts.length - 1] || '').replace(/\.$/, '');
      })
      .filter(Boolean);

    if (mxHosts.length === 0) {
      return {
        checked: true,
        valid: false,
        mxHosts: [],
        reason: `Email domain "${cleanDomain}" has no active mail exchange (MX) servers.`,
      };
    }

    return {
      checked: true,
      valid: true,
      mxHosts,
    };
  } catch {
    // Graceful fallback if outbound DNS-over-HTTPS is unreachable in an offline sandbox
    return {
      checked: false,
      valid: true,
      mxHosts: [],
      reason: 'DNS MX lookup could not be reached right now.',
    };
  }
}
