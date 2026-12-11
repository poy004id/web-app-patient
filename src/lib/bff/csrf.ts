import { NextRequest, NextResponse } from 'next/server';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER_NAME = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'RSA-Web';

/**
 * Protects cookie-authenticated mutating BFF endpoints from cross-site form/fetch attacks:
 * 1. Requires custom header `X-Requested-With: RSA-Web` (triggers CORS preflight on cross-origin).
 * 2. When `Origin` header is present, verifies host matches request `Host` / `X-Forwarded-Host`.
 */
export function verifyCsrf(req: NextRequest): NextResponse | null {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    return null;
  }

  const requestedWith = req.headers.get(CSRF_HEADER_NAME);
  if (requestedWith !== CSRF_HEADER_VALUE) {
    return NextResponse.json(
      { message: 'Permintaan ditolak (header keamanan tidak valid).', code: 'CSRF_HEADER_MISSING' },
      { status: 403 },
    );
  }

  const origin = req.headers.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      const expectedHost = (
        req.headers.get('x-forwarded-host') ||
        req.headers.get('host') ||
        ''
      )
        .split(',')[0]
        .trim();

      if (expectedHost && originHost !== expectedHost) {
        return NextResponse.json(
          { message: 'Permintaan lintas domain tidak diizinkan.', code: 'CSRF_ORIGIN_MISMATCH' },
          { status: 403 },
        );
      }
    } catch {
      return NextResponse.json(
        { message: 'Origin permintaan tidak valid.', code: 'CSRF_INVALID_ORIGIN' },
        { status: 403 },
      );
    }
  }

  return null;
}
