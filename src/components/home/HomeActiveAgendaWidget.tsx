'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck2, ChevronRight } from 'lucide-react';
import { Card, StatusChip } from '@/components/ui/Primitives';
import { bffFetch } from '@/lib/api/client';
import type { ActiveAppointment } from '@/lib/api/types';
import { useSession } from '@/lib/hooks/useSession';
import { formatCardDate, getAppointmentCountdown } from '@/lib/utils/format';

export function HomeActiveAgendaWidget() {
  const { data: session } = useSession();

  const agendaQuery = useQuery<ActiveAppointment[]>({
    queryKey: ['appointments', 'active'],
    queryFn: () => bffFetch<ActiveAppointment[]>('/patient/appointments/active'),
    enabled: Boolean(session?.authenticated),
  });

  if (!session?.authenticated) return null;
  const list = agendaQuery.data ?? [];
  if (list.length === 0) return null;

  const nextAppt = list[0];
  const lookupId =
    nextAppt.id || nextAppt.queue_id || nextAppt.booking_code || nextAppt.admission_id || '';
  const rawDate = nextAppt.queue_date || nextAppt.admission_dt || nextAppt.date_str;
  const countdown = getAppointmentCountdown(rawDate);

  return (
    <section aria-label="Jadwal periksa mendatang">
      <Link href={lookupId ? `/agenda/${encodeURIComponent(String(lookupId))}` : '/agenda'}>
        <Card
          elevation="e1"
          className="flex items-center justify-between gap-4 border border-primary/25 p-4 transition-colors hover:bg-surface-muted"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
              <CalendarCheck2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold text-primary">Jadwal Periksa Anda</span>
                <StatusChip
                  tone={
                    countdown.tone === 'neutral'
                      ? 'neutral'
                      : countdown.tone
                  }
                >
                  {countdown.label}
                </StatusChip>
              </div>
              <p className="line-clamp-2 text-[16px] leading-6 font-bold text-text-primary">
                {nextAppt.unit_name || 'Poliklinik'} · {nextAppt.doctor_name || 'Dokter'}
              </p>
              <p className="text-[13px] text-text-secondary tabular-nums">
                {formatCardDate(rawDate)}
                {nextAppt.practice_hours || nextAppt.time
                  ? ` · ${nextAppt.practice_hours || nextAppt.time}`
                  : ''}
                {nextAppt.queue_number ? ` · Antrean\u00A0${nextAppt.queue_number}` : ''}
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-text-secondary" aria-hidden="true" />
        </Card>
      </Link>
    </section>
  );
}
