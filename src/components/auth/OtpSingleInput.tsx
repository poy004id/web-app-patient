'use client';

import React, { useEffect, useId, useRef } from 'react';

/**
 * Progressive single-input OTP field following Modern Web Guidance (`sms-otp-form`):
 * - Uses a single `<input type="text" inputmode="numeric" autocomplete="one-time-code">` (never split boxes or type="number").
 * - Integrates WebOTP API (`OTPCredential`) with `AbortController` cleanup across submit, resend, and unmount.
 */
export function OtpSingleInput({
  value,
  onChange,
  maxLength = 6,
  disabled,
  error,
  hintText = 'Masukkan 6 digit kode verifikasi yang dikirimkan ke nomor Anda.',
  onAutoCode,
}: {
  value: string;
  onChange: (val: string) => void;
  maxLength?: number;
  disabled?: boolean;
  error?: string | null;
  hintText?: string;
  onAutoCode?: (code: string) => void;
}) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (disabled || typeof window === 'undefined' || !('OTPCredential' in window)) {
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    (navigator.credentials as any)
      .get({ otp: { transport: ['sms'] }, signal: ac.signal })
      .then((otp: { code?: string } | null) => {
        if (otp?.code) {
          const digits = otp.code.replace(/\D/g, '').slice(0, maxLength);
          onChange(digits);
          onAutoCode?.(digits);
        }
      })
      .catch(() => {
        // Expected on manual submit, resend, or unmount abort
      });

    return () => {
      ac.abort();
    };
  }, [disabled, maxLength, onAutoCode, onChange]);

  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-[14px] leading-5 font-semibold text-text-primary">
        Kode verifikasi
      </label>
      <p id={hintId} className="text-[13px] leading-[18px] text-text-secondary">
        {hintText}
      </p>
      <input
        id={inputId}
        name="otp"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        pattern={`\\d{${maxLength}}`}
        maxLength={maxLength}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        value={value}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, maxLength);
          onChange(digits);
        }}
        placeholder="••••••"
        required
        className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-center font-mono text-[22px] font-bold tracking-[0.35em] text-text-primary tabular-nums placeholder:tracking-[0.25em] placeholder:text-text-tertiary"
      />
      {error ? (
        <p id={errorId} role="alert" className="text-[13px] leading-[18px] font-medium text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
