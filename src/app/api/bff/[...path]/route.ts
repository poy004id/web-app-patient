import { NextRequest, NextResponse } from 'next/server';
import {
  applyAuthCookies,
  applyDeviceCookie,
  clearAuthCookies,
  COOKIE_ACCESS_TOKEN,
  COOKIE_REFRESH_TOKEN,
  getOrCreateDeviceId,
} from '@/lib/bff/cookies';
import {
  clearPinStepUpCookie,
  COOKIE_PIN_VERIFIED,
  requiresPinStepUp,
  verifyPinStepUpToken,
} from '@/lib/bff/pinCookie';
import { verifyCsrf } from '@/lib/bff/csrf';
import {
  getBackendBaseUrl,
  getForwardedIpHeaders,
  refreshTokensSingleFlight,
} from '@/lib/bff/upstream';

export const dynamic = 'force-dynamic';

const ALLOWED_TOP_SEGMENTS = new Set([
  'users',
  'patient',
  'admission-plan',
  'inform-consents',
  'medical-record',
  'telemedicine',
  'system-config',
  'clinics',
  'bpjs-clinics',
  'schedules',
  'doctors',
  'bed_availability',
  'system',
  'countries',
  'regions',
]);

const ALLOWED_AUTH_SUBPATHS = new Set([
  'auth/send-otp',
  'auth/verify-otp',
  'auth/forgot-pin',
  'auth/setup-pin',
  'auth/verify-pin',
  'auth/send-session-otp',
  'auth/verify-session-otp',
  'auth/reset-pin-with-otp',
]);

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, private, max-age=0',
};

const SAFE_INLINE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const SAFE_ATTACHMENT_TYPES = new Set([
  ...SAFE_INLINE_IMAGE_TYPES,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function isAllowedUpstreamPath(segments: string[]): boolean {
  if (segments.length === 0) return false;
  if (segments.some((s) => s === '..' || s === '.' || s.includes('\\'))) return false;
  const first = segments[0];
  if (ALLOWED_TOP_SEGMENTS.has(first)) return true;
  const joined = segments.join('/');
  return ALLOWED_AUTH_SUBPATHS.has(joined);
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const { path: segments } = await context.params;
  if (!isAllowedUpstreamPath(segments)) {
    return NextResponse.json(
      { message: 'Rute API tidak diizinkan.' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const joinedPath = segments.join('/');
  const { deviceId, isNew: isNewDevice } = getOrCreateDeviceId(req);
  const accessToken = req.cookies.get(COOKIE_ACCESS_TOKEN)?.value;
  const refreshToken = req.cookies.get(COOKIE_REFRESH_TOKEN)?.value;

  // Enforce server-side signed PIN step-up cookie on sensitive PHI, billing, and telemedicine routes
  if (requiresPinStepUp(segments)) {
    const pinCookie = req.cookies.get(COOKIE_PIN_VERIFIED)?.value;
    if (!verifyPinStepUpToken(pinCookie, deviceId)) {
      return NextResponse.json(
        { message: 'Verifikasi PIN keamanan diperlukan untuk mengakses data ini.', code: 'PIN_REQUIRED' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }
  }

  const search = req.nextUrl.search || '';
  const targetUrl = `${getBackendBaseUrl()}/${joinedPath}${search}`;

  const method = req.method.toUpperCase();
  const hasBody = !['GET', 'HEAD'].includes(method);
  let rawBodyText: string | undefined;

  if (hasBody) {
    const text = await req.text();
    if (joinedPath === 'auth/send-otp' && text) {
      try {
        const parsed = JSON.parse(text);
        rawBodyText = JSON.stringify({ ...parsed, deviceId });
      } catch {
        rawBodyText = text;
      }
    } else {
      rawBodyText = text || undefined;
    }
  }

  const ipHeaders = getForwardedIpHeaders(req.headers);

  const executeUpstream = (bearerToken?: string) => {
    const headers: Record<string, string> = {
      'X-Device-ID': deviceId,
      ...ipHeaders,
    };
    const contentType = req.headers.get('content-type');
    if (contentType) headers['Content-Type'] = contentType;
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;

    return fetch(targetUrl, {
      method,
      headers,
      body: rawBodyText,
      cache: 'no-store',
    });
  };

  try {
    let upstreamRes = await executeUpstream(accessToken);
    let rotatedTokens: { accessToken: string; refreshToken: string } | null = null;

    // Intercept 401 on authenticated sessions -> single-flight refresh & retry once
    if (upstreamRes.status === 401 && refreshToken && !joinedPath.startsWith('auth/')) {
      const outcome = await refreshTokensSingleFlight(deviceId, refreshToken);
      if (outcome.status === 'ok') {
        rotatedTokens = outcome.tokens;
        upstreamRes = await executeUpstream(outcome.tokens.accessToken);
      } else if (outcome.status === 'rejected') {
        const expiredRes = NextResponse.json(
          { message: 'Sesi Anda telah berakhir. Silakan masuk kembali.', code: 'SESSION_EXPIRED' },
          { status: 401, headers: NO_STORE_HEADERS },
        );
        clearAuthCookies(expiredRes, req);
        clearPinStepUpCookie(expiredRes, req);
        return expiredRes;
      }
    }

    const rawContentType = (upstreamRes.headers.get('content-type') || 'application/json')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const isFileRoute = segments.includes('files');
    const isBinaryMedia =
      isFileRoute ||
      rawContentType.startsWith('image/') ||
      rawContentType.startsWith('application/pdf') ||
      rawContentType.startsWith('application/octet-stream');

    let res: NextResponse;
    if (isBinaryMedia && upstreamRes.ok) {
      const safeType = SAFE_ATTACHMENT_TYPES.has(rawContentType)
        ? rawContentType
        : 'application/octet-stream';
      const disposition = SAFE_INLINE_IMAGE_TYPES.has(safeType) ? 'inline' : 'attachment';
      res = new NextResponse(await upstreamRes.arrayBuffer(), {
        status: upstreamRes.status,
        headers: {
          ...NO_STORE_HEADERS,
          'Content-Type': safeType,
          'Content-Disposition': disposition,
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    } else {
      res = new NextResponse(await upstreamRes.text(), {
        status: upstreamRes.status,
        headers: {
          ...NO_STORE_HEADERS,
          'Content-Type': upstreamRes.headers.get('content-type') || 'application/json',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (rotatedTokens) {
      applyAuthCookies(res, req, { ...rotatedTokens, deviceId });
    } else if (isNewDevice) {
      applyDeviceCookie(res, req, deviceId);
    }

    return res;
  } catch {
    return NextResponse.json(
      { message: 'Koneksi ke server layanan RSA UGM terganggu. Silakan coba beberapa saat lagi.' },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PATCH = handleProxy;
export const PUT = handleProxy;
export const DELETE = handleProxy;
