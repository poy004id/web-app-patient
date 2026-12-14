'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CreditCard,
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
import { SelectSheet } from '@/components/ui/SelectSheet';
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
  type PayerType,
  saveBookingDraft,
} from '@/lib/utils/booking';
import { formatCardDate, formatRupiah, formatTimeRange } from '@/lib/utils/format';
import { maskRm } from '@/lib/utils/mask';

const WIZARD_STEPS = [
  { index: 0, title: 'Siapa yang akan periksa?' },
  { index: 1, title: 'Pilih jenis penjamin' },
  { index: 2, title: 'Pilih dokter dan jadwal' },
] as const;

function DaftarPeriksaWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedPatientParam = searchParams.get('patientId');
  const isPresetParam = searchParams.get('preset') === 'true';

  const [manualStep, setManualStep] = useState<number | null>(null);
  const [patientId, setPatientId] = useState<string | null>(preselectedPatientParam);
  const [payer, setPayer] = useState<PayerType>('umum');
  const [referral, setReferral] = useState<BpjsReferralSelection | null>(null);
  const [referralDialogOpen, setReferralDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [gateBlockedOpen, setGateBlockedOpen] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // Switching patient MUST reset any previously chosen BPJS referral & billing gate state
  const handleSelectPatient = (nextPatientId: string) => {
    if (String(nextPatientId) !== String(patientId)) {
      setReferral(null);
      setGateBlockedOpen(false);
    }
    setPatientId(nextPatientId);
  };

  // Step 3 schedule state
  const [scheduleMode, setScheduleMode] = useState<'poli' | 'dokter'>('poli');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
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
  const selectedDay = days[Math.min(dateIndex, Math.max(days.length - 1, 0))];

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
    });
    router.push('/daftar-periksa/konfirmasi');
  };

  const handleContinueFromPayer = () => {
    if (!selectedPatient) return;
    const gate = billingGateQuery.data;
    if (gate?.blocked) {
      setGateBlockedOpen(true);
      return;
    }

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
      {/* Header & Accessible Multi-Page Progress Stepper */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (gateBlockedOpen) {
                setGateBlockedOpen(false);
                return;
              }
              if (step === 2 && pickedDoctor) {
                setPickedDoctor(null);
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
            Langkah {step + 1} dari 3
          </span>
        </div>

        <nav aria-label="Tahap pendaftaran periksa">
          <ol role="list" className="grid grid-cols-3 gap-2">
            {WIZARD_STEPS.map((s) => {
              const done = step > s.index;
              const current = step === s.index;
              return (
                <li
                  key={s.index}
                  aria-current={current ? 'step' : undefined}
                  className={clsx(
                    'rounded-xl border px-3 py-2 text-[12px] leading-4 font-semibold transition-colors',
                    current
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : done
                        ? 'border-success-outline bg-success-bg text-success-text'
                        : 'border-border bg-surface text-text-tertiary',
                  )}
                >
                  <span className="block truncate">{s.title}</span>
                </li>
              );
            })}
          </ol>
        </nav>

        <h1 className="text-[24px] leading-8 font-bold text-text-primary">
          {WIZARD_STEPS[step].title}
        </h1>
      </div>

      {/* Mobile Collapsible Live Summary Strip (< lg) */}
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
                Ringkasan Pendaftaran
              </p>
              <p className="truncate text-[14px] font-bold text-text-primary">
                {selectedPatient.name || selectedPatient.person_nm} ·{' '}
                {payer === 'bpjs' ? 'BPJS Kesehatan' : 'Umum'}
              </p>
            </div>
            <span className="shrink-0 text-[12px] font-semibold text-primary">
              {mobileSummaryOpen ? 'Tutup' : 'Detail'}
            </span>
          </button>
          {mobileSummaryOpen ? (
            <div className="space-y-1.5 border-t border-border px-4 py-3 text-[13px] text-text-secondary">
              <p>
                Pasien:{' '}
                <strong className="text-text-primary">
                  {selectedPatient.name || selectedPatient.person_nm}
                </strong>
              </p>
              <p>
                Penjamin:{' '}
                <strong className="text-text-primary">
                  {payer === 'bpjs' ? 'BPJS Kesehatan' : 'Umum / Bayar Sendiri'}
                </strong>
              </p>
              {payer === 'bpjs' && referral ? (
                <p>
                  Poli Rujukan: <strong className="text-text-primary">{referral.poliNama}</strong>
                </p>
              ) : null}
              {presetData && payer === 'umum' ? (
                <p>
                  Jadwal:{' '}
                  <strong className="text-text-primary">
                    {presetData.schedule.dr_nm} ({formatCardDate(presetData.selectedDate)})
                  </strong>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Active Patient & Payer Context Bar on Step >= 1 */}
      {step >= 1 && selectedPatient ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 bg-surface-muted px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-text-secondary">Pasien yang akan periksa</p>
            {/* Full patient name without truncation per design-system.md §10 */}
            <p className="text-[15px] leading-[22px] font-bold text-text-primary break-words">
              {selectedPatient.name || selectedPatient.person_nm}
            </p>
          </div>
          {selectablePatients.length > 1 ? (
            <button
              type="button"
              onClick={() => {
                setStep(0);
              }}
              className="min-h-[40px] px-2 text-[13px] font-semibold text-primary hover:underline cursor-pointer"
            >
              Ganti pasien
            </button>
          ) : null}
        </Card>
      ) : null}

      {/* ── STEP 1: Siapa yang akan periksa? ─────────────────────────────────── */}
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
                      onClick={() => handleSelectPatient(idStr)}
                      className="block w-full text-left cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Card
                        className={clsx(
                          'flex items-center justify-between gap-3 p-4 transition-colors',
                          active
                            ? 'border-2 border-primary bg-primary-container/35'
                            : 'hover:bg-surface-muted',
                          disabled && 'opacity-55',
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {p.isSelf || p.is_self ? (
                              <StatusChip tone="info">Utama</StatusChip>
                            ) : null}
                            {p.isPending ? (
                              <StatusChip tone="warning">Menunggu No. RM</StatusChip>
                            ) : null}
                            {pendingBusy ? (
                              <StatusChip tone="warning">Sudah ada jadwal aktif</StatusChip>
                            ) : null}
                          </div>
                          {/* Never truncate patient names in booking flow */}
                          <p className="text-[16px] leading-6 font-bold text-text-primary break-words">
                            {fullName}
                          </p>
                          <p className="text-[13px] text-text-secondary tabular-nums">
                            No. RM: {p.isPending ? 'Diterbitkan saat verifikasi' : maskRm(rm)}
                          </p>
                        </div>
                        {active ? (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                            <Check className="h-4 w-4" aria-hidden="true" />
                          </span>
                        ) : null}
                      </Card>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-between">
                <AppButton
                  variant="tonal"
                  size="md"
                  leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setLinkDialogOpen(true)}
                >
                  Tautkan Pasien Lain
                </AppButton>

                <AppButton
                  disabled={!selectedPatient}
                  onClick={() => setStep(1)}
                >
                  Lanjutkan
                </AppButton>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* ── STEP 2: Pilih jenis penjamin ─────────────────────────────────────── */}
      {step === 1 ? (
        gateBlockedOpen && billingGateQuery.data?.blocked ? (
          <Card className="space-y-4 p-5">
            <AlertBanner
              tone="warning"
              title={billingGateQuery.data.title || 'Terdapat tagihan yang belum diselesaikan'}
            >
              {billingGateQuery.data.message ||
                `Terdapat ${billingGateQuery.data.unpaid_count} tagihan belum dibayar${
                  billingGateQuery.data.unpaid_amount
                    ? ` sejumlah ${formatRupiah(billingGateQuery.data.unpaid_amount)}`
                    : ''
                }. Mohon selesaikan melalui aplikasi RSA Online atau kasir rumah sakit.`}
            </AlertBanner>
            <div className="flex flex-col gap-2 sm:flex-row">
              <AppButton
                variant="secondary"
                fullWidth
                onClick={() => {
                  setGateBlockedOpen(false);
                  if (payer === 'umum') setPayer('bpjs');
                }}
              >
                Pilih Penjamin Lain
              </AppButton>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {presetData && payer === 'umum' ? (
              <AlertBanner tone="info" title="Jadwal telah dipilih dari direktori">
                {presetData.schedule.dr_nm} · {presetData.schedule.clinic_nm} ({formatCardDate(presetData.selectedDate)})
              </AlertBanner>
            ) : presetData && payer === 'bpjs' ? (
              <AlertBanner tone="info" title="Penyesuaian jadwal BPJS Kesehatan">
                Karena Anda memilih BPJS Kesehatan, dokter dan jadwal akan dipilih sesuai poliklinik pada surat rujukan Anda.
              </AlertBanner>
            ) : null}

            <div className="space-y-3">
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
                    desc: 'Menggunakan surat rujukan aktif dari Faskes 1 atau rumah sakit rujukan.',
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
                    onClick={() => {
                      setPayer(opt.id);
                      setGateBlockedOpen(false);
                    }}
                    className="block w-full text-left cursor-pointer"
                  >
                    <Card
                      className={clsx(
                        'flex items-start justify-between gap-3.5 p-4 transition-colors',
                        active
                          ? 'border-2 border-primary bg-primary-container/35'
                          : 'hover:bg-surface-muted',
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary"
                          aria-hidden="true"
                        >
                          <IconComp className="h-6 w-6" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-[16px] leading-6 font-bold text-text-primary">
                            {opt.title}
                          </p>
                          <p className="text-[13px] leading-[18px] text-text-secondary">
                            {opt.desc}
                          </p>
                        </div>
                      </div>
                      {active ? (
                        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                          <Check className="h-4 w-4" aria-hidden="true" />
                        </span>
                      ) : null}
                    </Card>
                  </button>
                );
              })}
            </div>

            {payer === 'bpjs' && referral ? (
              <BpjsReferralAccordionStrip
                referral={referral}
                onChangeReferral={() => setReferralDialogOpen(true)}
              />
            ) : null}

            <AppButton
              fullWidth
              loading={billingGateQuery.isFetching}
              onClick={handleContinueFromPayer}
            >
              {payer === 'bpjs' && !referral
                ? 'Pilih Rujukan BPJS'
                : payer === 'umum' && presetData
                  ? 'Lanjut ke Konfirmasi'
                  : 'Lanjut Pilih Jadwal'}
            </AppButton>
          </div>
        )
      ) : null}

      {/* ── STEP 3: Pilih dokter dan jadwal ──────────────────────────────────── */}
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
                  selectedIndex={Math.min(dateIndex, Math.max(days.length - 1, 0))}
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
                  description={`Belum ada jadwal praktik untuk poli ${referral.poliNama} pada ${formatCardDate(selectedDay?.date)}. Silakan pilih tanggal lain di atas.`}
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
            /* Umum Schedule View */
            <>
              <SegmentedControl<'poli' | 'dokter'>
                ariaLabel="Pilih jadwal berdasarkan"
                options={[
                  { value: 'poli', label: 'Per Poliklinik' },
                  { value: 'dokter', label: 'Per Dokter' },
                ]}
                value={scheduleMode}
                onChange={(m) => {
                  setScheduleMode(m);
                  setPickedDoctor(null);
                }}
              />

              {scheduleMode === 'poli' ? (
                <div className="space-y-4">
                  <SelectSheet
                    label="Poliklinik tujuan"
                    placeholder="Pilih poliklinik"
                    sheetTitle="Pilih Poliklinik"
                    options={(clinicsQuery.data ?? []).map((c) => ({
                      value: String(c.org_id),
                      label: c.org_nm,
                    }))}
                    value={selectedOrgId}
                    icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
                    onChange={(opt) => setSelectedOrgId(opt.value)}
                  />

                  {days.length > 0 ? (
                    <DateStrip
                      days={days}
                      selectedIndex={Math.min(dateIndex, Math.max(days.length - 1, 0))}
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

                  {!selectedOrgId ? (
                    <EmptyState
                      icon={<Stethoscope className="h-8 w-8" />}
                      title="Pilih poliklinik tujuan"
                      description="Pilih poliklinik di atas untuk melihat jadwal dokter yang tersedia."
                    />
                  ) : umumSchedulesQuery.isLoading ? (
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
                      description="Silakan pilih tanggal atau poliklinik lainnya."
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
              ) : pickedDoctor ? (
                <div className="space-y-3">
                  <Card className="flex items-center justify-between gap-3 bg-surface-muted">
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-text-primary">{pickedDoctor.dr_nm}</p>
                      <p className="text-[13px] text-text-secondary">{pickedDoctor.profession_nm}</p>
                    </div>
                    <AppButton variant="text" size="md" onClick={() => setPickedDoctor(null)}>
                      Ganti dokter
                    </AppButton>
                  </Card>

                  {doctorDetailQuery.isLoading ? (
                    <Skeleton className="h-24 w-full" />
                  ) : (doctorDetailQuery.data ?? []).length === 0 ? (
                    <EmptyState
                      icon={<Calendar className="h-8 w-8" />}
                      title="Belum ada jadwal aktif"
                      description="Silakan pilih dokter lain atau cari melalui mode Per Poliklinik."
                    />
                  ) : (
                    <ul role="list" className="space-y-2.5">
                      {(doctorDetailQuery.data ?? []).map((slot, idx) => (
                        <li key={`${slot.schedule_date}-${idx}`}>
                          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                            <div>
                              <p className="text-[15px] font-bold text-text-primary">
                                {formatCardDate(slot.schedule_date)}
                              </p>
                              <p className="text-[13px] text-text-secondary tabular-nums">
                                {formatTimeRange(slot.start_time, slot.stop_time)} · {slot.location_nm}
                              </p>
                            </div>
                            {slot.schedule_id ? (
                              <AppButton
                                size="md"
                                onClick={() =>
                                  proceedToConfirmation(
                                    {
                                      schedule_id: slot.schedule_id!,
                                      location_id: '',
                                      clinic_nm: slot.location_nm,
                                      dr_nm: slot.dr_nm,
                                      dr_user_id: slot.dr_user_id,
                                      profession_nm: slot.profession_nm,
                                      is_available: slot.is_available !== false,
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
                                Pilih Jadwal
                              </AppButton>
                            ) : null}
                          </Card>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <SelectSheet
                  label="Pilih dokter spesialis"
                  placeholder="Cari nama dokter..."
                  sheetTitle="Pilih Dokter"
                  options={(doctorsQuery.data ?? []).map((d) => ({
                    value: String(d.dr_user_id),
                    label: d.dr_nm,
                    subtitle: d.profession_nm,
                  }))}
                  value={null}
                  icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
                  onChange={(opt) => {
                    const found = (doctorsQuery.data ?? []).find(
                      (d) => String(d.dr_user_id) === opt.value,
                    );
                    if (found) setPickedDoctor(found);
                  }}
                />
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
        onLinked={(newPid) => handleSelectPatient(String(newPid))}
      />
      </div>

      {/* RIGHT STICKY LIVE SUMMARY PANEL (Desktop 2-Column Web Wizard Pattern) */}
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
            <div>
              <dt className="text-[12px] font-medium text-text-secondary">1. Pasien</dt>
              <dd className="mt-0.5 font-bold text-text-primary break-words">
                {selectedPatient
                  ? selectedPatient.name || selectedPatient.person_nm
                  : 'Belum dipilih'}
              </dd>
            </div>

            <div>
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
                  Poli Rujukan: <strong className="text-text-primary">{referral.poliNama}</strong>
                </dd>
              ) : null}
            </div>

            <div>
              <dt className="text-[12px] font-medium text-text-secondary">3. Jadwal &amp; Poliklinik</dt>
              <dd className="mt-0.5 text-[13px] text-text-primary">
                {presetData && payer === 'umum'
                  ? `${presetData.schedule.dr_nm} (${formatCardDate(presetData.selectedDate)})`
                  : selectedDay && step >= 2
                    ? `Tanggal terpilih: ${formatCardDate(selectedDay.date)}`
                    : 'Pilih pada langkah 3'}
              </dd>
            </div>
          </dl>

          <div className="rounded-xl bg-surface-muted p-3 text-[12px] leading-4 text-text-secondary">
            Nomor antrean poliklinik dan kode booking akan diterbitkan otomatis setelah Anda meninjau halaman konfirmasi.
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
