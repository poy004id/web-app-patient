'use client';

import React, { Suspense, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  ChevronRight,
  CreditCard,
  Receipt,
  Search,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import clsx from 'clsx';
import {
  AlertBanner,
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { DateStrip } from '@/components/ui/DateStrip';
import { ScheduleCardItem } from '@/components/schedule/ScheduleCardItem';
import { LinkExistingPatientDialog } from '@/components/patient/LinkExistingPatientDialog';
import { BpjsReferralSelectDialog } from '@/components/booking/BpjsReferralSelectDialog';
import { BpjsReferralAccordionStrip } from '@/components/booking/BpjsReferralAccordionStrip';
import { bffFetch } from '@/lib/api/client';
import type {
  ActiveAppointment,
  BillingGate,
  ClinicSchedule,
  DoctorMenu,
  DoctorScheduleDetail,
  LinkedPatient,
  Organization,
  ScheduleRangeResponse,
} from '@/lib/api/types';
import {
  type BpjsReferralSelection,
  extractNumericPatientId,
  isPendingPatientKey,
  isRejectedPatient,
  loadBookingDraft,
  type PayerType,
  saveBookingDraft,
} from '@/lib/utils/booking';
import { formatCardDate, formatRupiah, formatTimeRange } from '@/lib/utils/format';
import { maskRm } from '@/lib/utils/mask';

const WIZARD_STEPS = [
  { index: 0, short: '1. Pasien', title: 'Siapa yang akan periksa?' },
  { index: 1, short: '2. Penjamin', title: 'Pilih jenis penjamin' },
  { index: 2, short: '3. Jadwal', title: 'Pilih dokter dan jadwal' },
  { index: 3, short: '4. Konfirmasi', title: 'Konfirmasi pendaftaran' },
] as const;

function DaftarPeriksaWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const clinicSearchId = useId();
  const doctorSearchId = useId();

  const preselectedPatientParam = searchParams.get('patientId');
  const isPresetParam = searchParams.get('preset') === 'true';
  const stepParam = searchParams.get('step');
  const initialStepFromUrl =
    stepParam === '0' || stepParam === '1' || stepParam === '2' ? Number(stepParam) : null;

  // Hydrate previous draft so Back / "Ubah" from /konfirmasi preserves all choices
  const [savedDraft] = useState(() => loadBookingDraft());

  const [manualStep, setManualStep] = useState<number | null>(initialStepFromUrl);
  const [patientId, setPatientId] = useState<string | null>(
    preselectedPatientParam ?? (savedDraft?.patient?.id ? String(savedDraft.patient.id) : null),
  );
  const [payer, setPayer] = useState<PayerType>(savedDraft?.payer ?? 'umum');
  const [referral, setReferral] = useState<BpjsReferralSelection | null>(
    savedDraft?.referral ?? null,
  );
  const [referralDialogOpen, setReferralDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // Step 3 schedule state
  const [scheduleMode, setScheduleMode] = useState<'poli' | 'dokter'>(
    savedDraft?.scheduleMode ?? 'poli',
  );
  const [clinicKeyword, setClinicKeyword] = useState('');
  const [doctorKeyword, setDoctorKeyword] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(
    savedDraft?.selectedOrgId ?? null,
  );
  const [pickedDoctor, setPickedDoctor] = useState<DoctorMenu | null>(null);
  const [week, setWeek] = useState(1);
  const [dateIndex, setDateIndex] = useState(0);

  // Preset schedule handoff from /jadwal-dokter (lazy client init)
  const [presetData] = useState<{
    schedule: ClinicSchedule;
    selectedDate: string;
  } | null>(() => {
    if (!isPresetParam || typeof window === 'undefined') return null;
    const raw = sessionStorage.getItem('rsa_preset_schedule');
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  });

  const patientsQuery = useQuery<LinkedPatient[]>({
    queryKey: ['patients', 'linked'],
    queryFn: () => bffFetch<LinkedPatient[]>('/patient/linked'),
  });

  const activeApptsQuery = useQuery<ActiveAppointment[]>({
    queryKey: ['appointments', 'active'],
    queryFn: () => bffFetch<ActiveAppointment[]>('/patient/appointments/active'),
  });

  const hasPendingActiveBooking = (p: LinkedPatient) =>
    Boolean(p.isPending && p.registrationId) &&
    (activeApptsQuery.data ?? []).some(
      (a) => a.is_pending && Number(a.registration_id) === Number(p.registrationId),
    );

  const selectablePatients = useMemo(
    () =>
      (patientsQuery.data ?? []).filter(
        (p) => !isRejectedPatient(p) && !hasPendingActiveBooking(p),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [patientsQuery.data, activeApptsQuery.data],
  );

  const selectedPatient = useMemo(
    () =>
      selectablePatients.find((p) => String(p.id) === String(patientId)) ??
      (selectablePatients.length === 1 ? selectablePatients[0] : null),
    [patientId, selectablePatients],
  );

  // Derive auto-skip of Step 1 when preselected or only 1 selectable patient exists
  const autoSkipStepOne =
    selectablePatients.length > 0 &&
    (selectablePatients.length === 1 ||
      Boolean(
        preselectedPatientParam &&
          selectablePatients.some((p) => String(p.id) === preselectedPatientParam),
      ));
  const step = manualStep !== null ? manualStep : autoSkipStepOne ? 1 : 0;
  const setStep = (next: number | ((curr: number) => number)) => {
    setManualStep((prev) => {
      const current = prev !== null ? prev : autoSkipStepOne ? 1 : 0;
      return typeof next === 'function' ? next(current) : next;
    });
  };
  const firstStep = autoSkipStepOne && manualStep !== 0 ? 1 : 0;

  // Switching patient resets any previously chosen BPJS referral
  const handleSelectPatientAndAdvance = (nextPatientId: string) => {
    if (String(nextPatientId) !== String(patientId)) {
      setReferral(null);
    }
    setPatientId(nextPatientId);
    setStep(1);
  };

  // Billing Gate check at Step 2 (Payer selection)
  const numericPid = extractNumericPatientId(selectedPatient);
  const billingGateQuery = useQuery<BillingGate>({
    queryKey: ['billing-gate', numericPid, payer],
    queryFn: () =>
      bffFetch<BillingGate>('/admission-plan/billing-gate', {
        params: { patient_id: numericPid!, payer },
      }),
    enabled:
      step === 1 &&
      Boolean(selectedPatient) &&
      Boolean(numericPid) &&
      !isPendingPatientKey(selectedPatient?.id),
  });

  const isBillingBlocked = Boolean(billingGateQuery.data?.blocked);

  // Step 3 queries
  const clinicsQuery = useQuery<Organization[]>({
    queryKey: ['clinics'],
    queryFn: () => bffFetch<Organization[]>('/clinics'),
    enabled: step === 2 && payer === 'umum',
  });

  const doctorsQuery = useQuery<DoctorMenu[]>({
    queryKey: ['doctors'],
    queryFn: () => bffFetch<DoctorMenu[]>('/doctors'),
    enabled: step === 2 && payer === 'umum' && scheduleMode === 'dokter',
  });

  const doctorDetailQuery = useQuery<DoctorScheduleDetail[]>({
    queryKey: ['doctors', pickedDoctor?.dr_user_id, 'schedules'],
    queryFn: () =>
      bffFetch<DoctorScheduleDetail[]>(`/doctors/${pickedDoctor!.dr_user_id}/schedules`),
    enabled: step === 2 && payer === 'umum' && Boolean(pickedDoctor),
  });

  const weekQuery = useQuery<ScheduleRangeResponse>({
    queryKey: ['schedules', 'week', week],
    queryFn: () => bffFetch<ScheduleRangeResponse>(`/schedules/weeks/${week}`),
    enabled: step === 2,
  });

  const days = weekQuery.data?.schedule ?? [];
  const safeDateIndex = Math.min(dateIndex, Math.max(days.length - 1, 0));
  const selectedDay = days[safeDateIndex];

  const selectedClinic = useMemo(
    () => (clinicsQuery.data ?? []).find((c) => String(c.org_id) === String(selectedOrgId)) ?? null,
    [clinicsQuery.data, selectedOrgId],
  );

  const filteredClinics = useMemo(() => {
    const list = clinicsQuery.data ?? [];
    const q = clinicKeyword.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => c.org_nm.toLowerCase().includes(q));
  }, [clinicsQuery.data, clinicKeyword]);

  const filteredDoctors = useMemo(() => {
    const list = doctorsQuery.data ?? [];
    const q = doctorKeyword.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.dr_nm.toLowerCase().includes(q) ||
        (d.profession_nm || '').toLowerCase().includes(q),
    );
  }, [doctorsQuery.data, doctorKeyword]);

  const umumSchedulesQuery = useQuery<ClinicSchedule[]>({
    queryKey: ['schedules', 'clinic', selectedOrgId, selectedDay?.date],
    queryFn: () =>
      bffFetch<ClinicSchedule[]>('/schedules', {
        params: {
          org_id: Number(selectedOrgId),
          schedule_date: selectedDay?.date || '',
        },
      }),
    enabled:
      step === 2 &&
      payer === 'umum' &&
      scheduleMode === 'poli' &&
      Boolean(selectedOrgId) &&
      Boolean(selectedDay?.date),
  });

  const bpjsSchedulesQuery = useQuery<ClinicSchedule[]>({
    queryKey: ['schedules', 'bpjs', numericPid, referral?.poliKode, selectedDay?.date],
    queryFn: () =>
      bffFetch<ClinicSchedule[]>(
        numericPid ? `/schedules/bpjs/${numericPid}` : '/schedules/bpjs',
        {
          params: {
            poli_kode: referral?.poliKode || '',
            schedule_date: selectedDay?.date || '',
          },
        },
      ),
    enabled:
      step === 2 &&
      payer === 'bpjs' &&
      Boolean(referral?.poliKode) &&
      Boolean(selectedDay?.date),
  });

  const handleAdvanceNextDate = () => {
    if (safeDateIndex < days.length - 1) {
      setDateIndex(safeDateIndex + 1);
    } else if (weekQuery.data?.next) {
      setWeek((w) => w + 1);
      setDateIndex(0);
    }
  };

  const canAdvanceDate = safeDateIndex < days.length - 1 || Boolean(weekQuery.data?.next);

  const proceedToConfirmation = (
    schedule: ClinicSchedule,
    dateIso: string,
    activeReferral: BpjsReferralSelection | null = referral,
  ) => {
    if (!selectedPatient) return;
    saveBookingDraft({
      patient: selectedPatient,
      payer,
      schedule,
      selectedDate: dateIso,
      referral: payer === 'bpjs' ? activeReferral : null,
      selectedOrgId,
      scheduleMode,
    });
    router.push('/daftar-periksa/konfirmasi');
  };

  const handleContinueFromPayer = () => {
    if (!selectedPatient || isBillingBlocked) return;

    if (payer === 'bpjs' && !referral) {
      setReferralDialogOpen(true);
      return;
    }

    if (payer === 'umum' && presetData) {
      proceedToConfirmation(presetData.schedule, presetData.selectedDate, null);
      return;
    }

    setStep(2);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-8">
        {/* Header & Clickable Multi-Step Progress Stepper */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (step === 2 && pickedDoctor) {
                  setPickedDoctor(null);
                  return;
                }
                if (step === 2 && selectedOrgId && payer === 'umum') {
                  setSelectedOrgId(null);
                  return;
                }
                if (step <= firstStep) {
                  router.back();
                } else {
                  setStep((s) => s - 1);
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Kembali</span>
            </button>

            <span className="text-[13px] font-medium text-text-secondary tabular-nums">
              Langkah {step + 1} dari 4
            </span>
          </div>

          <nav aria-label="Tahap pendaftaran periksa">
            <ol role="list" className="grid grid-cols-4 gap-2">
              {WIZARD_STEPS.map((s) => {
                const done = step > s.index;
                const current = step === s.index;
                const canJump = done && s.index < 3;
                return (
                  <li key={s.index} aria-current={current ? 'step' : undefined}>
                    {canJump ? (
                      <button
                        type="button"
                        onClick={() => setStep(s.index)}
                        className="flex w-full items-center justify-between gap-1 rounded-xl border border-success-outline bg-success-bg px-2.5 py-2 text-left text-[12px] leading-4 font-semibold text-success-text transition-colors hover:brightness-95 cursor-pointer"
                      >
                        <span className="truncate">{s.short}</span>
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    ) : (
                      <div
                        className={clsx(
                          'rounded-xl border px-2.5 py-2 text-[12px] leading-4 font-semibold',
                          current
                            ? 'border-primary bg-primary-container text-on-primary-container'
                            : 'border-border bg-surface text-text-tertiary',
                        )}
                      >
                        <span className="block truncate">{s.short}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div>
            <h1 className="text-[24px] leading-8 font-bold text-text-primary">
              {WIZARD_STEPS[step].title}
            </h1>
            <p className="mt-0.5 text-[13px] text-text-secondary">
              {step === 0
                ? 'Pilih nama pasien untuk langsung melanjutkan ke pemilihan penjamin.'
                : step === 1
                  ? 'Tentukan cara pembayaran yang akan digunakan saat periksa.'
                  : payer === 'bpjs'
                    ? 'Pilih tanggal dan dokter yang tersedia sesuai poliklinik rujukan Anda.'
                    : 'Cari poliklinik atau dokter tujuan lalu pilih jadwal yang tersedia.'}
            </p>
          </div>
        </div>

        {/* Unified Mobile Summary Strip (< lg only; desktop uses Right Sticky Summary) */}
        {step >= 1 && selectedPatient ? (
          <div className="rounded-2xl border border-border bg-surface lg:hidden">
            <button
              type="button"
              aria-expanded={mobileSummaryOpen}
              onClick={() => setMobileSummaryOpen((o) => !o)}
              className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left cursor-pointer"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">
                  Ringkasan Pilihan
                </p>
                <p className="truncate text-[14px] font-bold text-text-primary">
                  {selectedPatient.name || selectedPatient.person_nm} ·{' '}
                  {payer === 'bpjs' ? 'BPJS Kesehatan' : 'Umum'}
                </p>
              </div>
              <span className="shrink-0 text-[12px] font-semibold text-primary">
                {mobileSummaryOpen ? 'Tutup' : 'Ubah'}
              </span>
            </button>
            {mobileSummaryOpen ? (
              <div className="space-y-2 border-t border-border px-4 py-3 text-[13px] text-text-secondary">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Pasien:{' '}
                    <strong className="text-text-primary">
                      {selectedPatient.name || selectedPatient.person_nm}
                    </strong>
                  </span>
                  {selectablePatients.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSummaryOpen(false);
                        setStep(0);
                      }}
                      className="text-[12px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Ganti
                    </button>
                  ) : null}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Penjamin:{' '}
                    <strong className="text-text-primary">
                      {payer === 'bpjs' ? 'BPJS Kesehatan' : 'Umum / Bayar Sendiri'}
                    </strong>
                  </span>
                  {step >= 2 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSummaryOpen(false);
                        setStep(1);
                      }}
                      className="text-[12px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Ubah
                    </button>
                  ) : null}
                </div>
                {payer === 'bpjs' && referral ? (
                  <p>
                    Poli Rujukan: <strong className="text-text-primary">{referral.poliNama}</strong>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ── STEP 1: Siapa yang akan periksa? (1-Click Auto-Advance) ─────────── */}
        {step === 0 ? (
          <div className="space-y-4">
            {patientsQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : patientsQuery.isError ? (
              <InlineError
                title="Daftar pasien belum bisa dimuat"
                onRetry={() => patientsQuery.refetch()}
              />
            ) : selectablePatients.length === 0 ? (
              <EmptyState
                icon={<Users className="h-8 w-8" />}
                title="Belum ada pasien yang dapat didaftarkan"
                description="Tautkan Nomor Rekam Medis (No. RM) RSA UGM Anda atau anggota keluarga terlebih dahulu."
                action={
                  <AppButton
                    leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setLinkDialogOpen(true)}
                  >
                    Tautkan Rekam Medis (No. RM)
                  </AppButton>
                }
              />
            ) : (
              <>
                <div className="space-y-2.5">
                  {(patientsQuery.data ?? []).map((p) => {
                    const idStr = String(p.id);
                    const rejected = isRejectedPatient(p);
                    const pendingBusy = hasPendingActiveBooking(p);
                    const disabled = rejected || pendingBusy;
                    const active = String(selectedPatient?.id) === idStr && !disabled;
                    const fullName = p.name || p.person_nm || 'Pasien';
                    const rm = p.rm_number || p.mrn || p.no_rm;

                    return (
                      <button
                        key={idStr}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectPatientAndAdvance(idStr)}
                        className="block w-full text-left cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Card
                          className={clsx(
                            'flex items-center justify-between gap-3 p-4 transition-colors',
                            active
                              ? 'border-2 border-primary bg-primary-container/30'
                              : 'hover:border-primary/50 hover:bg-surface-muted',
                            disabled && 'opacity-55',
                          )}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {p.isSelf || p.is_self ? (
                                <StatusChip tone="info">Akun Utama</StatusChip>
                              ) : null}
                              {p.isPending ? (
                                <StatusChip tone="warning">Menunggu No. RM</StatusChip>
                              ) : null}
                              {pendingBusy ? (
                                <StatusChip tone="warning">Sudah ada jadwal aktif</StatusChip>
                              ) : null}
                            </div>
                            <p className="text-[16px] leading-6 font-bold text-text-primary break-words">
                              {fullName}
                            </p>
                            <p className="text-[13px] text-text-secondary tabular-nums">
                              No. RM: {p.isPending ? 'Diterbitkan saat verifikasi' : maskRm(rm)}
                            </p>
                          </div>
                          {!disabled ? (
                            <ChevronRight
                              className="h-5 w-5 shrink-0 text-text-tertiary"
                              aria-hidden="true"
                            />
                          ) : null}
                        </Card>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <AppButton
                    variant="tonal"
                    size="md"
                    leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setLinkDialogOpen(true)}
                  >
                    Tautkan Pasien / Anggota Keluarga Lain
                  </AppButton>
                </div>
              </>
            )}
          </div>
        ) : null}

        {/* ── STEP 2: Pilih jenis penjamin ───────────────────────────────────── */}
        {step === 1 ? (
          <div className="space-y-4">
            {presetData && payer === 'umum' ? (
              <AlertBanner tone="info" title="Jadwal telah dipilih dari direktori">
                {presetData.schedule.dr_nm} · {presetData.schedule.clinic_nm} (
                {formatCardDate(presetData.selectedDate)})
              </AlertBanner>
            ) : presetData && payer === 'bpjs' ? (
              <AlertBanner tone="info" title="Penyesuaian jadwal BPJS Kesehatan">
                Karena Anda memilih BPJS Kesehatan, dokter dan jadwal akan dipilih sesuai poliklinik
                pada surat rujukan Anda.
              </AlertBanner>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    id: 'umum',
                    title: 'Umum / Bayar Sendiri',
                    desc: 'Pembayaran mandiri tanpa surat rujukan faskes.',
                    Icon: CreditCard,
                  },
                  {
                    id: 'bpjs',
                    title: 'BPJS Kesehatan',
                    desc: 'Menggunakan surat rujukan aktif dari Faskes 1 atau rumah sakit.',
                    Icon: ShieldCheck,
                  },
                ] as const
              ).map((opt) => {
                const active = payer === opt.id;
                const IconComp = opt.Icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPayer(opt.id)}
                    className="block h-full w-full text-left cursor-pointer"
                  >
                    <Card
                      className={clsx(
                        'flex h-full items-start justify-between gap-3 p-4 transition-colors',
                        active
                          ? 'border-2 border-primary bg-primary-container/35'
                          : 'hover:border-primary/50 hover:bg-surface-muted',
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary"
                          aria-hidden="true"
                        >
                          <IconComp className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-[15px] leading-5 font-bold text-text-primary">
                            {opt.title}
                          </p>
                          <p className="text-[12px] leading-[18px] text-text-secondary">
                            {opt.desc}
                          </p>
                        </div>
                      </div>
                      {active ? (
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      ) : null}
                    </Card>
                  </button>
                );
              })}
            </div>

            {/* Inline Billing Gate Banner (with direct CTA to /tagihan — no dead end!) */}
            {isBillingBlocked && billingGateQuery.data ? (
              <Card className="space-y-3 border-warning-outline bg-warning-bg/40 p-4">
                <AlertBanner
                  tone="warning"
                  title={billingGateQuery.data.title || 'Terdapat tagihan yang belum diselesaikan'}
                >
                  {billingGateQuery.data.message ||
                    `Terdapat ${billingGateQuery.data.unpaid_count} tagihan belum dibayar${
                      billingGateQuery.data.unpaid_amount
                        ? ` sejumlah ${formatRupiah(billingGateQuery.data.unpaid_amount)}`
                        : ''
                    }. Selesaikan pembayaran terlebih dahulu agar pendaftaran dapat dilanjutkan.`}
                </AlertBanner>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/tagihan"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-semibold text-on-primary hover:bg-primary-pressed"
                  >
                    <Receipt className="h-4 w-4" aria-hidden="true" />
                    <span>Bayar Tagihan Sekarang</span>
                  </Link>
                  {payer === 'umum' ? (
                    <AppButton variant="secondary" onClick={() => setPayer('bpjs')}>
                      Gunakan BPJS Kesehatan
                    </AppButton>
                  ) : null}
                </div>
              </Card>
            ) : null}

            {payer === 'bpjs' && referral ? (
              <BpjsReferralAccordionStrip
                referral={referral}
                onChangeReferral={() => setReferralDialogOpen(true)}
              />
            ) : null}

            {!isBillingBlocked ? (
              <AppButton
                fullWidth
                size="lg"
                loading={billingGateQuery.isFetching}
                onClick={handleContinueFromPayer}
              >
                {payer === 'bpjs' && !referral
                  ? 'Pilih Surat Rujukan BPJS'
                  : payer === 'umum' && presetData
                    ? 'Lanjut ke Konfirmasi'
                    : 'Lanjut Pilih Jadwal'}
              </AppButton>
            ) : null}
          </div>
        ) : null}

        {/* ── STEP 3: Pilih dokter dan jadwal (Instant Inline Search) ────────── */}
        {step === 2 ? (
          <div className="space-y-4">
            {payer === 'bpjs' && referral ? (
              <>
                <BpjsReferralAccordionStrip
                  referral={referral}
                  onChangeReferral={() => setReferralDialogOpen(true)}
                />

                {days.length > 0 ? (
                  <DateStrip
                    days={days}
                    selectedIndex={safeDateIndex}
                    onSelectIndex={setDateIndex}
                    canPrevWeek={Boolean(weekQuery.data?.previous && week > 1)}
                    canNextWeek={Boolean(weekQuery.data?.next)}
                    onPrevWeek={() => {
                      setWeek((w) => Math.max(1, w - 1));
                      setDateIndex(0);
                    }}
                    onNextWeek={() => {
                      setWeek((w) => w + 1);
                      setDateIndex(0);
                    }}
                    loading={weekQuery.isFetching}
                  />
                ) : null}

                {bpjsSchedulesQuery.isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-28 w-full" />
                    <Skeleton className="h-28 w-full" />
                  </div>
                ) : bpjsSchedulesQuery.isError ? (
                  <InlineError
                    title="Jadwal dokter BPJS belum bisa dimuat"
                    onRetry={() => bpjsSchedulesQuery.refetch()}
                  />
                ) : (bpjsSchedulesQuery.data ?? []).length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="h-8 w-8" />}
                    title="Tidak ada jadwal dokter BPJS"
                    description={`Belum ada jadwal praktik untuk poli ${referral.poliNama} pada ${formatCardDate(selectedDay?.date)}.`}
                    action={
                      canAdvanceDate ? (
                        <AppButton variant="secondary" onClick={handleAdvanceNextDate}>
                          <span>Cek Tanggal Berikutnya</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </AppButton>
                      ) : undefined
                    }
                  />
                ) : (
                  <ul role="list" className="space-y-3">
                    {(bpjsSchedulesQuery.data ?? []).map((sch) => (
                      <li key={sch.schedule_id}>
                        <ScheduleCardItem
                          schedule={sch}
                          ctaLabel="Pilih Jadwal"
                          onSelect={(picked) =>
                            proceedToConfirmation(
                              picked,
                              picked.schedule_date || selectedDay?.date || '',
                              referral,
                            )
                          }
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              /* Umum Schedule View — Instant Inline Search */
              <>
                <SegmentedControl<'poli' | 'dokter'>
                  ariaLabel="Pilih jadwal berdasarkan"
                  options={[
                    { value: 'poli', label: 'Cari Poliklinik' },
                    { value: 'dokter', label: 'Cari Dokter' },
                  ]}
                  value={scheduleMode}
                  onChange={(m) => {
                    setScheduleMode(m);
                    setPickedDoctor(null);
                  }}
                />

                {scheduleMode === 'poli' ? (
                  !selectedOrgId ? (
                    <div className="space-y-3">
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                          aria-hidden="true"
                        />
                        <input
                          id={clinicSearchId}
                          type="search"
                          value={clinicKeyword}
                          onChange={(e) => setClinicKeyword(e.target.value)}
                          placeholder="Ketik nama poliklinik (mis. Penyakit Dalam, Anak, Mata)..."
                          className="min-h-[46px] w-full rounded-xl border border-border-strong bg-surface pl-10 pr-4 text-[14px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
                        />
                      </div>

                      {clinicsQuery.isLoading ? (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {Array.from({ length: 6 }).map((_, i) => (
                            <Skeleton key={i} className="h-14 w-full rounded-xl" />
                          ))}
                        </div>
                      ) : clinicsQuery.isError ? (
                        <InlineError
                          title="Daftar poliklinik belum bisa dimuat"
                          onRetry={() => clinicsQuery.refetch()}
                        />
                      ) : filteredClinics.length === 0 ? (
                        <EmptyState
                          icon={<Building2 className="h-8 w-8" />}
                          title="Poliklinik tidak ditemukan"
                          description="Coba gunakan kata kunci lain yang lebih singkat."
                        />
                      ) : (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {filteredClinics.map((c) => (
                            <button
                              key={c.org_id}
                              type="button"
                              onClick={() => setSelectedOrgId(String(c.org_id))}
                              className="flex min-h-[54px] items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-left transition-colors hover:border-primary hover:bg-primary-container/25 cursor-pointer"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <Building2
                                  className="h-4 w-4 shrink-0 text-primary"
                                  aria-hidden="true"
                                />
                                <span className="truncate text-[14px] font-semibold text-text-primary">
                                  {c.org_nm}
                                </span>
                              </span>
                              <ChevronRight
                                className="h-4 w-4 shrink-0 text-text-tertiary"
                                aria-hidden="true"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Compact Selected Clinic Strip */}
                      <Card className="flex items-center justify-between gap-3 bg-surface-muted px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Building2
                            className="h-5 w-5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-text-secondary">
                              Poliklinik tujuan
                            </p>
                            <p className="truncate text-[15px] font-bold text-text-primary">
                              {selectedClinic?.org_nm || 'Poliklinik terpilih'}
                            </p>
                          </div>
                        </div>
                        <AppButton
                          variant="text"
                          size="md"
                          onClick={() => setSelectedOrgId(null)}
                        >
                          Ganti Poli
                        </AppButton>
                      </Card>

                      {days.length > 0 ? (
                        <DateStrip
                          days={days}
                          selectedIndex={safeDateIndex}
                          onSelectIndex={setDateIndex}
                          canPrevWeek={Boolean(weekQuery.data?.previous && week > 1)}
                          canNextWeek={Boolean(weekQuery.data?.next)}
                          onPrevWeek={() => {
                            setWeek((w) => Math.max(1, w - 1));
                            setDateIndex(0);
                          }}
                          onNextWeek={() => {
                            setWeek((w) => w + 1);
                            setDateIndex(0);
                          }}
                          loading={weekQuery.isFetching}
                        />
                      ) : null}

                      {umumSchedulesQuery.isLoading ? (
                        <div className="space-y-3">
                          <Skeleton className="h-28 w-full" />
                          <Skeleton className="h-28 w-full" />
                        </div>
                      ) : umumSchedulesQuery.isError ? (
                        <InlineError
                          title="Jadwal dokter belum bisa dimuat"
                          onRetry={() => umumSchedulesQuery.refetch()}
                        />
                      ) : (umumSchedulesQuery.data ?? []).length === 0 ? (
                        <EmptyState
                          icon={<Calendar className="h-8 w-8" />}
                          title="Tidak ada jadwal praktik"
                          description={`Belum ada dokter yang berpraktik di ${selectedClinic?.org_nm || 'poliklinik ini'} pada ${formatCardDate(selectedDay?.date)}.`}
                          action={
                            canAdvanceDate ? (
                              <AppButton variant="secondary" onClick={handleAdvanceNextDate}>
                                <span>Cek Tanggal Berikutnya</span>
                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                              </AppButton>
                            ) : undefined
                          }
                        />
                      ) : (
                        <ul role="list" className="space-y-3">
                          {(umumSchedulesQuery.data ?? []).map((sch) => (
                            <li key={sch.schedule_id}>
                              <ScheduleCardItem
                                schedule={sch}
                                ctaLabel="Pilih Jadwal"
                                onSelect={(picked) =>
                                  proceedToConfirmation(
                                    picked,
                                    picked.schedule_date || selectedDay?.date || '',
                                    null,
                                  )
                                }
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                ) : pickedDoctor ? (
                  <div className="space-y-3">
                    <Card className="flex items-center justify-between gap-3 bg-surface-muted px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium text-text-secondary">
                          Dokter terpilih
                        </p>
                        <p className="truncate text-[15px] font-bold text-text-primary">
                          {pickedDoctor.dr_nm}
                        </p>
                        <p className="truncate text-[12px] text-text-secondary">
                          {pickedDoctor.profession_nm}
                        </p>
                      </div>
                      <AppButton variant="text" size="md" onClick={() => setPickedDoctor(null)}>
                        Ganti Dokter
                      </AppButton>
                    </Card>

                    {doctorDetailQuery.isLoading ? (
                      <div className="space-y-2.5">
                        <Skeleton className="h-20 w-full" />
                        <Skeleton className="h-20 w-full" />
                      </div>
                    ) : (doctorDetailQuery.data ?? []).length === 0 ? (
                      <EmptyState
                        icon={<Calendar className="h-8 w-8" />}
                        title="Belum ada jadwal aktif"
                        description="Silakan pilih dokter lain atau cari melalui mode Cari Poliklinik."
                      />
                    ) : (
                      <ul role="list" className="space-y-2.5">
                        {(doctorDetailQuery.data ?? []).map((slot, idx) => {
                          const available = slot.is_available !== false && Boolean(slot.schedule_id);
                          return (
                            <li key={`${slot.schedule_date}-${idx}`}>
                              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <p className="text-[15px] font-bold text-text-primary">
                                      {formatCardDate(slot.schedule_date)}
                                    </p>
                                    {!available ? (
                                      <StatusChip tone="danger">Penuh / Tutup</StatusChip>
                                    ) : null}
                                  </div>
                                  <p className="text-[13px] text-text-secondary tabular-nums">
                                    {formatTimeRange(slot.start_time, slot.stop_time)} ·{' '}
                                    {slot.location_nm}
                                  </p>
                                </div>
                                <AppButton
                                  size="md"
                                  disabled={!available}
                                  onClick={() =>
                                    slot.schedule_id &&
                                    proceedToConfirmation(
                                      {
                                        schedule_id: slot.schedule_id,
                                        location_id: '',
                                        clinic_nm: slot.location_nm,
                                        dr_nm: slot.dr_nm,
                                        dr_user_id: slot.dr_user_id,
                                        profession_nm: slot.profession_nm,
                                        is_available: true,
                                        start_time: slot.start_time,
                                        stop_time: slot.stop_time,
                                        label: '',
                                        schedule_date: slot.schedule_date,
                                      },
                                      slot.schedule_date,
                                      null,
                                    )
                                  }
                                >
                                  {available ? 'Pilih Jadwal' : 'Tidak Tersedia'}
                                </AppButton>
                              </Card>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                        aria-hidden="true"
                      />
                      <input
                        id={doctorSearchId}
                        type="search"
                        value={doctorKeyword}
                        onChange={(e) => setDoctorKeyword(e.target.value)}
                        placeholder="Ketik nama dokter atau spesialisasi..."
                        className="min-h-[46px] w-full rounded-xl border border-border-strong bg-surface pl-10 pr-4 text-[14px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
                      />
                    </div>

                    {doctorsQuery.isLoading ? (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <Skeleton key={i} className="h-16 w-full rounded-xl" />
                        ))}
                      </div>
                    ) : doctorsQuery.isError ? (
                      <InlineError
                        title="Daftar dokter belum bisa dimuat"
                        onRetry={() => doctorsQuery.refetch()}
                      />
                    ) : filteredDoctors.length === 0 ? (
                      <EmptyState
                        icon={<Stethoscope className="h-8 w-8" />}
                        title="Dokter tidak ditemukan"
                        description="Coba kata kunci nama dokter atau spesialisasi lain."
                      />
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {filteredDoctors.slice(0, 40).map((d) => (
                          <button
                            key={d.dr_user_id}
                            type="button"
                            onClick={() => setPickedDoctor(d)}
                            className="flex items-center justify-between gap-2.5 rounded-2xl border border-border bg-surface px-4 py-3 text-left transition-colors hover:border-primary hover:bg-primary-container/25 cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[14px] font-bold text-text-primary">
                                {d.dr_nm}
                              </p>
                              <p className="truncate text-[12px] text-text-secondary">
                                {d.profession_nm}
                              </p>
                            </div>
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-text-tertiary"
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}

        <BpjsReferralSelectDialog
          open={referralDialogOpen}
          onClose={() => setReferralDialogOpen(false)}
          patient={selectedPatient}
          onSelect={(pickedRef) => {
            setReferral(pickedRef);
            setStep(2);
          }}
        />

        <LinkExistingPatientDialog
          open={linkDialogOpen}
          onClose={() => setLinkDialogOpen(false)}
          onLinked={(newPid) => handleSelectPatientAndAdvance(String(newPid))}
        />
      </div>

      {/* RIGHT STICKY LIVE SUMMARY PANEL (with Quick Edit actions) */}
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
                  {selectedPatient
                    ? selectedPatient.name || selectedPatient.person_nm
                    : 'Belum dipilih'}
                </dd>
              </div>
              {step >= 1 && selectablePatients.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="shrink-0 text-[12px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Ganti
                </button>
              ) : null}
            </div>

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <dt className="text-[12px] font-medium text-text-secondary">2. Penjamin</dt>
                <dd className="mt-0.5 font-semibold text-text-primary">
                  {step >= 1
                    ? payer === 'bpjs'
                      ? 'BPJS Kesehatan'
                      : 'Umum / Bayar Sendiri'
                    : 'Menunggu pilihan'}
                </dd>
                {payer === 'bpjs' && referral ? (
                  <dd className="mt-1 text-[12px] text-text-secondary">
                    Poli Rujukan:{' '}
                    <strong className="text-text-primary">{referral.poliNama}</strong>
                  </dd>
                ) : null}
              </div>
              {step >= 2 ? (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="shrink-0 text-[12px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Ubah
                </button>
              ) : null}
            </div>

            <div>
              <dt className="text-[12px] font-medium text-text-secondary">
                3. Poliklinik &amp; Jadwal
              </dt>
              <dd className="mt-0.5 text-[13px] text-text-primary">
                {presetData && payer === 'umum'
                  ? `${presetData.schedule.dr_nm} (${formatCardDate(presetData.selectedDate)})`
                  : pickedDoctor
                    ? pickedDoctor.dr_nm
                    : selectedClinic
                      ? `${selectedClinic.org_nm}${selectedDay ? ` · ${formatCardDate(selectedDay.date)}` : ''}`
                      : selectedDay && step >= 2
                        ? `Tanggal terpilih: ${formatCardDate(selectedDay.date)}`
                        : 'Pilih pada langkah 3'}
              </dd>
            </div>
          </dl>

          <div className="rounded-xl bg-surface-muted p-3 text-[12px] leading-4 text-text-secondary">
            Nomor antrean poliklinik dan kode booking akan diterbitkan otomatis setelah Anda
            menyetujui halaman konfirmasi.
          </div>
        </Card>
      </aside>
    </div>
  );
}

export default function DaftarPeriksaPage() {
  return (
    <Suspense>
      <DaftarPeriksaWizard />
    </Suspense>
  );
}
