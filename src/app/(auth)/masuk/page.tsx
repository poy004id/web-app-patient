'use client';

import React, { Suspense, useId, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Phone } from 'lucide-react';
import { AppButton, AlertBanner, Card } from '@/components/ui/Primitives';
import { ApiError, bffFetch } from '@/lib/api/client';
import { normalizeIndonesianPhone } from '@/lib/utils/mask';
import { getGoogleWebFirebaseIdToken, isFirebaseConfigured } from '@/lib/firebase/client';
import { useInvalidateSession } from '@/lib/hooks/useSession';
import { useToast } from '@/components/providers/Providers';

function MasukForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/';
  const invalidateSession = useInvalidateSession();
  const { showToast } = useToast();

  const phoneInputId = useId();
  const phoneHintId = useId();

  const [phoneInput, setPhoneInput] = useState(searchParams.get('phone') || '');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const googleEnabled = isFirebaseConfigured();

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullPhone = normalizeIndonesianPhone(phoneInput, '+62');
    if (fullPhone.replace(/\D/g, '').length < 10) {
      setError('Masukkan nomor HP aktif yang valid (contoh: 081234567890).');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await bffFetch<{ cooldownSeconds?: number }>('/auth/send-otp', {
        method: 'POST',
        body: { phone: fullPhone, purpose: 'register' },
      });
      const qs = new URLSearchParams({
        phone: fullPhone,
        purpose: 'register',
        cooldown: String(res?.cooldownSeconds || 60),
        next: nextPath,
      });
      router.push(`/verifikasi-otp?${qs.toString()}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Account already exists -> proceed to PIN verification
        const qs = new URLSearchParams({ phone: fullPhone, next: nextPath });
        router.push(`/masuk/pin?${qs.toString()}`);
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Gagal mengirim kode verifikasi. Silakan coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setError(null);
    try {
      const idToken = await getGoogleWebFirebaseIdToken();
      const res = await bffFetch<{
        authenticated: boolean;
        hasPin?: boolean;
        isNewUser?: boolean;
      }>('/auth/firebase-login', {
        method: 'POST',
        body: { idToken },
        unwrap: false,
      });

      await invalidateSession();

      if (res.hasPin === false || res.isNewUser === true) {
        showToast('Silakan buat PIN 6 digit untuk mengamankan akun Anda.', 'info');
        router.replace(`/daftar?mode=setup-pin&next=${encodeURIComponent(nextPath)}`);
        return;
      }

      showToast('Berhasil masuk dengan akun Google.', 'success');
      router.replace(nextPath);
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code.includes('popup-closed-by-user') || code.includes('cancelled')) {
        return;
      }
      setError(err?.message || 'Gagal masuk menggunakan akun Google.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4 md:py-8">
      <Card elevation="e1" className="space-y-6 p-6">
        <div className="space-y-1.5">
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">Masuk atau daftar</h1>
          <p className="text-[13px] leading-[18px] text-text-secondary">
            Masukkan nomor WhatsApp Anda. Jika sudah terdaftar, Anda akan diminta memasukkan PIN.
          </p>
        </div>

        {error ? (
          <AlertBanner tone="danger" role="alert">
            {error}
          </AlertBanner>
        ) : null}

        <form onSubmit={handlePhoneSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={phoneInputId}
              className="block text-[14px] leading-5 font-semibold text-text-primary"
            >
              Nomor WhatsApp / HP
            </label>
            <p id={phoneHintId} className="text-[12px] leading-4 text-text-secondary">
              Gunakan nomor yang terhubung dengan WhatsApp untuk menerima kode verifikasi.
            </p>
            <div className="flex items-stretch gap-2">
              <span className="flex min-h-[52px] items-center rounded-xl border border-border-strong bg-surface-muted px-3.5 text-[15px] font-semibold text-text-primary tabular-nums">
                +62
              </span>
              <div className="relative flex-1">
                <Phone
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                  aria-hidden="true"
                />
                <input
                  id={phoneInputId}
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  aria-describedby={phoneHintId}
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="81234567890"
                  required
                  className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface pl-10 pr-4 text-[16px] text-text-primary tabular-nums placeholder:text-text-tertiary"
                />
              </div>
            </div>
          </div>

          <AppButton type="submit" fullWidth loading={loading} disabled={googleLoading}>
            Lanjutkan
          </AppButton>
        </form>

        <div className="relative flex items-center py-1">
          <div className="grow border-t border-border" />
          <span className="mx-3 shrink text-[12px] font-medium text-text-tertiary">atau</span>
          <div className="grow border-t border-border" />
        </div>

        <div className="space-y-2">
          <AppButton
            variant="secondary"
            fullWidth
            loading={googleLoading}
            disabled={loading || !googleEnabled}
            onClick={handleGoogleLogin}
          >
            Masuk dengan Google
          </AppButton>
          {!googleEnabled ? (
            <p className="text-center text-[12px] leading-4 text-text-tertiary">
              Login Google akan aktif otomatis setelah variabel Firebase Web diisi di <code>.env.local</code>.
            </p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

export default function MasukPage() {
  return (
    <Suspense>
      <MasukForm />
    </Suspense>
  );
}
