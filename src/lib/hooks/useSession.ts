'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bffFetch } from '@/lib/api/client';
import type { UserProfile } from '@/lib/api/types';

export interface SessionState {
  authenticated: boolean;
  user: UserProfile | null;
}

export const SESSION_QUERY_KEY = ['auth', 'session'] as const;

export function useSession() {
  return useQuery<SessionState>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: () => bffFetch<SessionState>('/auth/session', { unwrap: false }),
    staleTime: 60_000,
  });
}

export function useInvalidateSession() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
}
