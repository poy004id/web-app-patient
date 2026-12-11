'use client';

import React from 'react';
import { Clock, MapPin, UserRound } from 'lucide-react';
import { AppButton, Card, StatusChip, type SemanticTone } from '@/components/ui/Primitives';
import type { ClinicSchedule } from '@/lib/api/types';
import { formatTimeRange } from '@/lib/utils/format';

function resolveAvailabilityChip(schedule: ClinicSchedule): {
  tone: SemanticTone;
  label: string;
} {
  const status = schedule.availability_status;
  if (status) {
    const toneMap: Record<typeof status.type, SemanticTone> = {
      available: 'success',
      warning: 'warning',
      full: 'danger',
    };
    const countSuffix =
      status.show_count && typeof schedule.quota_remaining === 'number'
        ? ` (${schedule.quota_remaining})`
        : '';
    return {
      tone: toneMap[status.type] || 'info',
      label: `${status.label}${countSuffix}`,
    };
  }

  return schedule.is_available
    ? { tone: 'success', label: 'Tersedia' }
    : { tone: 'danger', label: 'Kuota penuh' };
}

/**
 * Doctor session card adhering strictly to design-system.md §10 & AGENTS.md:
 * - Backend single source of truth for availability_status (zero hardcoded quota thresholds).
 * - Long doctor names + degrees never share a horizontal row with fixed badges; chips live on their own row.
 */
export function ScheduleCardItem({
  schedule,
  ctaLabel = 'Daftar Periksa',
  onSelect,
}: {
  schedule: ClinicSchedule;
  ctaLabel?: string;
  onSelect: (schedule: ClinicSchedule) => void;
}) {
  const chip = resolveAvailabilityChip(schedule);
  const canBook = schedule.is_available !== false && schedule.availability_status?.type !== 'full';

  return (
    <Card className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
          {schedule.label ? <StatusChip tone="neutral">{schedule.label}</StatusChip> : null}
        </div>

        <div className="flex items-start gap-3">
          <div
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary"
            aria-hidden="true"
          >
            <UserRound className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-3 text-[16px] leading-6 font-bold text-text-primary break-words">
              {schedule.dr_nm}
            </h3>
            {schedule.profession_nm ? (
              <p className="line-clamp-2 text-[13px] leading-[18px] text-text-secondary">
                {schedule.profession_nm}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-13 text-[13px] text-text-secondary">
          <span className="inline-flex items-center gap-1.5 font-medium text-text-primary tabular-nums">
            <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{formatTimeRange(schedule.start_time, schedule.stop_time)}</span>
          </span>
          {schedule.clinic_nm ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-text-tertiary" aria-hidden="true" />
              <span>{schedule.clinic_nm}</span>
            </span>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 sm:self-center">
        <AppButton
          variant={canBook ? 'primary' : 'secondary'}
          size="md"
          disabled={!canBook}
          fullWidth
          onClick={() => onSelect(schedule)}
        >
          {canBook ? ctaLabel : 'Penuh'}
        </AppButton>
      </div>
    </Card>
  );
}
