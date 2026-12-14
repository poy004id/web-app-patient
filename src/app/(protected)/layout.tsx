import React, { Suspense } from 'react';
import { cookies } from 'next/headers';
import { COOKIE_ACCESS_TOKEN, COOKIE_REFRESH_TOKEN } from '@/lib/bff/cookies';
import { AuthRedirectGuard } from '@/components/auth/AuthRedirectGuard';

export const dynamic = 'force-dynamic';

/**
 * Server-side auth boundary for all protected routes (/daftar-periksa, /agenda, /tagihan, /rekam-medis, /akun).
 * When no session cookies exist, never renders protected children and redirects while preserving `?next=`.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const hasSession =
    Boolean(cookieStore.get(COOKIE_ACCESS_TOKEN)?.value) ||
    Boolean(cookieStore.get(COOKIE_REFRESH_TOKEN)?.value);

  if (!hasSession) {
    return (
      <Suspense>
        <AuthRedirectGuard />
      </Suspense>
    );
  }

  return <>{children}</>;
}
