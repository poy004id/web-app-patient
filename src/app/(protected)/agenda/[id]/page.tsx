'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  Clock,
  Copy,
  MapPin,
  Printer,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserRound,
} from 'lucide-react';
import {
  AlertBanner,
  AppButton,
  Card,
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
import { formatFullDate, getAppointmentCountdown } from '@/lib/utils/format';
import { maskRm } from '@/lib/utils/mask';
import { useToast } from '@/components/providers/Providers';

export default function AgendaDetailTicketPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const lookupId = decodeURIComponent(params.id || '');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const systemConfigQuery = useQuery<SystemConfig>({
    queryKey: ['system', 'config'],
    queryFn: () => bffFetch<SystemConfig>('/system/config'),
    staleTime: 300_000,
  });

  const detailQuery = useQuery<ActiveAppointment>({
    queryKey: ['appointments', 'detail', lookupId],
    queryFn: () => bffFetch<ActiveAppointment>(`/admission-plan/${encodeURIComponent(lookupId)}`),
    enabled: Boolean(lookupId),
  });

  const listQuery = useQuery<ActiveAppointment[]>({
    queryKey: ['appointments', 'active'],
    queryFn: () => bffFetch<ActiveAppointment[]>('/patient/appointments/active'),
  });

  const appointment = useMemo(() => {
    if (detailQuery.data) return detailQuery.data;
    return (listQuery.data ?? []).find(
      (a) =>
        String(a.id) === lookupId ||
        String(a.queue_id) === lookupId ||
        String(a.booking_code) === lookupId ||
        String(a.admission_id) === lookupId,
    );
  }, [detailQuery.data, listQuery.data, lookupId]);

  const isRescheduleEnabled =
    systemConfigQuery.data?.features?.reschedule_appointment !== false;
  const isCancelEnabled =
    systemConfigQuery.data?.features?.cancel_appointment !== false;

  const isBpjs = isBpjsAppointment(appointment);
  const isPending = isPendingAppointment(appointment);
  const canReschedule = canRescheduleAppointment(appointment, isRescheduleEnabled);
  const canCancel = canSelfCancelAppointment(appointment, isCancelEnabled);

  const handleCancelConfirm = async () => {
    if (!appointment) return;
    setCancelling(true);
    try {
      await bffFetch('/admission-plan/cancel', {
        method: 'POST',
        body: {
          booking_code: appointment.booking_code,
          queue_id: appointment.queue_id
            ? Number(appointment.queue_id)
            : Number.isFinite(Number(lookupId))
              ? Number(lookupId)
              : undefined,
          reason: 'Pembatalan mandiri oleh pasien',
        },
      });
      await qc.invalidateQueries({ queryKey: ['appointments'] });
      showToast('Jadwal periksa berhasil dibatalkan.', 'success');
      setCancelOpen(false);
      router.replace('/agenda');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membatalkan jadwal periksa.',
        'danger',
      );
    } finally {
      setCancelling(false);
    }
  };

  if (detailQuery.isLoading && !appointment) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Link
          href="/agenda"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Agenda</span>
        </Link>
        <InlineError
          title="Tiket jadwal periksa tidak ditemukan"
          description="Jadwal mungkin sudah selesai atau dibatalkan."
          onRetry={() => {
            detailQuery.refetch();
            listQuery.refetch();
          }}
        />
      </div>
    );
  }

  const rawDate = appointment.queue_date || appointment.admission_dt || appointment.date_str;
  const countdown = getAppointmentCountdown(rawDate);
  const practiceHours = appointment.practice_hours || appointment.time || '-';

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="no-print flex items-center justify-between gap-2">
        <Link
          href="/agenda"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Agenda</span>
        </Link>

        <AppButton
          variant="tonal"
          size="md"
          leftIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
          onClick={() => window.print()}
        >
          Cetak / Simpan PDF
        </AppButton>
      </div>

      {/* Digital Queue Ticket Card (print-ready) */}
      <Card elevation="e1" noPadding className="print-ticket overflow-hidden">
        {/* Ticket Header */}
        <div className="brand-gradient px-6 py-5 text-center text-on-brand">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-white/85">
            Tiket Antrean Poliklinik — RSA UGM
          </p>
          <h1 className="mt-1 text-[20px] leading-7 font-bold">
            {appointment.unit_name || 'Poliklinik Rawat Jalan'}
          </h1>
        </div>

        {/* Queue Number Block with Dashed Tear Line */}
        <div className="border-b border-dashed border-border-strong px-6 py-6 text-center">
          <p className="text-[12px] font-semibold text-text-secondary">Nomor Antrean</p>
          <p className="mt-1 text-[40px] leading-[48px] font-bold text-primary tabular-nums">
            {appointment.queue_number || '-'}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <StatusChip tone={isPending ? 'warning' : 'success'}>
              {isPending ? 'Menunggu verifikasi admisi' : 'Terdaftar'}
            </StatusChip>
            <StatusChip tone={countdown.tone}>{countdown.label}</StatusChip>
          </div>
        </div>

        {/* Ticket Details */}
        <div className="divide-y divide-border px-6 py-2">
          {appointment.booking_code ? (
            <InfoRow
              label="Kode Booking"
              value={
                <span className="font-mono text-[16px] font-bold tabular-nums">
                  {appointment.booking_code}
                </span>
              }
              action={
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(appointment.booking_code || '');
                    showToast('Kode booking berhasil disalin.', 'success');
                  }}
                  className="no-print inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2.5 text-[13px] font-semibold text-primary hover:bg-primary-container/50 cursor-pointer"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Salin</span>
                </button>
              }
            />
          ) : null}

          <InfoRow
            icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
            label="Pasien"
            value={
              <div>
                <p className="font-bold">{appointment.patient_name || '-'}</p>
                <p className="text-[13px] text-text-secondary tabular-nums">
                  No. RM:{' '}
                  {isPending
                    ? 'Diterbitkan saat admisi'
                    : maskRm(appointment.patient_rm)}
                </p>
              </div>
            }
          />

          <InfoRow
            icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
            label="Dokter Pemeriksa"
            value={appointment.doctor_name || '-'}
          />

          <InfoRow
            icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
            label="Tanggal Periksa"
            value={formatFullDate(rawDate)}
          />

          <InfoRow
            icon={<Clock className="h-5 w-5" aria-hidden="true" />}
            label="Jam Praktik"
            value={<span className="tabular-nums">{practiceHours}</span>}
          />

          {appointment.clinic_building ? (
            <InfoRow
              icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
              label="Lokasi Gedung / Ruang"
              value={appointment.clinic_building}
            />
          ) : null}

          <InfoRow
            icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            label="Penjamin"
            value={appointment.payplan_label || (isBpjs ? 'BPJS Kesehatan' : 'Umum / Bayar Sendiri')}
          />
        </div>
      </Card>

      {appointment.checkin_instructions ? (
        <AlertBanner
          tone="info"
          title={appointment.checkin_instruction_title || 'Petunjuk Kedatangan (Check-in)'}
        >
          {appointment.checkin_instructions}
        </AlertBanner>
      ) : null}

      {/* Hospital Policy Notice for BPJS patients (no self-cancel allowed) */}
      {isBpjs ? (
        <AlertBanner tone="info" title="Informasi Jaminan BPJS Kesehatan">
          Demi menjaga kontinuitas rujukan dan terapi obat Anda, jadwal BPJS Kesehatan tidak dapat dibatalkan secara mandiri. Anda tetap dapat menggunakan fitur <strong>Ubah Jadwal</strong> hingga H-1 atau menghubungi petugas admisi RSA UGM.
        </AlertBanner>
      ) : null}

      {/* Action Buttons (hidden in print) */}
      <div className="no-print flex flex-col gap-2.5 sm:flex-row">
        {canReschedule ? (
          <AppButton
            variant="secondary"
            fullWidth
            leftIcon={<CalendarClock className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setRescheduleOpen(true)}
          >
            Ubah Jadwal
          </AppButton>
        ) : null}

        {/* Strictly hidden for BPJS per hospital SOP (bpjs-appointment SKILL.md §5.D) */}
        {canCancel ? (
          <AppButton
            variant="danger"
            fullWidth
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
        appointment={appointment}
        onSuccess={() => {
          detailQuery.refetch();
          listQuery.refetch();
        }}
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
    </div>
  );
}
