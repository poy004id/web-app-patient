'use client';

import { useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/Primitives';

/**
 * Preserves full target path + query string (e.g. `/daftar-periksa?preset=true&date=...`)
 * when redirecting unauthenticated visitors to `/masuk?next=...`, without rendering any protected UI.
 */
export function AuthRedirectGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const qs = searchParams.toString();
    const fullTarget = qs ? `${pathname}?${qs}` : pathname;
    const target = fullTarget && fullTarget.startsWith('/') ? fullTarget : '/';
    router.replace(`/masuk?next=${encodeURIComponent(target)}`);
  }, [pathname, router, searchParams]);

  return (
    <div className="mx-auto max-w-md py-12 space-y-3" aria-busy="true">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
