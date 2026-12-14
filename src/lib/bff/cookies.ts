import { NextRequest, NextResponse } from 'next/server';

export const COOKIE_ACCESS_TOKEN = 'rsa_at';
export const COOKIE_REFRESH_TOKEN = 'rsa_rt';
export const COOKIE_DEVICE_ID = 'rsa_did';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export function getCookiePath(): string {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/$/, '');
  return base || '/';
}

export function shouldUseSecureCookie(req: NextRequest): boolean {
  if (process.env.NODE_ENV !== 'production') return false;
  const forwardedProto = req.headers.get('x-forwarded-proto');
  if (forwardedProto) return forwardedProto.split(',')[0].trim() === 'https';
  return req.nextUrl.protocol === 'https:';
}

export function getOrCreateDeviceId(req: NextRequest): { deviceId: string; isNew: boolean } {
  const existing = req.cookies.get(COOKIE_DEVICE_ID)?.value;
  if (existing && existing.length >= 8) {
    return { deviceId: existing, isNew: false };
  }
  return { deviceId: crypto.randomUUID(), isNew: true };
}

export function applyDeviceCookie(res: NextResponse, req: NextRequest, deviceId: string): void {
  res.cookies.set(COOKIE_DEVICE_ID, deviceId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: getCookiePath(),
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
}

export function applyAuthCookies(
  res: NextResponse,
  req: NextRequest,
  tokens: { accessToken: string; refreshToken?: string; deviceId?: string },
): void {
  const secure = shouldUseSecureCookie(req);
  const path = getCookiePath();

  res.cookies.set(COOKIE_ACCESS_TOKEN, tokens.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path,
    maxAge: 60 * 60 * 12, // Short-lived cookie; backend enforces JWT exp and BFF rotates via refresh token
  });

  if (tokens.refreshToken) {
    res.cookies.set(COOKIE_REFRESH_TOKEN, tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path,
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  if (tokens.deviceId) {
    applyDeviceCookie(res, req, tokens.deviceId);
  }
}

export function clearAuthCookies(res: NextResponse, req: NextRequest): void {
  const secure = shouldUseSecureCookie(req);
  const path = getCookiePath();

  res.cookies.set(COOKIE_ACCESS_TOKEN, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path,
    maxAge: 0,
  });
  res.cookies.set(COOKIE_REFRESH_TOKEN, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path,
    maxAge: 0,
  });
}
