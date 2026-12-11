'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import {
  AlertBanner,
  AppButton,
  Card,
  InlineError,
  Skeleton,
} from '@/components/ui/Primitives';
import { bffFetch } from '@/lib/api/client';
import type { ActiveAppointment, DoctorScheduleDetail } from '@/lib/api/types';
import { getRescheduleDateBounds, isBpjsAppointment } from '@/lib/utils/appointmentRules';
import { formatFullDate, formatTimeRange, toIsoDateOnly } from '@/lib/utils/format';
import { useToast } from '@/components/providers/Providers';

export function RescheduleDialog({
  open,
  onClose,
  appointment,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  appointment: ActiveAppointment;
  onSuccess: () => void;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const isBpjs = isBpjsAppointment(appointment);
  const bounds = useMemo(() => getRescheduleDateBounds(appointment), [appointment]);
  const currentIso = toIsoDateOnly(
    appointment.queue_date || appointment.admission_dt || appointment.date_str,
  );

  const [selectedSlot, setSelectedSlot] = useState<DoctorScheduleDetail | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const schedulesQuery = useQuery<DoctorScheduleDetail[]>({
    queryKey: ['reschedule', 'doctor-schedules', appointment.dr_user_id, bounds.minDate],
    queryFn: () =>
      bffFetch<DoctorScheduleDetail[]>(`/doctors/${appointment.dr_user_id}/schedules`, {
        params: {
          start_date: bounds.minDate,
          end_date: bounds.maxDate || undefined,
        },
      }),
    enabled: open && Boolean(appointment.dr_user_id),
  });

  const eligibleSlots = useMemo(() => {
    const raw = schedulesQuery.data ?? [];
    return raw.filter((slot) => {
      const iso = toIsoDateOnly(slot.schedule_date);
      if (!iso) return false;
      if (iso === currentIso) return false;
      if (iso < bounds.minDate) return false;
      if (bounds.maxDate && iso > bounds.maxDate) return false;
      if (slot.is_available === false) return false;
      return Boolean(slot.schedule_id);
    });
  }, [bounds.maxDate, bounds.minDate, currentIso, schedulesQuery.data]);

  const handleConfirmReschedule = async () => {
    if (!selectedSlot || !appointment.booking_code) return;
    const newDateIso = toIsoDateOnly(selectedSlot.schedule_date);
    if (!newDateIso) return;

    setSubmitting(true);
    setError(null);
    try {
      await bffFetch('/admission-plan/reschedule', {
        method: 'POST',
        body: {
          booking_code: appointment.booking_code,
          new_admission_dt: newDateIso,
          schedule_id: selectedSlot.schedule_id,
          reason: 'Ubah jadwal mandiri oleh pasien via web',
        },
      });
      await qc.invalidateQueries({ queryKey: ['appointments'] });
      showToast(
        `Jadwal periksa berhasil dipindahkan ke ${formatFullDate(newDateIso)}.`,
        'success',
      );
      setSelectedSlot(null);
      onClose();
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengubah jadwal periksa. Silakan coba lagi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        setSelectedSlot(null);
        setError(null);
        onClose();
      }}
      title="Ubah Jadwal Periksa"
      description={`${appointment.doctor_name || 'Dokter'} · ${appointment.unit_name || 'Poliklinik'}`}
      maxWidthClass="md:max-w-xl"
    >
      <div className="space-y-4">
        {isBpjs ? (
          <AlertBanner tone="warning" title="Ketentuan Ubah Jadwal BPJS Kesehatan">
            <ul className="list-disc space-y-1 pl-4">
              <li>Dokter DPJP dan poliklinik terkunci sesuai rujukan/surat kontrol.</li>
              <li>Tanggal hanya dapat dimundurkan dari jadwal semula (mulai {formatFullDate(bounds.minDate)}).</li>
              <li>
                <strong>Pastikan persediaan obat Anda mencukupi hingga jadwal periksa baru.</strong>
              </li>
            </ul>
          </AlertBanner>
        ) : (
          <AlertBanner tone="info">
            Pilih tanggal praktik dokter pengganti mulai {formatFullDate(bounds.minDate)}.
          </AlertBanner>
        )}

        {error ? (
          <AlertBanner tone="danger" role="alert">
            {error}
          </AlertBanner>
        ) : null}

        {!appointment.dr_user_id ? (
          <AlertBanner tone="warning">
            Pengubahan jadwal mandiri belum tersedia untuk pendaftaran ini. Silakan hubungi petugas admisi RSA UGM.
          </AlertBanner>
        ) : schedulesQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : schedulesQuery.isError ? (
          <InlineError
            title="Jadwal pengganti belum bisa dimuat"
            onRetry={() => schedulesQuery.refetch()}
          />
        ) : eligibleSlots.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-text-secondary">
            Tidak ditemukan jadwal praktik pengganti yang tersedia dalam rentang tanggal yang diizinkan.
          </p>
        ) : (
          <ul role="list" className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {eligibleSlots.map((slot) => {
              const active = selectedSlot?.schedule_id === slot.schedule_id && selectedSlot?.schedule_date === slot.schedule_date;
              return (
                <li key={`${slot.schedule_id}-${slot.schedule_date}`}>
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <Card
                      className={
                        active
                          ? 'border-2 border-primary bg-primary-container/35 p-3.5'
                          : 'p-3.5 hover:bg-surface-muted'
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-[15px] font-bold text-text-primary">
                          <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                          <span>{formatFullDate(slot.schedule_date)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-secondary tabular-nums">
                          <Clock className="h-4 w-4" aria-hidden="true" />
                          <span>{formatTimeRange(slot.start_time, slot.stop_time)}</span>
                        </span>
                      </div>
                    </Card>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row">
          <AppButton variant="secondary" fullWidth onClick={onClose}>
            Batal
          </AppButton>
          <AppButton
            fullWidth
            loading={submitting}
            disabled={!selectedSlot}
            onClick={handleConfirmReschedule}
          >
            Ya, Ubah Jadwal
          </AppButton>
        </div>
      </div>
    </ModalDialog>
  );
}
