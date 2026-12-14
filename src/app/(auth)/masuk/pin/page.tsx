'use client';

import React, { Suspense, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { AppButton, AlertBanner, Card } from '@/components/ui/Primitives';
import { ApiError, bffFetch } from '@/lib/api/client';
import { maskPhone } from '@/lib/utils/mask';
import { sanitizeNextPath } from '@/lib/utils/navigation';
import { markPinVerified } from '@/lib/utils/pinStepUp';
import { useInvalidateSession } from '@/lib/hooks/useSession';
import { useToast } from '@/components/providers/Providers';

function PinLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const phone = searchParams.get('phone') || '';
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const invalidateSession = useInvalidateSession();
  const { showToast } = useToast();

  const pinId = useId();
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    if (!phone) {
      router.replace('/masuk');
    }
  }, [phone, router]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const t = setInterval(() => {
      setLockSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [lockSeconds]);

  const submitPin = async (pinValue: string) => {
    if (pinValue.length !== 6 || lockSeconds > 0) return;
    setLoading(true);
    setError(null);
    try {
      await bffFetch('/auth/login', {
        method: 'POST',
        body: { phone, pin: pinValue },
        unwrap: false,
      });
      await invalidateSession();
      markPinVerified();
      showToast('Berhasil masuk.', 'success');
      router.replace(nextPath);
    } catch (err) {
      setPin('');
      if (err instanceof ApiError) {
        const payload = err.data?.data ?? err.data ?? {};
        if (err.status === 429) {
          const cd = Number(payload.cooldown) > 0 ? Number(payload.cooldown) : 60;
          setLockSeconds(cd);
          setError(null);
          return;
        }
        if (err.status === 401 && typeof payload.attemptsLeft === 'number') {
          setError(`PIN salah. Sisa ${payload.attemptsLeft} percobaan.`);
          return;
        }
        setError(err.message || 'PIN yang Anda masukkan salah.');
      } else {
        setError('Gagal memverifikasi PIN. Silakan coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4 md:py-8">
      <Card elevation="e1" className="space-y-6 p-6">
        <div className="space-y-2">
          <Link
            href={`/masuk?next=${encodeURIComponent(nextPath)}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Ganti nomor</span>
          </Link>
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">Masukkan PIN</h1>
          <p className="text-[13px] leading-[18px] text-text-secondary">
            Akun terdaftar untuk nomor <strong className="text-text-primary tabular-nums">{maskPhone(phone)}</strong>.
          </p>
        </div>

        {lockSeconds > 0 ? (
          <AlertBanner tone="warning" role="alert" title="Terlalu banyak percobaan">
            Silakan tunggu <strong className="tabular-nums">{lockSeconds}&nbsp;detik</strong> sebelum mencoba kembali, atau gunakan fitur Lupa PIN.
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
              className="block text-[14px] leading-5 font-semibold text-text-primary"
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
                name="pin"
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
                  if (digits.length === 6) {
                    void submitPin(digits);
                  }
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
            Masuk
          </AppButton>
        </form>

        <div className="text-center">
          <Link
            href={`/lupa-pin?phone=${encodeURIComponent(phone)}&next=${encodeURIComponent(nextPath)}`}
            className="inline-flex min-h-[48px] items-center px-3 text-[14px] font-semibold text-primary hover:underline"
          >
            Lupa PIN?
          </Link>
        </div>
      </Card>
    </div>
  );
}

export default function PinLoginPage() {
  return (
    <Suspense>
      <PinLoginForm />
    </Suspense>
  );
}
