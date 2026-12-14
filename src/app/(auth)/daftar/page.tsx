'use client';

import React, { Suspense, useId, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppButton, AlertBanner, Card } from '@/components/ui/Primitives';
import { bffFetch } from '@/lib/api/client';
import { useInvalidateSession } from '@/lib/hooks/useSession';
import { sanitizeNextPath } from '@/lib/utils/navigation';
import { markPinVerified } from '@/lib/utils/pinStepUp';
import { useToast } from '@/components/providers/Providers';

function DaftarForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode'); // 'setup-pin' after Google sign-in, otherwise full register
  const isSetupPinOnly = mode === 'setup-pin';
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const phoneParam = searchParams.get('phone') || '';

  const invalidateSession = useInvalidateSession();
  const { showToast } = useToast();

  const nameId = useId();
  const emailId = useId();
  const pinId = useId();
  const confirmPinId = useId();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) {
      setError('PIN harus terdiri dari tepat 6 angka.');
      return;
    }
    if (pin !== confirmPin) {
      setError('Konfirmasi PIN tidak cocok. Silakan periksa kembali.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (isSetupPinOnly) {
        await bffFetch('/auth/setup-pin', {
          method: 'PATCH',
          body: { pin },
        });
        await invalidateSession();
        markPinVerified();
        showToast('PIN keamanan berhasil disimpan.', 'success');
        router.replace(nextPath);
        return;
      }

      const tempToken =
        typeof window !== 'undefined' ? sessionStorage.getItem('rsa_otp_temp_token') || '' : '';
      const phone =
        phoneParam ||
        (typeof window !== 'undefined' ? sessionStorage.getItem('rsa_otp_phone') || '' : '');

      if (!phone || !tempToken) {
        setError('Sesi verifikasi telah berakhir. Silakan minta kode verifikasi baru dari halaman masuk.');
        return;
      }
      if (name.trim().length < 2) {
        setError('Masukkan nama lengkap Anda.');
        return;
      }

      await bffFetch('/auth/register', {
        method: 'POST',
        body: {
          phone,
          name: name.trim(),
          email: email.trim() || undefined,
          tempToken,
          pin,
        },
        unwrap: false,
      });

      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('rsa_otp_temp_token');
        sessionStorage.removeItem('rsa_otp_phone');
      }

      await invalidateSession();
      markPinVerified();
      showToast('Pendaftaran akun berhasil. Silakan tautkan nomor rekam medis Anda.', 'success');
      router.replace(nextPath === '/' ? '/akun' : nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan akun. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4 md:py-8">
      <Card elevation="e1" className="space-y-6 p-6">
        <div className="space-y-1.5">
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">
            {isSetupPinOnly ? 'Buat PIN keamanan' : 'Lengkapi akun baru'}
          </h1>
          <p className="text-[13px] leading-[18px] text-text-secondary">
            {isSetupPinOnly
              ? 'Buat 6 digit PIN untuk melindungi akses rekam medis dan pendaftaran keluarga Anda.'
              : 'Isi identitas akun dan buat 6 digit PIN keamanan Anda.'}
          </p>
        </div>

        {error ? (
          <AlertBanner tone="danger" role="alert">
            {error}
          </AlertBanner>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isSetupPinOnly ? (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor={nameId}
                  className="block text-[14px] leading-5 font-semibold text-text-primary"
                >
                  Nama lengkap pemilik akun
                </label>
                <input
                  id={nameId}
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-[16px] text-text-primary placeholder:text-text-tertiary"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={emailId}
                  className="block text-[14px] leading-5 font-semibold text-text-primary"
                >
                  Email <span className="font-normal text-text-secondary">(opsional)</span>
                </label>
                <input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-[16px] text-text-primary placeholder:text-text-tertiary"
                />
              </div>
            </>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor={pinId}
              className="block text-[14px] leading-5 font-semibold text-text-primary"
            >
              PIN baru (6 angka)
            </label>
            <input
              id={pinId}
              name="new_pin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{6}"
              maxLength={6}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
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
              name="confirm_pin"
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
            {isSetupPinOnly ? 'Simpan PIN' : 'Selesaikan Pendaftaran'}
          </AppButton>
        </form>
      </Card>
    </div>
  );
}

export default function DaftarPage() {
  return (
    <Suspense>
      <DaftarForm />
    </Suspense>
  );
}
