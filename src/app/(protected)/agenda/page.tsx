'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck2, CalendarPlus, ChevronRight, Clock, UserRound } from 'lucide-react';
import clsx from 'clsx';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { bffFetch } from '@/lib/api/client';
import type { ActiveAppointment } from '@/lib/api/types';
import { isBpjsAppointment, isPendingAppointment } from '@/lib/utils/appointmentRules';
import { getAppointmentCountdown, parseDbDate } from '@/lib/utils/format';

export default function AgendaPage() {
  const [selectedPatientFilter, setSelectedPatientFilter] = useState<string>('ALL');

  const appointmentsQuery = useQuery<ActiveAppointment[]>({
    queryKey: ['appointments', 'active'],
    queryFn: () => bffFetch<ActiveAppointment[]>('/patient/appointments/active'),
  });

  const list = useMemo(() => appointmentsQuery.data ?? [], [appointmentsQuery.data]);

  const patientFilterOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const appt of list) {
      if (appt.patient_name) {
        names.set(appt.patient_name, appt.patient_name);
      }
    }
    return Array.from(names.values());
  }, [list]);

  const filtered = useMemo(() => {
    if (selectedPatientFilter === 'ALL') return list;
    return list.filter((a) => a.patient_name === selectedPatientFilter);
  }, [list, selectedPatientFilter]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">Agenda</h1>
          <p className="text-[14px] text-text-secondary">
            Daftar jadwal periksa dan tiket antrean mendatang Anda & keluarga.
          </p>
        </div>
        <Link href="/daftar-periksa">
          <AppButton size="md" leftIcon={<CalendarPlus className="h-4 w-4" aria-hidden="true" />}>
            Daftar Periksa
          </AppButton>
        </Link>
      </div>

      {/* Patient filter chips (only shown when > 1 patient has upcoming appointments) */}
      {patientFilterOptions.length > 1 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter berdasarkan pasien">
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
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : appointmentsQuery.isError ? (
        <InlineError
          title="Agenda periksa belum bisa dimuat"
          onRetry={() => appointmentsQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        /* AGENTS.md copywriting rule: empty state strictly "Belum ada jadwal periksa" */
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
        <ul role="list" className="space-y-3">
          {filtered.map((appt, index) => {
            const rawDate = appt.queue_date || appt.admission_dt || appt.date_str;
            const parsed = parseDbDate(rawDate);
            const dayNum = parsed ? parsed.format('D') : '-';
            const monthShort = parsed ? parsed.format('MMM') : '';
            const dayShort = parsed ? parsed.format('ddd') : '';
            const countdown = getAppointmentCountdown(rawDate);
            const isBpjs = isBpjsAppointment(appt);
            const isPending = isPendingAppointment(appt);
            const detailId =
              appt.id || appt.queue_id || appt.booking_code || appt.admission_id || String(index);

            return (
              <li key={String(detailId)}>
                <Link href={`/agenda/${encodeURIComponent(String(detailId))}`} className="block">
                  {/* 2-Column Agenda Card with Vertical Dashed Divider per AGENTS.md */}
                  <Card
                    noPadding
                    className="flex items-stretch overflow-hidden transition-colors hover:border-primary hover:bg-surface-muted/40"
                  >
                    {/* Left Column: Date Badge */}
                    <div className="flex w-24 shrink-0 flex-col items-center justify-center border-r border-dashed border-border-strong bg-primary-container/35 px-2 py-4 text-center tabular-nums">
                      <span className="text-[12px] font-semibold text-text-secondary">
                        {dayShort}
                      </span>
                      <span className="text-[28px] leading-9 font-bold text-primary">
                        {dayNum}
                      </span>
                      <span className="text-[12px] font-semibold text-on-primary-container">
                        {monthShort}
                      </span>
                    </div>

                    {/* Right Column: Detail Content */}
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusChip tone={isPending ? 'warning' : countdown.tone}>
                            {isPending ? 'Menunggu verifikasi' : countdown.label}
                          </StatusChip>
                          <StatusChip tone={isBpjs ? 'success' : 'info'}>
                            {appt.payplan_label || (isBpjs ? 'BPJS Kesehatan' : 'Umum')}
                          </StatusChip>
                        </div>

                        <h2 className="line-clamp-2 text-[16px] leading-6 font-bold text-text-primary break-words">
                          {appt.unit_name || 'Poliklinik'}
                        </h2>
                        <p className="line-clamp-2 text-[14px] leading-5 font-medium text-text-secondary">
                          {appt.doctor_name || 'Dokter'}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[13px] text-text-secondary">
                          {appt.patient_name ? (
                            <span className="inline-flex items-center gap-1.5">
                              <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{appt.patient_name}</span>
                            </span>
                          ) : null}
                          {appt.practice_hours || appt.time ? (
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{appt.practice_hours || appt.time}</span>
                            </span>
                          ) : null}
                          {appt.queue_number ? (
                            <span className="font-semibold text-primary tabular-nums">
                              Antrean&nbsp;{appt.queue_number}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <ChevronRight
                        className="h-5 w-5 shrink-0 text-text-tertiary"
                        aria-hidden="true"
                      />
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
