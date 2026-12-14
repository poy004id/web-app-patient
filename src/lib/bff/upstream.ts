import type { TokenPair } from './cookies';

export function getBackendBaseUrl(): string {
  const raw = process.env.BACKEND_API_URL?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('BACKEND_API_URL wajib diatur pada environment produksi.');
    }
    return 'https://api-dev.rsaugm.id/v1';
  }
  return raw.replace(/\/$/, '');
}

/**
 * Extracts original client IP headers from the incoming request (populated by reverse proxy)
 * so upstream rate-limiting and audit logs see the real user IP instead of the Next.js server IP.
 */
export function getForwardedIpHeaders(headers: Headers): Record<string, string> {
  const forwarded: Record<string, string> = {};
  const xff = headers.get('x-forwarded-for')?.trim();
  const realIp = headers.get('x-real-ip')?.trim();
  if (xff) forwarded['X-Forwarded-For'] = xff;
  if (realIp) forwarded['X-Real-IP'] = realIp;
  return forwarded;
}

export type RefreshOutcome =
  | { status: 'ok'; tokens: TokenPair }
  | { status: 'rejected' }
  | { status: 'transient_error'; message: string };

/**
 * Single-flight refresh registry keyed by `${deviceId}:${tokenTail}` so parallel 401 requests
 * from the same browser session share ONE upstream `/auth/refresh` call and do not race token rotation.
 */
const inflightRefreshMap = new Map<string, Promise<RefreshOutcome>>();

export function refreshTokensSingleFlight(
  deviceId: string,
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<RefreshOutcome> {
  const key = `${deviceId}:${refreshToken.slice(-16)}`;
  const existing = inflightRefreshMap.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<RefreshOutcome> => {
    try {
      const res = await fetchImpl(`${getBackendBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-ID': deviceId,
        },
        body: JSON.stringify({ refreshToken, deviceId }),
        cache: 'no-store',
      });

      if (res.status === 401 || res.status === 400) {
        return { status: 'rejected' };
      }

      if (!res.ok) {
        return { status: 'transient_error', message: `Refresh HTTP ${res.status}` };
      }

      const body = await res.json().catch(() => null);
      const data = body?.data ?? body ?? {};
      if (!data.accessToken || !data.refreshToken) {
        return { status: 'rejected' };
      }

      return {
        status: 'ok',
        tokens: {
          accessToken: String(data.accessToken),
          refreshToken: String(data.refreshToken),
        },
      };
    } catch (err) {
      return {
        status: 'transient_error',
        message: (err as Error)?.message || 'Network refresh failure',
      };
    }
  })().finally(() => {
    inflightRefreshMap.delete(key);
  });

  inflightRefreshMap.set(key, promise);
  return promise;
}

/**
 * Server Component helper for public SEO pages (Jadwal Dokter, Ketersediaan Bed).
 * Never forwards cookies; returns `{ data, error }` gracefully without crashing SSR.
 */
export async function serverPublicFetch<T>(
  upstreamPath: string,
  options?: { revalidateSeconds?: number },
): Promise<{ data: T | null; error: string | null }> {
  const url = `${getBackendBaseUrl()}${upstreamPath.startsWith('/') ? upstreamPath : `/${upstreamPath}`}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(
      url,
      options?.revalidateSeconds
        ? { next: { revalidate: options.revalidateSeconds }, signal: controller.signal }
        : { cache: 'no-store', signal: controller.signal },
    );

    if (!res.ok) {
      return { data: null, error: `Server mengembalikan status ${res.status}` };
    }

    const json = await res.json();
    const unwrapped = (json?.data ?? json) as T;
    return { data: unwrapped, error: null };
  } catch {
    return { data: null, error: 'Tidak dapat terhubung ke server layanan RSA UGM.' };
  } finally {
    clearTimeout(timeout);
  }
}
