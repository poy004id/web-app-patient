'use client';

import React, { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import dayjs from 'dayjs';
import 'dayjs/locale/id';
import { safeSetHTML } from '@/lib/utils/sanitize';
import type { ScheduleDay } from '@/lib/api/types';

dayjs.locale('id');

/* ── DateStrip (design-system.md §7: 48x64 cells, week pagination) ─────────── */

export function DateStrip({
  days,
  selectedIndex,
  onSelectIndex,
  canPrevWeek,
  canNextWeek,
  onPrevWeek,
  onNextWeek,
  loading,
}: {
  days: ScheduleDay[];
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  canPrevWeek: boolean;
  canNextWeek: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  loading?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5 rounded-2xl border border-border bg-surface p-1.5 sm:gap-2 sm:p-2">
      <button
        type="button"
        onClick={onPrevWeek}
        disabled={!canPrevWeek || loading}
        aria-label="Minggu sebelumnya"
        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-text-primary hover:bg-surface-muted disabled:opacity-35 sm:h-12 sm:w-12 cursor-pointer disabled:cursor-not-allowed"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>

      <div className="flex flex-1 snap-x snap-mandatory gap-1 overflow-x-auto sm:grid sm:grid-cols-7">
        {days.map((d, idx) => {
          const parsed = dayjs(d.date);
          const dayShort = parsed.isValid() ? parsed.format('ddd') : d.sortDay || d.day.slice(0, 3);
          const dayNum = parsed.isValid() ? parsed.format('D') : d.date.slice(-2);
          const monthShort = parsed.isValid() ? parsed.format('MMM') : '';
          const active = idx === selectedIndex;

          return (
            <button
              key={d.date}
              type="button"
              onClick={() => onSelectIndex(idx)}
              aria-pressed={active}
              className={clsx(
                'flex min-h-[62px] min-w-[52px] shrink-0 snap-start flex-col items-center justify-center rounded-xl px-1.5 py-1.5 transition-colors sm:min-w-0 cursor-pointer tabular-nums',
                active
                  ? 'bg-primary text-on-primary font-semibold'
                  : 'text-text-primary hover:bg-surface-muted',
              )}
            >
              <span
                className={clsx(
                  'text-[12px] leading-4 font-medium',
                  active ? 'text-on-primary/90' : 'text-text-secondary',
                )}
              >
                {dayShort}
              </span>
              <span className="text-[17px] leading-6 font-bold">{dayNum}</span>
              {monthShort ? (
                <span
                  className={clsx(
                    'text-[11px] leading-3',
                    active ? 'text-on-primary/85' : 'text-text-tertiary',
                  )}
                >
                  {monthShort}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onNextWeek}
        disabled={!canNextWeek || loading}
        aria-label="Minggu berikutnya"
        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-text-primary hover:bg-surface-muted disabled:opacity-35 sm:h-12 sm:w-12 cursor-pointer disabled:cursor-not-allowed"
      >
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}

/* ── SafeHtmlView (sanitized Informed Consent HTML renderer) ───────────────── */

export function SafeHtmlView({ html, className }: { html: string; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    void safeSetHTML(el, html);
  }, [html]);

  return (
    <div
      ref={containerRef}
      className={clsx(
        'space-y-2 text-[13px] leading-5 text-text-secondary [&_strong]:text-text-primary [&_b]:text-text-primary [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5',
        className,
      )}
    />
  );
}
