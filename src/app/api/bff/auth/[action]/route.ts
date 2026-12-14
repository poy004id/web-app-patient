import { NextRequest, NextResponse } from 'next/server';
import {
  applyAuthCookies,
  applyDeviceCookie,
  clearAuthCookies,
  COOKIE_ACCESS_TOKEN,
  COOKIE_REFRESH_TOKEN,
  getOrCreateDeviceId,
} from '@/lib/bff/cookies';
import { applyPinStepUpCookie, clearPinStepUpCookie } from '@/lib/bff/pinCookie';
import { verifyCsrf } from '@/lib/bff/csrf';
import {
  getBackendBaseUrl,
  getForwardedIpHeaders,
  refreshTokensSingleFlight,
} from '@/lib/bff/upstream';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, private, max-age=0',
};

const PASSTHROUGH_AUTH_ACTIONS = new Set([
  'send-otp',
  'verify-otp',
  'forgot-pin',
  'setup-pin',
  'verify-pin',
  'send-session-otp',
  'verify-session-otp',
  'reset-pin-with-otp',
]);

async function forwardPassthroughAuth(
  req: NextRequest,
  action: string,
  method: 'POST' | 'PATCH',
): Promise<NextResponse> {
  const { deviceId, isNew: isNewDevice } = getOrCreateDeviceId(req);
  const accessToken = req.cookies.get(COOKIE_ACCESS_TOKEN)?.value;
  const refreshToken = req.cookies.get(COOKIE_REFRESH_TOKEN)?.value;
  const baseUrl = getBackendBaseUrl();

  const incomingBody = await req.json().catch(() => ({}));
  const bodyToSend =
    action === 'send-otp' ? { ...incomingBody, deviceId } : incomingBody;
  const ipHeaders = getForwardedIpHeaders(req.headers);

  const callUpstream = (bearer?: string) =>
    fetch(`${baseUrl}/auth/${action}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
        ...ipHeaders,
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify(bodyToSend),
      cache: 'no-store',
    });

  try {
    let upstreamRes = await callUpstream(accessToken);
    let rotatedTokens: { accessToken: string; refreshToken: string } | null = null;

    // Authenticated auth actions (setup-pin, verify-pin, session-otp) may need token refresh on 401
    if (
      upstreamRes.status === 401 &&
      refreshToken &&
      action !== 'send-otp' &&
      action !== 'verify-otp' &&
      action !== 'forgot-pin'
    ) {
      const outcome = await refreshTokensSingleFlight(deviceId, refreshToken);
      if (outcome.status === 'ok') {
        rotatedTokens = outcome.tokens;
        upstreamRes = await callUpstream(outcome.tokens.accessToken);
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

    const respText = await upstreamRes.text();
    const res = new NextResponse(respText, {
      status: upstreamRes.status,
      headers: {
        ...NO_STORE_HEADERS,
        'Content-Type': upstreamRes.headers.get('content-type') || 'application/json',
      },
    });

    if (rotatedTokens) {
      applyAuthCookies(res, req, { ...rotatedTokens, deviceId });
    } else if (isNewDevice) {
      applyDeviceCookie(res, req, deviceId);
    }

    if (upstreamRes.ok && (action === 'verify-pin' || action === 'setup-pin')) {
      applyPinStepUpCookie(res, req, deviceId);
    }

    return res;
  } catch {
    return NextResponse.json(
      { message: 'Koneksi ke server layanan RSA UGM terganggu. Silakan coba beberapa saat lagi.' },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}

async function fetchCurrentUser(accessToken: string, deviceId: string) {
  const res = await fetch(`${getBackendBaseUrl()}/users/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-Device-ID': deviceId,
    },
    cache: 'no-store',
  });
  return res;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  if (action !== 'session') {
    return NextResponse.json({ message: 'Endpoint tidak ditemukan.' }, { status: 404 });
  }

  const { deviceId, isNew: isNewDevice } = getOrCreateDeviceId(req);
  const accessToken = req.cookies.get(COOKIE_ACCESS_TOKEN)?.value;
  const refreshToken = req.cookies.get(COOKIE_REFRESH_TOKEN)?.value;

  if (!accessToken && !refreshToken) {
    const res = NextResponse.json(
      { authenticated: false, user: null },
      { status: 200, headers: NO_STORE_HEADERS },
    );
    if (isNewDevice) applyDeviceCookie(res, req, deviceId);
    return res;
  }

  let activeAccessToken = accessToken || '';
  let rotatedTokens: { accessToken: string; refreshToken: string } | null = null;

  if (activeAccessToken) {
    try {
      const meRes = await fetchCurrentUser(activeAccessToken, deviceId);
      if (meRes.ok) {
        const body = await meRes.json();
        const user = body?.data ?? body;
        const res = NextResponse.json(
          { authenticated: true, user },
          { status: 200, headers: NO_STORE_HEADERS },
        );
        if (isNewDevice) applyDeviceCookie(res, req, deviceId);
        return res;
      }
      if (meRes.status !== 401) {
        return NextResponse.json(
          { authenticated: true, user: null },
          { status: 200, headers: NO_STORE_HEADERS },
        );
      }
    } catch {
      return NextResponse.json(
        { authenticated: Boolean(accessToken), user: null },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }
  }

  if (refreshToken) {
    const outcome = await refreshTokensSingleFlight(deviceId, refreshToken);
    if (outcome.status === 'ok') {
      rotatedTokens = outcome.tokens;
      activeAccessToken = outcome.tokens.accessToken;
      try {
        const retryMe = await fetchCurrentUser(activeAccessToken, deviceId);
        const body = retryMe.ok ? await retryMe.json() : null;
        const user = body?.data ?? body ?? null;
        const res = NextResponse.json(
          { authenticated: true, user },
          { status: 200, headers: NO_STORE_HEADERS },
        );
        applyAuthCookies(res, req, { ...rotatedTokens, deviceId });
        return res;
      } catch {
        const res = NextResponse.json(
          { authenticated: true, user: null },
          { status: 200, headers: NO_STORE_HEADERS },
        );
        applyAuthCookies(res, req, { ...rotatedTokens, deviceId });
        return res;
      }
    }

    if (outcome.status === 'rejected') {
      const res = NextResponse.json(
        { authenticated: false, user: null },
        { status: 200, headers: NO_STORE_HEADERS },
      );
      clearAuthCookies(res, req);
      return res;
    }
  }

  return NextResponse.json(
    { authenticated: false, user: null },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ action: string }> },
) {
  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const { action } = await context.params;
  const { deviceId } = getOrCreateDeviceId(req);
  const baseUrl = getBackendBaseUrl();

  if (action === 'logout') {
    const accessToken = req.cookies.get(COOKIE_ACCESS_TOKEN)?.value;
    const refreshToken = req.cookies.get(COOKIE_REFRESH_TOKEN)?.value;
    if (accessToken || refreshToken) {
      await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          'X-Device-ID': deviceId,
        },
        body: JSON.stringify({ refreshToken, deviceId }),
        cache: 'no-store',
      }).catch(() => null);
    }

    const res = NextResponse.json(
      { authenticated: false },
      { status: 200, headers: NO_STORE_HEADERS },
    );
    clearAuthCookies(res, req);
    clearPinStepUpCookie(res, req);
    return res;
  }

  if (PASSTHROUGH_AUTH_ACTIONS.has(action)) {
    return forwardPassthroughAuth(req, action, 'POST');
  }

  const incomingBody = await req.json().catch(() => ({}));
  const ipHeaders = getForwardedIpHeaders(req.headers);

  if (action === 'login') {
    const upstreamRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
        ...ipHeaders,
      },
      body: JSON.stringify({
        phone: incomingBody.phone,
        pin: incomingBody.pin,
        deviceId,
      }),
      cache: 'no-store',
    });

    const upstreamJson = await upstreamRes.json().catch(() => ({}));
    if (!upstreamRes.ok) {
      return NextResponse.json(upstreamJson, {
        status: upstreamRes.status,
        headers: NO_STORE_HEADERS,
      });
    }

    const tokenPayload = upstreamJson?.data ?? upstreamJson ?? {};
    const { accessToken, refreshToken } = tokenPayload;
    if (!accessToken || !refreshToken) {
      return NextResponse.json(
        { message: 'Respons otorisasi server tidak lengkap.' },
        { status: 502, headers: NO_STORE_HEADERS },
      );
    }

    let user = null;
    try {
      const meRes = await fetchCurrentUser(accessToken, deviceId);
      if (meRes.ok) {
        const meJson = await meRes.json();
        user = meJson?.data ?? meJson;
      }
    } catch {
      user = { name: 'Pengguna', phone: incomingBody.phone, hasLinkedPatient: false };
    }

    const res = NextResponse.json(
      { authenticated: true, user },
      { status: 200, headers: NO_STORE_HEADERS },
    );
    applyAuthCookies(res, req, { accessToken, refreshToken, deviceId });
    applyPinStepUpCookie(res, req, deviceId);
    return res;
  }

  if (action === 'firebase-login') {
    const upstreamRes = await fetch(`${baseUrl}/auth/firebase-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
        ...ipHeaders,
      },
      body: JSON.stringify({
        idToken: incomingBody.idToken,
        deviceId,
      }),
      cache: 'no-store',
    });

    const upstreamJson = await upstreamRes.json().catch(() => ({}));
    if (!upstreamRes.ok) {
      return NextResponse.json(upstreamJson, {
        status: upstreamRes.status,
        headers: NO_STORE_HEADERS,
      });
    }

    const payload = upstreamJson?.data ?? upstreamJson ?? {};
    const { accessToken, refreshToken, hasPin, isNewUser, user } = payload;
    if (!accessToken) {
      return NextResponse.json(
        { message: 'Token sesi Google tidak diterima dari server.' },
        { status: 502, headers: NO_STORE_HEADERS },
      );
    }

    const res = NextResponse.json(
      { authenticated: true, hasPin, isNewUser, user },
      { status: 200, headers: NO_STORE_HEADERS },
    );
    applyAuthCookies(res, req, { accessToken, refreshToken, deviceId });
    return res;
  }

  if (action === 'register') {
    const upstreamRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
        ...ipHeaders,
      },
      body: JSON.stringify({
        phone: incomingBody.phone,
        name: incomingBody.name,
        email: incomingBody.email || undefined,
        tempToken: incomingBody.tempToken,
        pin: incomingBody.pin,
      }),
      cache: 'no-store',
    });

    const upstreamJson = await upstreamRes.json().catch(() => ({}));
    if (!upstreamRes.ok) {
      return NextResponse.json(upstreamJson, {
        status: upstreamRes.status,
        headers: NO_STORE_HEADERS,
      });
    }

    const payload = upstreamJson?.data ?? upstreamJson ?? {};
    const { accessToken, refreshToken } = payload;
    if (!accessToken || !refreshToken) {
      return NextResponse.json(
        { message: 'Gagal membuat sesi akun baru.' },
        { status: 502, headers: NO_STORE_HEADERS },
      );
    }

    const res = NextResponse.json(
      {
        authenticated: true,
        user: {
          name: incomingBody.name,
          phone: incomingBody.phone,
          hasLinkedPatient: false,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
    applyAuthCookies(res, req, { accessToken, refreshToken, deviceId });
    applyPinStepUpCookie(res, req, deviceId);
    return res;
  }

  return NextResponse.json({ message: 'Aksi autentikasi tidak dikenal.' }, { status: 404 });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ action: string }> },
) {
  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const { action } = await context.params;
  if (PASSTHROUGH_AUTH_ACTIONS.has(action)) {
    return forwardPassthroughAuth(req, action, 'PATCH');
  }

  return NextResponse.json({ message: 'Aksi autentikasi tidak dikenal.' }, { status: 404 });
}
