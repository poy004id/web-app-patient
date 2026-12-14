'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { usePathname, useRouter } from 'next/navigation';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { AppButton } from '@/components/ui/Primitives';
import { SESSION_EXPIRED_EVENT } from '@/lib/api/events';
import { clearPinVerification } from '@/lib/utils/pinStepUp';

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastItem['tone']) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export const useToast = () => useContext(ToastContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [sessionExpiredOpen, setSessionExpiredOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const showToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  useEffect(() => {
    const onExpired = () => {
      clearPinVerification();
      queryClient.clear();
      setSessionExpiredOpen(true);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [queryClient]);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={queryClient}>
        <ToastContext.Provider value={{ showToast }}>
          {children}

          {/* Polite live region for toast feedback */}
          <div
            aria-live="polite"
            aria-atomic="true"
            className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4 md:bottom-6"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className="pointer-events-auto rounded-xl border border-border bg-text-primary px-4 py-3 text-[14px] leading-5 font-medium text-surface shadow-lg"
              >
                {t.message}
              </div>
            ))}
          </div>

          {/* SessionExpiredSheet parity with RSA-Online design-system.md §7 */}
          <ModalDialog
            open={sessionExpiredOpen}
            onClose={() => setSessionExpiredOpen(false)}
            title="Sesi Anda telah berakhir"
            description="Demi keamanan data medis Anda, silakan masuk kembali untuk melanjutkan di halaman ini."
          >
            <div className="pt-2">
              <AppButton
                fullWidth
                onClick={() => {
                  setSessionExpiredOpen(false);
                  const next = encodeURIComponent(pathname || '/');
                  router.push(`/masuk?next=${next}`);
                }}
              >
                Masuk kembali
              </AppButton>
            </div>
          </ModalDialog>
        </ToastContext.Provider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
