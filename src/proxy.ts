import { NextRequest, NextResponse } from 'next/server';
import { COOKIE_ACCESS_TOKEN, COOKIE_REFRESH_TOKEN } from '@/lib/bff/cookies';

const PROTECTED_PREFIXES = [
  '/daftar-periksa',
  '/agenda',
  '/telemedicine',
  '/tagihan',
  '/rekam-medis',
  '/akun',
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Server-side session gate (Next.js 16 proxy):
 * Redirects unauthenticated visitors away from protected patient portal routes before
 * any protected layout shell HTML is rendered, preserving `?next=` safely.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  const hasAccess = Boolean(req.cookies.get(COOKIE_ACCESS_TOKEN)?.value);
  const hasRefresh = Boolean(req.cookies.get(COOKIE_REFRESH_TOKEN)?.value);

  if (!hasAccess && !hasRefresh) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/masuk';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search || ''}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/daftar-periksa/:path*',
    '/agenda/:path*',
    '/telemedicine/:path*',
    '/tagihan/:path*',
    '/rekam-medis/:path*',
    '/akun/:path*',
  ],
};
