import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { getCookiePath, shouldUseSecureCookie } from './cookies';

export const COOKIE_PIN_VERIFIED = 'rsa_pin_ok';
export const PIN_COOKIE_TTL_SECONDS = 15 * 60; // 15 minutes

// Fallback per-process ephemeral secret when BFF_PIN_COOKIE_SECRET is not set in local dev
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.BFF_PIN_COOKIE_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  return EPHEMERAL_FALLBACK_SECRET;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createPinStepUpToken(deviceId: string, nowMs = Date.now()): string {
  const exp = nowMs + PIN_COOKIE_TTL_SECONDS * 1000;
  const payloadB64 = Buffer.from(JSON.stringify({ d: deviceId, exp }), 'utf8').toString(
    'base64url',
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyPinStepUpToken(
  token: string | undefined,
  deviceId: string,
  nowMs = Date.now(),
): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return false;

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      d?: string;
      exp?: number;
    };
    if (parsed.d !== deviceId) return false;
    if (typeof parsed.exp !== 'number' || parsed.exp <= nowMs) return false;
    return true;
  } catch {
    return false;
  }
}

export function applyPinStepUpCookie(
  res: NextResponse,
  req: NextRequest,
  deviceId: string,
): void {
  const token = createPinStepUpToken(deviceId);
  res.cookies.set(COOKIE_PIN_VERIFIED, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: getCookiePath(),
    maxAge: PIN_COOKIE_TTL_SECONDS,
  });
}

export function clearPinStepUpCookie(res: NextResponse, req: NextRequest): void {
  res.cookies.set(COOKIE_PIN_VERIFIED, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: getCookiePath(),
    maxAge: 0,
  });
}

/**
 * Returns true if the BFF upstream path exposes sensitive PHI, billing, payment, or chat data
 * that must be gated by a valid server-side PIN step-up cookie.
 */
export function requiresPinStepUp(segments: string[]): boolean {
  if (segments.length === 0) return false;
  const [first, second, third, fourth] = segments;

  // All medical record endpoints
  if (first === 'medical-record') return true;

  // Patient billing endpoints (except generic static bank instructions)
  if (first === 'patient' && second === 'billing' && third !== 'payment-instructions') {
    return true;
  }

  // Telemedicine payment, socket token, and specific room detail/messages/files
  if (first === 'telemedicine') {
    if (second === 'socket' && third === 'token') return true;
    if (second === 'request' && fourth === 'pay') return true;
    if (second === 'rooms' && Boolean(third)) return true;
  }

  return false;
}
