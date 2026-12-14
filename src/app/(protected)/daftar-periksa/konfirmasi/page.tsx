'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Check, CheckCircle2, Clock, Phone, ShieldCheck, Stethoscope, UserRound } from 'lucide-react';
import {
  AlertBanner,
  AppButton,
  Card,
  InfoRow,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { SafeHtmlView } from '@/components/ui/DateStrip';
import { OtpSingleInput } from '@/components/auth/OtpSingleInput';
import { bffFetch } from '@/lib/api/client';
import { useSession } from '@/lib/hooks/useSession';
import {
  type BookingDraft,
  clearBookingDraft,
  extractNumericPatientId,
  extractRegistrationId,
  getConsentTemplateCode,
  loadBookingDraft,
  saveBookingResult,
} from '@/lib/utils/booking';
import { formatFullDate, formatTimeRange } from '@/lib/utils/format';
import { normalizeIndonesianPhone } from '@/lib/utils/mask';
import { useToast } from '@/components/providers/Providers';

interface PayplanMasterItem {
  payplan_id: number;
  payplan_parent_id: number;
  payplan_nm: string;
  type?: string;
}

export default function KonfirmasiDaftarPeriksaPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { data: session } = useSession();

  const waInputId = useId();
  const consentCheckId = useId();

  const [draft] = useState<BookingDraft | null>(() => loadBookingDraft());
  const [waEdited, setWaEdited] = useState<string | null>(null);
  const waInput =
    waEdited !== null
      ? waEdited
      : (draft?.patient.phone || session?.user?.phone || '').replace(/^\+?62/, '0');
  const [consentChecked, setConsentChecked] = useState(false);

  const [preflightLoading, setPreflightLoading] = useState(false);
  const [activeError, setActiveError] = useState<{ message: string; code?: string } | null>(null);
  const [activeWarning, setActiveWarning] = useState<{ message: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [billingWarnDialog, setBillingWarnDialog] = useState<string | null>(null);
  const [pendingPayload, setPendingPayload] = useState<Record<string, any> | null>(null);

  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  useEffect(() => {
    if (!draft) {
      router.replace('/daftar-periksa');
    }
  }, [draft, router]);

  const payplansQuery = useQuery<PayplanMasterItem[]>({
    queryKey: ['admission-plan', 'payplans'],
    queryFn: async () => {
      const res = await bffFetch<any>('/admission-plan/payplans');
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.data)) return res.data;
      return [];
    },
    enabled: Boolean(draft),
  });

  const resolvedPayplan = useMemo(() => {
    if (!draft) return { payplan_parent_id: 1, payplan_id: 96, label: 'Umum' };
    if (draft.payer === 'bpjs') {
      if (draft.referral?.payplanParentId && draft.referral?.payplanId) {
        return {
          payplan_parent_id: draft.referral.payplanParentId,
          payplan_id: draft.referral.payplanId,
          label: 'BPJS Kesehatan',
        };
      }
      const matchBpjs = (payplansQuery.data ?? []).find(
        (p) =>
          p.type === 'bpjs' ||
          p.payplan_parent_id === 57 ||
          p.payplan_parent_id === 70 ||
          p.payplan_nm?.toLowerCase().includes('bpjs'),
      );
      return {
        payplan_parent_id: matchBpjs?.payplan_parent_id ?? 57,
        payplan_id: matchBpjs?.payplan_id ?? 102,
        label: matchBpjs?.payplan_nm ?? 'BPJS Kesehatan',
      };
    }

    const matchUmum = (payplansQuery.data ?? []).find(
      (p) =>
        p.type === 'umum' ||
        p.payplan_parent_id === 1 ||
        p.payplan_nm?.toLowerCase().includes('umum'),
    );
    return {
      payplan_parent_id: matchUmum?.payplan_parent_id ?? 1,
      payplan_id: matchUmum?.payplan_id ?? 96,
      label: matchUmum?.payplan_nm ?? 'Umum / Bayar Sendiri',
    };
  }, [draft, payplansQuery.data]);

  const templateCd = useMemo(
    () => getConsentTemplateCode(resolvedPayplan.payplan_parent_id, resolvedPayplan.payplan_id),
    [resolvedPayplan],
  );

  const consentQuery = useQuery<{ title?: string; template_inform?: string }>({
    queryKey: ['inform-consents', templateCd],
    queryFn: () => bffFetch(`/inform-consents/templates/${templateCd}`),
    enabled: Boolean(draft) && !activeError,
    staleTime: 86_400_000,
  });

  const buildBasePayload = () => {
    if (!draft) return null;
    const fullWa = normalizeIndonesianPhone(waInput, '+62');
    const payload: Record<string, any> = {
      schedule_id: draft.schedule.schedule_id,
      admission_dt: draft.selectedDate.slice(0, 10),
      payplan_parent_id: resolvedPayplan.payplan_parent_id,
      payplan_id: resolvedPayplan.payplan_id,
      wa_number: fullWa,
    };

    const regId = extractRegistrationId(draft.patient);
    const pid = extractNumericPatientId(draft.patient);
    if (regId) {
      payload.registration_id = regId;
    } else if (pid) {
      payload.patient_id = pid;
    }

    const nik = draft.patient.nik || draft.patient.NIK;
    if (nik) payload.nik = nik;

    if (draft.payer === 'bpjs' && draft.referral) {
      if (draft.referral.bpjsCardNo) payload.ins_pt_number = draft.referral.bpjsCardNo;
      if (draft.referral.insRefNumber) payload.ins_ref_number = draft.referral.insRefNumber;
      if (draft.referral.isOfflineUpload) payload.is_offline_upload = true;
    }

    return payload;
  };

  // Run Preflight automatically once draft, payplan, and valid WhatsApp number are ready
  useEffect(() => {
    if (!draft || payplansQuery.isLoading) return;
    const basePayload = buildBasePayload();
    if (!basePayload || !basePayload.wa_number || basePayload.wa_number.replace(/\D/g, '').length < 10) {
      return;
    }

    let cancelled = false;
    const run = async () => {
      setPreflightLoading(true);
      try {
        const data = await bffFetch<any>('/admission-plan/preflight', {
          method: 'POST',
          body: basePayload,
        });
        if (cancelled) return;
        setActiveError(data?.active_error || null);
        setActiveWarning(data?.active_warning || null);
      } catch (err) {
        if (cancelled) return;
        setActiveError({
          message:
            err instanceof Error
              ? err.message
              : 'Gagal memverifikasi persyaratan pendaftaran.',
        });
      } finally {
        if (!cancelled) setPreflightLoading(false);
      }
    };

    const timer = setTimeout(() => void run(), 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, resolvedPayplan.payplan_id, resolvedPayplan.payplan_parent_id, waInput]);

  const executeSubmit = async (payloadToSubmit: Record<string, any>) => {
    if (!draft) return;
    setSubmitting(true);
    try {
      const bodyToSend = { ...payloadToSubmit };
      if (
        !bodyToSend.confirm_only &&
        draft.payer === 'bpjs' &&
        draft.referral?.isOfflineUpload
      ) {
        if (draft.referral.kartubpjsDataUri) {
          bodyToSend.kartubpjs_file = draft.referral.kartubpjsDataUri;
        }
        if (draft.referral.suratrujukanDataUri) {
          bodyToSend.suratrujukan_file = draft.referral.suratrujukanDataUri;
        }
      }

      const resData = await bffFetch<any>('/admission-plan', {
        method: 'POST',
        body: bodyToSend,
      });

      if (!resData?.next_action) {
        const inner = resData?.data ?? resData ?? {};
        saveBookingResult({
          admissionId: String(inner.admission_id || inner.id || ''),
          bookingCode: String(inner.booking_code || inner.booking_cd || inner.admission_id || ''),
          noAntrean: String(inner.no_antrean || inner.queue_number || '-'),
          doctorName: inner.doctor_name || draft.schedule.dr_nm,
          clinicName: inner.clinic_name || draft.schedule.clinic_nm || draft.schedule.org_nm || '',
          dateStr: formatFullDate(inner.admission_dt || draft.selectedDate),
          jamPraktik:
            inner.jam_praktik ||
            formatTimeRange(draft.schedule.start_time, draft.schedule.stop_time),
          patientName: inner.patient_name || draft.patient.name || draft.patient.person_nm || '',
          patientRm:
            draft.patient.rm_number || draft.patient.mrn || draft.patient.no_rm || '-',
          payplanLabel: resolvedPayplan.label,
          isBpjs: draft.payer === 'bpjs',
          isPending: Boolean(inner.is_pending || draft.patient.isPending),
          message: inner.message || resData?.message || '',
        });
        clearBookingDraft();
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('rsa_preset_schedule');
        }
        await qc.invalidateQueries({ queryKey: ['appointments', 'active'] });
        router.replace('/daftar-periksa/berhasil');
        return;
      }

      const nextType = resData.next_action.type;
      if (nextType === 'CONSENT_REQUIRED') {
        const consentBody: Record<string, any> = {
          template_cd: templateCd,
          template_inform: consentQuery.data?.template_inform || '<p>Setuju</p>',
          is_approved: 1,
        };
        const regId = extractRegistrationId(draft.patient);
        const pid = extractNumericPatientId(draft.patient);
        if (regId) consentBody.registration_id = regId;
        else if (pid) consentBody.patient_id = pid;

        await bffFetch('/inform-consents/verify-consent', {
          method: 'POST',
          body: consentBody,
        }).catch(() => null);

        await executeSubmit({
          ...payloadToSubmit,
          confirm_only: false,
          force_continue: true,
        });
        return;
      }

      if (nextType === 'WARNING_BILLING') {
        setPendingPayload({
          ...payloadToSubmit,
          confirm_only: false,
          force_continue: true,
        });
        setBillingWarnDialog(
          resData.message || 'Terdapat catatan tagihan sebelumnya. Lanjutkan pendaftaran?',
        );
        setSubmitting(false);
        return;
      }

      if (nextType === 'VERIFICATION_REQUIRED') {
        setPendingPayload(payloadToSubmit);
        await bffFetch('/auth/send-otp', {
          method: 'POST',
          body: { phone: payloadToSubmit.wa_number, purpose: 'verify_phone' },
        }).catch(() => null);
        setOtpCode('');
        setOtpError(null);
        setOtpModalOpen(true);
        setSubmitting(false);
        return;
      }

      setSubmitting(false);
    } catch (err) {
      setSubmitting(false);
      setActiveError({
        message:
          err instanceof Error
            ? err.message
            : 'Pendaftaran gagal diproses. Silakan coba beberapa saat lagi.',
      });
    }
  };

  const handleConfirmClick = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = buildBasePayload();
    if (!base) return;
    if (base.wa_number.replace(/\D/g, '').length < 10) {
      showToast('Masukkan nomor WhatsApp konfirmasi yang valid.', 'warning');
      return;
    }
    if (!consentChecked) {
      showToast('Mohon centang persetujuan layanan terlebih dahulu.', 'warning');
      return;
    }
    await executeSubmit({
      ...base,
      confirm_only: true,
      force_continue: true,
    });
  };

  const handleVerifyWaOtp = async (code: string) => {
    if (!pendingPayload || code.length < 6) return;
    setOtpLoading(true);
    setOtpError(null);
    try {
      await bffFetch('/auth/verify-otp', {
        method: 'POST',
        body: {
          phone: pendingPayload.wa_number,
          otp: code,
          purpose: 'verify_phone',
        },
      });
      setOtpModalOpen(false);
      await executeSubmit({
        ...pendingPayload,
        confirm_only: false,
        force_continue: true,
      });
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Kode verifikasi tidak sesuai.');
      setOtpCode('');
    } finally {
      setOtpLoading(false);
    }
  };

  if (!draft) {
    return (
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <Skeleton className="h-48 w-full" />
        </div>
        <div className="hidden lg:col-span-4 lg:block">
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const consentTitle =
    consentQuery.data?.title ||
    (draft.payer === 'bpjs'
      ? 'Persetujuan Pasien BPJS Kesehatan'
      : 'Persetujuan Umum Rawat Jalan');

  const goBackToStep = (targetStep: 0 | 1 | 2) => {
    router.push(`/daftar-periksa?step=${targetStep}`);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-8">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => goBackToStep(2)}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali ubah jadwal</span>
          </button>
          <span className="text-[13px] font-medium text-text-secondary tabular-nums">
            Langkah 4 dari 4
          </span>
        </div>

        <nav aria-label="Tahap pendaftaran periksa">
          <ol role="list" className="grid grid-cols-4 gap-2">
            {(
              [
                { index: 0, label: '1. Pasien' },
                { index: 1, label: '2. Penjamin' },
                { index: 2, label: '3. Jadwal' },
              ] as const
            ).map((s) => (
              <li key={s.index}>
                <button
                  type="button"
                  onClick={() => goBackToStep(s.index)}
                  className="flex w-full items-center justify-between gap-1 rounded-xl border border-success-outline bg-success-bg px-2.5 py-2 text-left text-[12px] leading-4 font-semibold text-success-text transition-colors hover:brightness-95 cursor-pointer"
                >
                  <span className="truncate">{s.label}</span>
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
            <li
              aria-current="step"
              className="rounded-xl border border-primary bg-primary-container px-2.5 py-2 text-[12px] leading-4 font-semibold text-on-primary-container"
            >
              <span className="block truncate">4. Konfirmasi</span>
            </li>
          </ol>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[24px] leading-8 font-bold text-text-primary">
              Konfirmasi Daftar Periksa
            </h1>
            <p className="text-[14px] text-text-secondary">
              Periksa kembali rincian pasien, dokter, dan jadwal sebelum mengirim pendaftaran.
            </p>
          </div>
          {!preflightLoading && !activeError ? (
            <StatusChip
              tone="success"
              icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Jadwal siap didaftarkan
            </StatusChip>
          ) : null}
        </div>
      </div>

      {activeError ? (
        <AlertBanner tone="danger" role="alert" title="Tidak dapat melanjutkan pendaftaran">
          {activeError.message}
        </AlertBanner>
      ) : null}

      {activeWarning ? (
        <AlertBanner tone="warning" title="Perhatian">
          {activeWarning.message}
        </AlertBanner>
      ) : null}

      {/* Summary Card */}
      <Card elevation="e1" className="divide-y divide-border p-5">
        <InfoRow
          icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
          label="Nama Pasien"
          value={draft.patient.name || draft.patient.person_nm}
        />
        <InfoRow
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          label="Penjamin"
          value={
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone={draft.payer === 'bpjs' ? 'success' : 'info'}>
                {resolvedPayplan.label}
              </StatusChip>
              {draft.referral?.insRefNumber ? (
                <span className="font-mono text-[13px] text-text-secondary tabular-nums">
                  Rujukan: {draft.referral.insRefNumber}
                </span>
              ) : null}
            </div>
          }
        />
        <InfoRow
          icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
          label="Dokter & Poliklinik"
          value={
            <div>
              <p className="font-bold">{draft.schedule.dr_nm}</p>
              <p className="text-[13px] text-text-secondary">
                {draft.schedule.clinic_nm || draft.referral?.poliNama}
              </p>
            </div>
          }
        />
        <InfoRow
          icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
          label="Hari & Tanggal Periksa"
          value={formatFullDate(draft.selectedDate)}
        />
        <InfoRow
          icon={<Clock className="h-5 w-5" aria-hidden="true" />}
          label="Jam Praktik"
          value={
            <span className="tabular-nums">
              {formatTimeRange(draft.schedule.start_time, draft.schedule.stop_time)}
            </span>
          }
        />
      </Card>

      <form onSubmit={handleConfirmClick} className="space-y-4">
        {/* WhatsApp Number */}
        <Card className="space-y-2 p-4">
          <label
            htmlFor={waInputId}
            className="block text-[14px] font-semibold text-text-primary"
          >
            Nomor WhatsApp notifikasi antrean
          </label>
          <div className="relative">
            <Phone
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
              aria-hidden="true"
            />
            <input
              id={waInputId}
              type="tel"
              inputMode="tel"
              required
              value={waInput}
              onChange={(e) => setWaEdited(e.target.value)}
              placeholder="081234567890"
              className="min-h-[48px] w-full rounded-xl border border-border-strong bg-surface pl-10 pr-4 text-[16px] text-text-primary tabular-nums"
            />
          </div>
        </Card>

        {/* Informed Consent Box */}
        <Card className="space-y-3 p-4">
          <h2 className="text-[15px] font-bold text-text-primary">{consentTitle}</h2>
          {consentQuery.data?.template_inform ? (
            <div className="max-h-44 overflow-y-auto rounded-xl border border-border bg-surface-muted p-3">
              <SafeHtmlView html={consentQuery.data.template_inform} />
            </div>
          ) : null}

          <label
            htmlFor={consentCheckId}
            className="flex min-h-[48px] cursor-pointer items-start gap-3 pt-1 text-[14px] leading-5 text-text-primary"
          >
            <input
              id={consentCheckId}
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 rounded"
            />
            <span>
              Saya telah membaca, memahami, dan menyetujui ketentuan pendaftaran periksa rawat jalan di Rumah Sakit Akademik UGM.
            </span>
          </label>
        </Card>

        <AppButton
          type="submit"
          fullWidth
          loading={submitting || preflightLoading}
          disabled={Boolean(activeError) || !consentChecked}
        >
          Konfirmasi Daftar Periksa
        </AppButton>
      </form>

      {/* Billing Warning Confirmation Modal */}
      <ModalDialog
        open={Boolean(billingWarnDialog)}
        onClose={() => setBillingWarnDialog(null)}
        title="Peringatan Tagihan"
        description={billingWarnDialog || undefined}
      >
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row">
          <AppButton
            variant="secondary"
            fullWidth
            onClick={() => setBillingWarnDialog(null)}
          >
            Batal
          </AppButton>
          <AppButton
            fullWidth
            loading={submitting}
            onClick={() => {
              const nextPayload = pendingPayload;
              setBillingWarnDialog(null);
              if (nextPayload) void executeSubmit(nextPayload);
            }}
          >
            Tetap Lanjutkan
          </AppButton>
        </div>
      </ModalDialog>

      {/* WhatsApp OTP Verification Modal */}
      <ModalDialog
        open={otpModalOpen}
        onClose={() => setOtpModalOpen(false)}
        title="Verifikasi Nomor WhatsApp"
        description="Masukkan 6 digit kode verifikasi yang dikirimkan ke nomor WhatsApp pendaftaran."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleVerifyWaOtp(otpCode);
          }}
          className="space-y-4"
        >
          <OtpSingleInput
            value={otpCode}
            onChange={(v) => {
              setOtpCode(v);
              if (otpError) setOtpError(null);
              if (v.length === 6) void handleVerifyWaOtp(v);
            }}
            disabled={otpLoading}
            error={otpError}
          />
          <AppButton type="submit" fullWidth loading={otpLoading} disabled={otpCode.length < 6}>
            Verifikasi & Selesaikan Pendaftaran
          </AppButton>
        </form>
      </ModalDialog>
      </div>

      {/* RIGHT STICKY LIVE SUMMARY PANEL (Identical 12-col layout as /daftar-periksa — zero width shift) */}
      <aside className="hidden lg:sticky lg:top-20 lg:col-span-4 lg:block">
        <Card elevation="e1" className="space-y-4 p-5">
          <div className="border-b border-border pb-3">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-text-tertiary">
              Ringkasan Pendaftaran
            </p>
            <h2 className="mt-0.5 text-[17px] leading-6 font-bold text-text-primary">
              Daftar Periksa Rawat Jalan
            </h2>
          </div>

          <dl className="space-y-3.5 text-[14px]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <dt className="text-[12px] font-medium text-text-secondary">1. Pasien</dt>
                <dd className="mt-0.5 font-bold text-text-primary break-words">
                  {draft.patient.name || draft.patient.person_nm}
                </dd>
              </div>
              <button
                type="button"
                onClick={() => goBackToStep(0)}
                className="shrink-0 text-[12px] font-semibold text-primary hover:underline cursor-pointer"
              >
                Ganti
              </button>
            </div>

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <dt className="text-[12px] font-medium text-text-secondary">2. Penjamin</dt>
                <dd className="mt-0.5 font-semibold text-text-primary">{resolvedPayplan.label}</dd>
                {draft.payer === 'bpjs' && draft.referral ? (
                  <dd className="mt-1 text-[12px] text-text-secondary">
                    Poli Rujukan:{' '}
                    <strong className="text-text-primary">{draft.referral.poliNama}</strong>
                  </dd>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => goBackToStep(1)}
                className="shrink-0 text-[12px] font-semibold text-primary hover:underline cursor-pointer"
              >
                Ubah
              </button>
            </div>

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <dt className="text-[12px] font-medium text-text-secondary">
                  3. Poliklinik &amp; Jadwal
                </dt>
                <dd className="mt-0.5 font-semibold text-text-primary">
                  {draft.schedule.dr_nm}
                </dd>
                <dd className="text-[12px] text-text-secondary">
                  {draft.schedule.clinic_nm || draft.referral?.poliNama} ·{' '}
                  {formatFullDate(draft.selectedDate)}
                </dd>
              </div>
              <button
                type="button"
                onClick={() => goBackToStep(2)}
                className="shrink-0 text-[12px] font-semibold text-primary hover:underline cursor-pointer"
              >
                Ubah
              </button>
            </div>
          </dl>

          <div className="rounded-xl bg-surface-muted p-3 text-[12px] leading-4 text-text-secondary">
            Perlu mengubah data? Klik <strong>Ganti</strong> atau <strong>Ubah</strong> di atas—pilihan
            Anda sebelumnya tetap tersimpan.
          </div>
        </Card>
      </aside>
    </div>
  );
}
