'use client';

import React from 'react';
import { Check, Circle } from 'lucide-react';
import clsx from 'clsx';

export interface ConsultationStepItem {
  key: string;
  label: string;
  status: 'done' | 'active' | 'todo';
  meta?: string;
  trailing?: string;
}

export function ConsultationProgressSteps({ steps }: { steps: ConsultationStepItem[] }) {
  return (
    <ol className="space-y-3" aria-label="Tahapan konsultasi">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        return (
          <li key={step.key} className="relative flex items-start gap-3">
            {!isLast ? (
              <span
                aria-hidden="true"
                className={clsx(
                  'absolute left-[11px] top-6 h-[calc(100%+4px)] w-0.5',
                  step.status === 'done' ? 'bg-primary' : 'bg-border',
                )}
              />
            ) : null}

            <span
              className={clsx(
                'relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                step.status === 'done'
                  ? 'border-primary bg-primary text-on-primary'
                  : step.status === 'active'
                    ? 'border-primary bg-primary-container text-primary'
                    : 'border-border-strong bg-surface text-text-tertiary',
              )}
            >
              {step.status === 'done' ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Circle
                  className={clsx('h-2.5 w-2.5', step.status === 'active' && 'fill-primary')}
                  aria-hidden="true"
                />
              )}
            </span>

            <div className="flex min-w-0 flex-1 items-start justify-between gap-2 pb-1">
              <div className="min-w-0">
                <p
                  className={clsx(
                    'text-[14px] leading-5',
                    step.status === 'todo'
                      ? 'font-medium text-text-secondary'
                      : 'font-semibold text-text-primary',
                  )}
                >
                  {step.label}
                </p>
                {step.meta ? (
                  <p className="mt-0.5 text-[12px] text-text-secondary">{step.meta}</p>
                ) : null}
              </div>
              {step.trailing ? (
                <span className="shrink-0 text-[13px] font-semibold text-text-primary tabular-nums">
                  {step.trailing}
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
