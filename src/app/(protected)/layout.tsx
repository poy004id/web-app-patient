import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_ACCESS_TOKEN, COOKIE_REFRESH_TOKEN } from '@/lib/bff/cookies';

export const dynamic = 'force-dynamic';

/**
 * Server-side auth boundary for all protected routes (/daftar-periksa, /agenda, /akun).
 * Prevents rendering or caching any private UI when no session cookies are present.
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
    redirect('/masuk');
  }

  return <>{children}</>;
}
