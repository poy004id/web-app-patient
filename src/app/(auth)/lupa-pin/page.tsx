'use client';

import React, { Suspense, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AppButton, AlertBanner, Card } from '@/components/ui/Primitives';
import { bffFetch } from '@/lib/api/client';
import { normalizeIndonesianPhone } from '@/lib/utils/mask';
import { sanitizeNextPath } from '@/lib/utils/navigation';
import { useToast } from '@/components/providers/Providers';

function LupaPinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const step = searchParams.get('step') === 'reset' ? 'reset' : 'request';
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const initialPhone = searchParams.get('phone') || '';
  const { showToast } = useToast();

  const phoneId = useId();
  const pinId = useId();
  const confirmPinId = useId();

  const [phoneInput, setPhoneInput] = useState(initialPhone.replace(/^\+62/, '0'));
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullPhone = normalizeIndonesianPhone(phoneInput, '+62');
    if (fullPhone.replace(/\D/g, '').length < 10) {
      setError('Masukkan nomor WhatsApp terdaftar yang valid.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await bffFetch<{ cooldownSeconds?: number }>('/auth/send-otp', {
        method: 'POST',
        body: { phone: fullPhone, purpose: 'forgot_pin' },
      });
      const qs = new URLSearchParams({
        phone: fullPhone,
        purpose: 'forgot_pin',
        cooldown: String(res?.cooldownSeconds || 60),
        next: nextPath,
      });
      router.push(`/verifikasi-otp?${qs.toString()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim kode verifikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(newPin)) {
      setError('PIN baru harus terdiri dari 6 angka.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('Konfirmasi PIN tidak cocok.');
      return;
    }

    const tempToken =
      typeof window !== 'undefined' ? sessionStorage.getItem('rsa_otp_temp_token') || '' : '';
    const phone =
      initialPhone ||
      (typeof window !== 'undefined' ? sessionStorage.getItem('rsa_otp_phone') || '' : '');

    if (!tempToken || !phone) {
      setError('Sesi verifikasi telah berakhir. Silakan minta kode verifikasi baru.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await bffFetch('/auth/forgot-pin', {
        method: 'POST',
        body: {
          phone,
          tempToken,
          newPin,
          pin: newPin,
        },
      });
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('rsa_otp_temp_token');
        sessionStorage.removeItem('rsa_otp_phone');
      }
      showToast('PIN berhasil diatur ulang. Silakan masuk dengan PIN baru Anda.', 'success');
      router.replace(`/masuk/pin?phone=${encodeURIComponent(phone)}&next=${encodeURIComponent(nextPath)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur ulang PIN.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4 md:py-8">
      <Card elevation="e1" className="space-y-6 p-6">
        <div className="space-y-2">
          <Link
            href="/masuk"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali ke halaman masuk</span>
          </Link>
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">
            {step === 'reset' ? 'Atur PIN baru' : 'Atur ulang PIN'}
          </h1>
          <p className="text-[13px] leading-[18px] text-text-secondary">
            {step === 'reset'
              ? 'Masukkan 6 digit PIN baru untuk akun Anda.'
              : 'Kami akan mengirimkan kode verifikasi ke WhatsApp terdaftar Anda.'}
          </p>
        </div>

        {error ? (
          <AlertBanner tone="danger" role="alert">
            {error}
          </AlertBanner>
        ) : null}

        {step === 'request' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={phoneId}
                className="block text-[14px] leading-5 font-semibold text-text-primary"
              >
                Nomor WhatsApp terdaftar
              </label>
              <input
                id={phoneId}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="081234567890"
                className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-[16px] text-text-primary tabular-nums"
              />
            </div>
            <AppButton type="submit" fullWidth loading={loading}>
              Kirim Kode Verifikasi
            </AppButton>
          </form>
        ) : (
          <form onSubmit={handleResetPin} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={pinId}
                className="block text-[14px] leading-5 font-semibold text-text-primary"
              >
                PIN baru (6 angka)
              </label>
              <input
                id={pinId}
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                pattern="\d{6}"
                maxLength={6}
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-center font-mono text-[20px] font-bold tracking-[0.35em] text-text-primary tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor={confirmPinId}
                className="block text-[14px] leading-5 font-semibold text-text-primary"
              >
                Ulangi PIN baru
              </label>
              <input
                id={confirmPinId}
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                pattern="\d{6}"
                maxLength={6}
                required
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-center font-mono text-[20px] font-bold tracking-[0.35em] text-text-primary tabular-nums"
              />
            </div>
            <AppButton type="submit" fullWidth loading={loading}>
              Simpan PIN Baru
            </AppButton>
          </form>
        )}
      </Card>
    </div>
  );
}

export default function LupaPinPage() {
  return (
    <Suspense>
      <LupaPinContent />
    </Suspense>
  );
}
