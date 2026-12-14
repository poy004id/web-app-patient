import { PIN_REQUIRED_EVENT, SESSION_EXPIRED_EVENT } from './events';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: any;

  constructor(status: number, message: string, code?: string, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function getBffUrl(path: string): string {
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '');
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${basePath}/api/bff${normalized}`;
}

/**
 * Browser-side fetcher targeting our Next.js BFF (`/api/bff/*`).
 * - Prepends `NEXT_PUBLIC_BASE_PATH` automatically for subpath deployments (`app.rsa.ugm.ac.id/pasien`).
 * - Attaches `X-Requested-With: RSA-Web` CSRF header.
 * - Unwraps `{ statusCode, message, data }` envelopes.
 * - Emits `SESSION_EXPIRED_EVENT` when the BFF reports `SESSION_EXPIRED`.
 */
export async function bffFetch<T = any>(
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    params?: Record<string, string | number | boolean | undefined | null>;
    body?: unknown;
    unwrap?: boolean;
  },
): Promise<T> {
  const method = options?.method || 'GET';
  let url = getBffUrl(path);

  if (options?.params) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined && v !== null && v !== '') {
        sp.set(k, String(v));
      }
    }
    const qs = sp.toString();
    if (qs) url += (url.includes('?') ? '&' : '?') + qs;
  }

  const headers: Record<string, string> = {
    'X-Requested-With': 'RSA-Web',
  };

  let serializedBody: string | undefined;
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(options.body);
  }

  const res = await fetch(url, {
    method,
    headers,
    body: serializedBody,
    credentials: 'same-origin',
  });

  const json = await res.json().catch(() => null);

  if (!res.ok) {
    const code = json?.code || json?.data?.code;
    if (res.status === 401 && code === 'SESSION_EXPIRED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    if (res.status === 403 && code === 'PIN_REQUIRED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PIN_REQUIRED_EVENT));
    }

    if (res.status >= 500) {
      throw new ApiError(
        res.status,
        'Layanan sedang mengalami gangguan sementara. Silakan coba beberapa saat lagi.',
        code,
        json,
      );
    }

    const rawMsg = json?.message || json?.data?.message || 'Terjadi kesalahan pada permintaan Anda.';
    const msg = Array.isArray(rawMsg) ? rawMsg[0] : String(rawMsg);
    throw new ApiError(res.status, msg, code, json);
  }

  if (options?.unwrap === false) {
    return json as T;
  }

  // Handle nested `{ statusCode, data: { status, data } }` (e.g. GET /admission-plan/:id)
  const level1 = json && typeof json === 'object' && 'data' in json && ('statusCode' in json || 'status' in json)
    ? json.data
    : json;

  if (
    level1 &&
    typeof level1 === 'object' &&
    !Array.isArray(level1) &&
    'status' in level1 &&
    'data' in level1 &&
    Object.keys(level1).length <= 3
  ) {
    return level1.data as T;
  }

  return level1 as T;
}
