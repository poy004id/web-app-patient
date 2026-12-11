'use client';

import React, { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { AlertBanner, AppButton, Card, SegmentedControl } from '@/components/ui/Primitives';
import { OtpSingleInput } from '@/components/auth/OtpSingleInput';
import { bffFetch } from '@/lib/api/client';
import { useToast } from '@/components/providers/Providers';

type SearchTab = 'rm' | 'nik' | 'bpjs';

interface FoundPatientPreview {
  patientId: number;
  patientExtId?: string;
  name: string;
  gender?: string;
  birthDate?: string;
  phone?: string;
}

export function LinkExistingPatientDialog({
  open,
  onClose,
  onLinked,
}: {
  open: boolean;
  onClose: () => void;
  onLinked?: (patientId: number) => void;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const numberId = useId();
  const dobId = useId();

  const [tab, setTab] = useState<SearchTab>('rm');
  const [identifier, setIdentifier] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [relationType, setRelationType] = useState<'self' | 'other'>('self');

  const [stage, setStage] = useState<'search' | 'confirm' | 'otp'>('search');
  const [found, setFound] = useState<FoundPatientPreview | null>(null);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetAll = () => {
    setStage('search');
    setFound(null);
    setOtp('');
    setError(null);
    setLoading(false);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !birthDate) {
      setError('Mohon lengkapi nomor identitas dan tanggal lahir pasien.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await bffFetch<FoundPatientPreview>('/patient/search', {
        method: 'POST',
        body: {
          type: tab,
          value: identifier.trim(),
          birthDate,
        },
      });
      setFound(result);
      setStage('confirm');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Data pasien tidak ditemukan. Pastikan nomor dan tanggal lahir sesuai data RS.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendLinkOtp = async () => {
    if (!found) return;
    setLoading(true);
    setError(null);
    try {
      await bffFetch('/patient/send-otp', {
        method: 'POST',
        body: { patientId: found.patientId },
      });
      setStage('otp');
      showToast('Kode verifikasi dikirim ke nomor WhatsApp rekam medis pasien.', 'info');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim kode verifikasi ke nomor terdaftar pasien.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLink = async (code: string) => {
    if (!found || code.length < 6) return;
    setLoading(true);
    setError(null);
    try {
      await bffFetch('/patient/link', {
        method: 'POST',
        body: {
          patientId: found.patientId,
          relationType,
          otp: code,
        },
      });
      await qc.invalidateQueries({ queryKey: ['patients', 'linked'] });
      await qc.invalidateQueries({ queryKey: ['auth', 'session'] });
      showToast(`Rekam medis ${found.name} berhasil ditautkan.`, 'success');
      const linkedId = found.patientId;
      handleClose();
      onLinked?.(linkedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kode verifikasi tidak sesuai.');
      setOtp('');
    } finally {
      setLoading(false);
    }
  };

  const labelByTab: Record<SearchTab, { label: string; placeholder: string }> = {
    rm: { label: 'Nomor Rekam Medis (No. RM)', placeholder: 'Contoh: 01234567' },
    nik: { label: 'Nomor Induk Kependudukan (NIK 16 digit)', placeholder: '16 digit NIK KTP' },
    bpjs: { label: 'Nomor Kartu BPJS Kesehatan', placeholder: '13 digit nomor kartu BPJS' },
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      title="Tautkan rekam medis pasien"
      description="Hubungkan data pasien yang sudah pernah berobat di RSA UGM ke akun Anda."
    >
      <div className="space-y-4">
        {error ? (
          <AlertBanner tone="danger" role="alert">
            {error}
          </AlertBanner>
        ) : null}

        {stage === 'search' ? (
          <form onSubmit={handleSearch} className="space-y-4">
            <SegmentedControl<SearchTab>
              ariaLabel="Cari pasien berdasarkan"
              options={[
                { value: 'rm', label: 'No. RM' },
                { value: 'nik', label: 'NIK' },
                { value: 'bpjs', label: 'No. BPJS' },
              ]}
              value={tab}
              onChange={(next) => {
                setTab(next);
                setIdentifier('');
                setError(null);
              }}
            />

            <div className="space-y-1.5">
              <label
                htmlFor={numberId}
                className="block text-[14px] leading-5 font-semibold text-text-primary"
              >
                {labelByTab[tab].label}
              </label>
              <input
                id={numberId}
                type="text"
                inputMode="numeric"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={labelByTab[tab].placeholder}
                className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-[16px] text-text-primary tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={dobId}
                className="block text-[14px] leading-5 font-semibold text-text-primary"
              >
                Tanggal lahir pasien
              </label>
              <input
                id={dobId}
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface px-4 text-[16px] text-text-primary tabular-nums"
              />
            </div>

            <AppButton type="submit" fullWidth loading={loading}>
              Cari Pasien
            </AppButton>
          </form>
        ) : null}

        {stage === 'confirm' && found ? (
          <div className="space-y-4">
            <Card className="space-y-2 bg-surface-muted">
              <p className="text-[12px] font-medium text-text-secondary">Data pasien ditemukan</p>
              <p className="text-[17px] leading-6 font-bold text-text-primary">{found.name}</p>
              {found.phone ? (
                <p className="text-[13px] text-text-secondary tabular-nums">
                  WhatsApp terdaftar: <strong className="text-text-primary">{found.phone}</strong>
                </p>
              ) : null}
            </Card>

            <fieldset className="space-y-2">
              <legend className="text-[14px] leading-5 font-semibold text-text-primary">
                Pasien ini adalah:
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { val: 'self', label: 'Diri sendiri (Utama)' },
                    { val: 'other', label: 'Anggota keluarga' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.val}
                    className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-[14px] font-medium text-text-primary"
                  >
                    <input
                      type="radio"
                      name="relationType"
                      value={item.val}
                      checked={relationType === item.val}
                      onChange={() => setRelationType(item.val)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-col gap-2 sm:flex-row">
              <AppButton variant="secondary" fullWidth onClick={() => setStage('search')}>
                Cari Ulang
              </AppButton>
              <AppButton fullWidth loading={loading} onClick={handleSendLinkOtp}>
                Kirim Kode Verifikasi
              </AppButton>
            </div>
          </div>
        ) : null}

        {stage === 'otp' && found ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleVerifyLink(otp);
            }}
            className="space-y-4"
          >
            <OtpSingleInput
              value={otp}
              onChange={(val) => {
                setOtp(val);
                if (error) setError(null);
                if (val.length === 6) void handleVerifyLink(val);
              }}
              disabled={loading}
              hintText={`Masukkan 6 digit kode verifikasi yang dikirim ke nomor WhatsApp pasien (${found.phone || 'terdaftar'}).`}
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <AppButton variant="secondary" fullWidth onClick={handleSendLinkOtp} disabled={loading}>
                Kirim Ulang
              </AppButton>
              <AppButton type="submit" fullWidth loading={loading} disabled={otp.length < 6}>
                Tautkan Pasien
              </AppButton>
            </div>
          </form>
        ) : null}
      </div>
    </ModalDialog>
  );
}
