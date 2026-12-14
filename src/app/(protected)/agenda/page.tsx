'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Printer,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserRound,
} from 'lucide-react';
import clsx from 'clsx';
import {
  AlertBanner,
  AppButton,
  Card,
  EmptyState,
  InfoRow,
  InlineError,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { RescheduleDialog } from '@/components/agenda/RescheduleDialog';
import { bffFetch } from '@/lib/api/client';
import type { ActiveAppointment, SystemConfig } from '@/lib/api/types';
import {
  canRescheduleAppointment,
  canSelfCancelAppointment,
  isBpjsAppointment,
  isPendingAppointment,
} from '@/lib/utils/appointmentRules';
import { formatFullDate, getAppointmentCountdown, parseDbDate } from '@/lib/utils/format';
import { maskRm } from '@/lib/utils/mask';
import { useToast } from '@/components/providers/Providers';

function getAppointmentKey(appt: ActiveAppointment, fallbackIdx: number): string {
  return String(
    appt.id || appt.queue_id || appt.booking_code || appt.admission_id || fallbackIdx,
  );
}

export default function AgendaPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [selectedPatientFilter, setSelectedPatientFilter] = useState<string>('ALL');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const systemConfigQuery = useQuery<SystemConfig>({
    queryKey: ['system', 'config'],
    queryFn: () => bffFetch<SystemConfig>('/system/config'),
    staleTime: 300_000,
  });

  const appointmentsQuery = useQuery<ActiveAppointment[]>({
    queryKey: ['appointments', 'active'],
    queryFn: () => bffFetch<ActiveAppointment[]>('/patient/appointments/active'),
  });

  const list = useMemo(() => appointmentsQuery.data ?? [], [appointmentsQuery.data]);

  const patientFilterOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const appt of list) {
      if (appt.patient_name) names.set(appt.patient_name, appt.patient_name);
    }
    return Array.from(names.values());
  }, [list]);

  const filtered = useMemo(() => {
    if (selectedPatientFilter === 'ALL') return list;
    return list.filter((a) => a.patient_name === selectedPatientFilter);
  }, [list, selectedPatientFilter]);

  const activeAppt = useMemo(() => {
    if (filtered.length === 0) return null;
    if (selectedKey) {
      const found = filtered.find((a, idx) => getAppointmentKey(a, idx) === selectedKey);
      if (found) return found;
    }
    return filtered[0];
  }, [filtered, selectedKey]);

  const activeKey = activeAppt ? getAppointmentKey(activeAppt, 0) : '';
  const isRescheduleEnabled =
    systemConfigQuery.data?.features?.reschedule_appointment !== false;
  const isCancelEnabled =
    systemConfigQuery.data?.features?.cancel_appointment !== false;

  const activeIsBpjs = isBpjsAppointment(activeAppt);
  const activeIsPending = isPendingAppointment(activeAppt);
  const activeCanReschedule = canRescheduleAppointment(activeAppt, isRescheduleEnabled);
  const activeCanCancel = canSelfCancelAppointment(activeAppt, isCancelEnabled);

  const handleCancelConfirm = async () => {
    if (!activeAppt) return;
    setCancelling(true);
    try {
      await bffFetch('/admission-plan/cancel', {
        method: 'POST',
        body: {
          booking_code: activeAppt.booking_code,
          queue_id: activeAppt.queue_id ? Number(activeAppt.queue_id) : undefined,
          reason: 'Pembatalan mandiri oleh pasien',
        },
      });
      await qc.invalidateQueries({ queryKey: ['appointments'] });
      showToast('Jadwal periksa berhasil dibatalkan.', 'success');
      setCancelOpen(false);
      setSelectedKey(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membatalkan jadwal periksa.',
        'danger',
      );
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">Agenda &amp; Tiket Digital</h1>
          <p className="text-[14px] text-text-secondary">
            Pilih jadwal di sisi kiri untuk meninjau tiket antrean, mencetak PDF, atau mengubah jadwal.
          </p>
        </div>
        <Link href="/daftar-periksa">
          <AppButton size="md" leftIcon={<CalendarPlus className="h-4 w-4" aria-hidden="true" />}>
            Daftar Periksa
          </AppButton>
        </Link>
      </div>

      {/* Patient filter chips */}
      {patientFilterOptions.length > 1 ? (
        <div
          className="no-print flex flex-wrap gap-2"
          role="group"
          aria-label="Filter berdasarkan pasien"
        >
          <button
            type="button"
            onClick={() => setSelectedPatientFilter('ALL')}
            aria-pressed={selectedPatientFilter === 'ALL'}
            className={clsx(
              'min-h-[40px] max-w-full shrink rounded-full border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer',
              selectedPatientFilter === 'ALL'
                ? 'border-primary bg-primary text-on-primary'
                : 'border-border-strong bg-surface text-text-primary hover:bg-surface-muted',
            )}
          >
            Semua ({list.length})
          </button>
          {patientFilterOptions.map((name) => {
            const active = selectedPatientFilter === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedPatientFilter(name)}
                aria-pressed={active}
                className={clsx(
                  'min-h-[40px] max-w-full shrink truncate rounded-full border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer',
                  active
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border-strong bg-surface text-text-primary hover:bg-surface-muted',
                )}
              >
                {name}
              </button>
            );
          })}
        </div>
      ) : null}

      {appointmentsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
          <Skeleton className="h-96 w-full lg:col-span-7" />
        </div>
      ) : appointmentsQuery.isError ? (
        <InlineError
          title="Agenda periksa belum bisa dimuat"
          onRetry={() => appointmentsQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-8 w-8" />}
          title="Belum ada jadwal periksa"
          description="Jadwal periksa yang Anda daftarkan maupun jadwal kontrol dari poliklinik akan tampil di sini."
          action={
            <Link href="/daftar-periksa">
              <AppButton leftIcon={<CalendarPlus className="h-4 w-4" aria-hidden="true" />}>
                Daftar Periksa
              </AppButton>
            </Link>
          }
        />
      ) : (
        /* DESKTOP MASTER-DETAIL SPLIT VIEW (List Left + Live Ticket Right) */
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Master List */}
          <ul role="list" className="no-print space-y-3 lg:col-span-5">
            {filtered.map((appt, index) => {
              const key = getAppointmentKey(appt, index);
              const rawDate = appt.queue_date || appt.admission_dt || appt.date_str;
              const parsed = parseDbDate(rawDate);
              const dayNum = parsed ? parsed.format('D') : '-';
              const monthShort = parsed ? parsed.format('MMM') : '';
              const dayShort = parsed ? parsed.format('ddd') : '';
              const countdown = getAppointmentCountdown(rawDate);
              const isBpjs = isBpjsAppointment(appt);
              const isPending = isPendingAppointment(appt);
              const isSelected = activeKey === key;

              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        router.push(`/agenda/${encodeURIComponent(key)}`);
                      } else {
                        setSelectedKey(key);
                      }
                    }}
                    aria-current={isSelected ? 'true' : undefined}
                    className="block w-full text-left cursor-pointer"
                  >
                    <Card
                      noPadding
                      className={clsx(
                        'flex items-stretch overflow-hidden transition-colors',
                        isSelected
                          ? 'border-2 border-primary bg-primary-container/20'
                          : 'hover:border-primary/60 hover:bg-surface-muted/40',
                      )}
                    >
                      <div className="flex w-20 shrink-0 flex-col items-center justify-center border-r border-dashed border-border-strong bg-primary-container/35 px-2 py-4 text-center tabular-nums">
                        <span className="text-[11px] font-semibold text-text-secondary">
                          {dayShort}
                        </span>
                        <span className="text-[24px] leading-8 font-bold text-primary">
                          {dayNum}
                        </span>
                        <span className="text-[11px] font-semibold text-on-primary-container">
                          {monthShort}
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 p-3.5">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusChip tone={isPending ? 'warning' : countdown.tone}>
                              {isPending ? 'Menunggu verifikasi' : countdown.label}
                            </StatusChip>
                            <StatusChip tone={isBpjs ? 'success' : 'info'}>
                              {isBpjs ? 'BPJS' : 'Umum'}
                            </StatusChip>
                          </div>
                          <h2 className="line-clamp-2 text-[15px] leading-5 font-bold text-text-primary break-words">
                            {appt.unit_name || 'Poliklinik'}
                          </h2>
                          <p className="line-clamp-1 text-[13px] text-text-secondary">
                            {appt.doctor_name || 'Dokter'}
                          </p>
                          <p className="text-[12px] text-text-tertiary tabular-nums">
                            {appt.patient_name || 'Pasien'}
                            {appt.queue_number ? ` · Antrean\u00A0${appt.queue_number}` : ''}
                          </p>
                        </div>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-text-tertiary"
                          aria-hidden="true"
                        />
                      </div>
                    </Card>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Right Inline Ticket Preview Detail Panel (Desktop lg+ only; mobile opens /agenda/[id]) */}
          {activeAppt ? (
            <section
              aria-label="Detail tiket antrean terpilih"
              className="hidden space-y-4 lg:sticky lg:top-20 lg:col-span-7 lg:block"
            >
              <Card elevation="e1" noPadding className="print-ticket overflow-hidden">
                <div className="brand-gradient flex flex-wrap items-center justify-between gap-3 px-6 py-5 text-on-brand">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                      Tiket Antrean Poliklinik — RSA UGM
                    </p>
                    <h2 className="mt-0.5 text-[20px] leading-7 font-bold">
                      {activeAppt.unit_name || 'Poliklinik Rawat Jalan'}
                    </h2>
                  </div>
                  <div className="no-print flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-[13px] font-semibold text-white hover:bg-white/25 cursor-pointer"
                    >
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      <span>Cetak PDF</span>
                    </button>
                    <Link
                      href={`/agenda/${encodeURIComponent(activeKey)}`}
                      aria-label="Buka halaman tiket penuh"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                {/* Queue Number Banner */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-border-strong bg-surface-muted/50 px-6 py-5">
                  <div>
                    <p className="text-[12px] font-semibold text-text-secondary">Nomor Antrean</p>
                    <p className="text-[40px] leading-[48px] font-bold text-primary tabular-nums">
                      {activeAppt.queue_number || '-'}
                    </p>
                  </div>

                  {activeAppt.booking_code ? (
                    <div className="text-left sm:text-right">
                      <p className="text-[12px] font-semibold text-text-secondary">Kode Booking</p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="font-mono text-[18px] font-bold text-text-primary tabular-nums">
                          {activeAppt.booking_code}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeAppt.booking_code || '');
                            showToast('Kode booking berhasil disalin.', 'success');
                          }}
                          className="no-print inline-flex h-9 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-[12px] font-semibold text-primary hover:bg-primary-container/40 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Salin</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* 2-Column Ticket Metadata Grid */}
                <div className="grid grid-cols-1 gap-x-6 divide-y divide-border px-6 py-2 sm:grid-cols-2 sm:divide-y-0">
                  <InfoRow
                    icon={<UserRound className="h-4 w-4" aria-hidden="true" />}
                    label="Pasien"
                    value={
                      <div>
                        <p className="font-bold">{activeAppt.patient_name || '-'}</p>
                        <p className="text-[12px] text-text-secondary tabular-nums">
                          No. RM:{' '}
                          {activeIsPending
                            ? 'Diterbitkan saat admisi'
                            : maskRm(activeAppt.patient_rm)}
                        </p>
                      </div>
                    }
                  />
                  <InfoRow
                    icon={<Stethoscope className="h-4 w-4" aria-hidden="true" />}
                    label="Dokter Pemeriksa"
                    value={activeAppt.doctor_name || '-'}
                  />
                  <InfoRow
                    icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
                    label="Tanggal Periksa"
                    value={formatFullDate(
                      activeAppt.queue_date || activeAppt.admission_dt || activeAppt.date_str,
                    )}
                  />
                  <InfoRow
                    icon={<Clock className="h-4 w-4" aria-hidden="true" />}
                    label="Jam Praktik"
                    value={
                      <span className="tabular-nums">
                        {activeAppt.practice_hours || activeAppt.time || '-'}
                      </span>
                    }
                  />
                  <InfoRow
                    icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                    label="Penjamin"
                    value={
                      activeAppt.payplan_label ||
                      (activeIsBpjs ? 'BPJS Kesehatan' : 'Umum / Bayar Sendiri')
                    }
                  />
                  {activeAppt.clinic_building ? (
                    <InfoRow
                      icon={<MapPin className="h-4 w-4" aria-hidden="true" />}
                      label="Lokasi Gedung / Ruang"
                      value={activeAppt.clinic_building}
                    />
                  ) : null}
                </div>
              </Card>

              {activeAppt.checkin_instructions ? (
                <AlertBanner
                  tone="info"
                  title={activeAppt.checkin_instruction_title || 'Petunjuk Kedatangan'}
                >
                  {activeAppt.checkin_instructions}
                </AlertBanner>
              ) : null}

              {activeIsBpjs ? (
                <AlertBanner tone="info" title="Ketentuan Jaminan BPJS Kesehatan">
                  Jadwal BPJS Kesehatan tidak dapat dibatalkan mandiri demi menjaga kontinuitas rujukan dan terapi obat. Anda tetap dapat memilih <strong>Ubah Jadwal</strong> hingga H-1.
                </AlertBanner>
              ) : null}

              <div className="no-print flex flex-wrap gap-3">
                {activeCanReschedule ? (
                  <AppButton
                    variant="secondary"
                    size="md"
                    leftIcon={<CalendarClock className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setRescheduleOpen(true)}
                  >
                    Ubah Jadwal
                  </AppButton>
                ) : null}

                {activeCanCancel ? (
                  <AppButton
                    variant="danger"
                    size="md"
                    leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setCancelOpen(true)}
                  >
                    Batalkan Jadwal
                  </AppButton>
                ) : null}
              </div>

              <RescheduleDialog
                open={rescheduleOpen}
                onClose={() => setRescheduleOpen(false)}
                appointment={activeAppt}
                onSuccess={() => appointmentsQuery.refetch()}
              />

              <ModalDialog
                open={cancelOpen}
                onClose={() => setCancelOpen(false)}
                title="Batalkan jadwal periksa ini?"
                description="Nomor antrean Anda akan hangus dan tidak dapat dipulihkan jika mendaftar ulang pada jadwal yang sama."
              >
                <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row">
                  <AppButton
                    variant="secondary"
                    fullWidth
                    autoFocus
                    onClick={() => setCancelOpen(false)}
                  >
                    Kembali
                  </AppButton>
                  <AppButton
                    variant="danger"
                    fullWidth
                    loading={cancelling}
                    onClick={handleCancelConfirm}
                  >
                    Ya, Batalkan
                  </AppButton>
                </div>
              </ModalDialog>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
