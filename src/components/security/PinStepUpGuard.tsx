'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { AlertBanner, AppButton, Card } from '@/components/ui/Primitives';
import { ApiError, bffFetch } from '@/lib/api/client';
import { PIN_REQUIRED_EVENT } from '@/lib/api/events';
import { clearPinVerification, isPinVerified, markPinVerified } from '@/lib/utils/pinStepUp';

/**
 * Smart Step-Up Authentication Guard for sensitive PHI & Billing routes (/tagihan, /rekam-medis):
 * - Automatically bypassed for 15 minutes if the user just signed in with PIN or verified PIN in this tab.
 * - Withholds rendering and API queries of sensitive children until PIN is verified via `POST /auth/verify-pin`.
 * - Automatically re-locks if the tab remains idle past the 15-minute window.
 */
export function PinStepUpGuard({
  sectionLabel,
  children,
}: {
  sectionLabel: string;
  children: React.ReactNode;
}) {
  const pinId = useId();
  const [unlocked, setUnlocked] = useState<boolean>(() => isPinVerified());
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);

  // Auto-relock if tab stays idle past TTL or if server BFF rejects with PIN_REQUIRED
  useEffect(() => {
    const handleServerPinRequired = () => {
      clearPinVerification();
      setUnlocked(false);
    };
    window.addEventListener(PIN_REQUIRED_EVENT, handleServerPinRequired);
    return () => window.removeEventListener(PIN_REQUIRED_EVENT, handleServerPinRequired);
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    const timer = setInterval(() => {
      if (!isPinVerified()) {
        setUnlocked(false);
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [unlocked]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const t = setInterval(() => setLockSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [lockSeconds]);

  const submitPin = async (value: string) => {
    if (value.length !== 6 || lockSeconds > 0 || loading) return;
    setLoading(true);
    setError(null);
    try {
      await bffFetch('/auth/verify-pin', {
        method: 'POST',
        body: { pin: value },
      });
      markPinVerified();
      setPin('');
      setUnlocked(true);
    } catch (err) {
      setPin('');
      if (err instanceof ApiError) {
        const payload = err.data?.data ?? err.data ?? {};
        if (err.status === 429) {
          setLockSeconds(Number(payload.cooldown) > 0 ? Number(payload.cooldown) : 60);
          setError(null);
          return;
        }
        if (err.status === 401 && typeof payload.attemptsLeft === 'number') {
          setError(`PIN salah. Sisa ${payload.attemptsLeft} percobaan.`);
          return;
        }
        setError(err.message || 'PIN keamanan tidak sesuai.');
      } else {
        setError('Gagal memverifikasi PIN. Silakan coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (unlocked) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card elevation="e1" className="space-y-5 p-6">
        <div className="flex flex-col items-center space-y-2 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-container text-primary">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-[22px] leading-7 font-bold text-text-primary">
            Verifikasi PIN Keamanan
          </h1>
          <p className="text-[13px] leading-5 text-text-secondary">
            Demi menjaga privasi data {sectionLabel} Anda, masukkan 6 digit PIN keamanan akun Anda. Verifikasi ini berlaku selama 15&nbsp;menit di tab ini.
          </p>
        </div>

        {lockSeconds > 0 ? (
          <AlertBanner tone="warning" role="alert" title="Terlalu banyak percobaan">
            Silakan tunggu <strong className="tabular-nums">{lockSeconds}&nbsp;detik</strong> sebelum mencoba kembali.
          </AlertBanner>
        ) : null}

        {error ? (
          <AlertBanner tone="danger" role="alert">
            {error}
          </AlertBanner>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPin(pin);
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor={pinId}
              className="block text-[14px] font-semibold text-text-primary"
            >
              PIN keamanan (6 digit)
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                aria-hidden="true"
              />
              <input
                id={pinId}
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="current-password"
                pattern="\d{6}"
                maxLength={6}
                disabled={loading || lockSeconds > 0}
                value={pin}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPin(digits);
                  if (error) setError(null);
                  if (digits.length === 6) void submitPin(digits);
                }}
                placeholder="••••••"
                required
                autoFocus
                className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface pl-10 pr-12 text-center font-mono text-[22px] font-bold tracking-[0.35em] text-text-primary tabular-nums"
              />
              <button
                type="button"
                aria-pressed={showPin}
                aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                onClick={() => setShowPin((s) => !s)}
                className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-muted cursor-pointer"
              >
                {showPin ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <AppButton
            type="submit"
            fullWidth
            loading={loading}
            disabled={pin.length !== 6 || lockSeconds > 0}
          >
            Lanjutkan
          </AppButton>
        </form>

        <div className="text-center">
          <Link
            href="/lupa-pin"
            className="inline-flex min-h-[44px] items-center px-3 text-[13px] font-semibold text-primary hover:underline"
          >
            Lupa PIN?
          </Link>
        </div>
      </Card>
    </div>
  );
}
