'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AppButton, Card } from '@/components/ui/Primitives';
import { OtpSingleInput } from '@/components/auth/OtpSingleInput';
import { bffFetch } from '@/lib/api/client';
import { maskPhone } from '@/lib/utils/mask';
import { sanitizeNextPath } from '@/lib/utils/navigation';
import { useToast } from '@/components/providers/Providers';

function VerifikasiOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const phone = searchParams.get('phone') || '';
  const purpose = searchParams.get('purpose') || 'register';
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const initialCooldown = Number(searchParams.get('cooldown') || 60);
  const { showToast } = useToast();

  const [otp, setOtp] = useState('');
  const [timer, setTimer] = useState(initialCooldown > 0 ? initialCooldown : 60);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!phone) router.replace('/masuk');
  }, [phone, router]);

  useEffect(() => {
    if (timer <= 0) return;
    const t = setInterval(() => setTimer((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [timer]);

  const verifyCode = useCallback(
    async (code: string) => {
      if (!phone || code.length < 6) return;
      setLoading(true);
      setError(null);
      try {
        const res = await bffFetch<{ tempToken: string }>('/auth/verify-otp', {
          method: 'POST',
          body: { phone, otp: code, purpose },
        });
        const tempToken = res?.tempToken || '';
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('rsa_otp_temp_token', tempToken);
          sessionStorage.setItem('rsa_otp_phone', phone);
        }

        if (purpose === 'forgot_pin') {
          router.replace(`/lupa-pin?step=reset&phone=${encodeURIComponent(phone)}&next=${encodeURIComponent(nextPath)}`);
        } else {
          router.replace(`/daftar?phone=${encodeURIComponent(phone)}&next=${encodeURIComponent(nextPath)}`);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Kode verifikasi salah atau telah kedaluwarsa.',
        );
        setOtp('');
      } finally {
        setLoading(false);
      }
    },
    [nextPath, phone, purpose, router],
  );

  const handleResend = async () => {
    if (timer > 0 || resending || !phone) return;
    setResending(true);
    setError(null);
    try {
      const res = await bffFetch<{ cooldownSeconds?: number }>('/auth/send-otp', {
        method: 'POST',
        body: { phone, purpose },
      });
      setTimer(res?.cooldownSeconds || 60);
      setOtp('');
      showToast('Kode verifikasi baru telah dikirimkan ke WhatsApp Anda.', 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim ulang kode verifikasi.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4 md:py-8">
      <Card elevation="e1" className="space-y-6 p-6">
        <div className="space-y-2">
          <Link
            href={`/masuk?phone=${encodeURIComponent(phone)}&next=${encodeURIComponent(nextPath)}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali</span>
          </Link>
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">
            Verifikasi nomor WhatsApp
          </h1>
          <p className="text-[13px] leading-[18px] text-text-secondary">
            Kode verifikasi telah dikirim ke{' '}
            <strong className="text-text-primary tabular-nums">{maskPhone(phone)}</strong>.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void verifyCode(otp);
          }}
          className="space-y-5"
        >
          <OtpSingleInput
            value={otp}
            onChange={(val) => {
              setOtp(val);
              if (error) setError(null);
              if (val.length === 6) {
                void verifyCode(val);
              }
            }}
            onAutoCode={(code) => {
              if (code.length === 6) void verifyCode(code);
            }}
            disabled={loading}
            error={error}
          />

          <AppButton type="submit" fullWidth loading={loading} disabled={otp.length < 6}>
            Verifikasi
          </AppButton>
        </form>

        <div className="text-center">
          {timer > 0 ? (
            <p className="text-[13px] text-text-secondary tabular-nums">
              Kirim ulang kode dalam <strong>{timer}&nbsp;detik</strong>
            </p>
          ) : (
            <AppButton variant="text" size="md" loading={resending} onClick={handleResend}>
              Kirim ulang kode verifikasi
            </AppButton>
          )}
        </div>
      </Card>
    </div>
  );
}

export default function VerifikasiOtpPage() {
  return (
    <Suspense>
      <VerifikasiOtpContent />
    </Suspense>
  );
}
