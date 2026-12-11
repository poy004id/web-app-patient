'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import type { BpjsReferralSelection } from '@/lib/utils/booking';
import { formatCardDate } from '@/lib/utils/format';

/**
 * Sleek Accordion Referral Context Strip (~42px collapsed) per AGENTS.md:
 * - Default (Collapsed): BPJS shield icon + target clinic name + micro pill expiry badge + chevron toggle.
 * - Expanded: selectable referral number, referring facility, full diagnosis, and switch referral action.
 */
export function BpjsReferralAccordionStrip({
  referral,
  onChangeReferral,
}: {
  referral: BpjsReferralSelection;
  onChangeReferral?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-2xl border border-info-outline bg-info-bg/75 text-text-primary">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((e) => !e)}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left cursor-pointer"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success-text" aria-hidden="true" />
          <span className="truncate text-[14px] font-bold text-text-primary">
            {referral.poliNama || referral.poliKode}
          </span>
          {referral.berlakuSampai ? (
            <span className="inline-flex shrink-0 items-center rounded-md bg-surface px-[7px] py-[2px] text-[12px] leading-4 font-semibold text-info-text tabular-nums">
              s.d.&nbsp;{formatCardDate(referral.berlakuSampai)}
            </span>
          ) : referral.isOfflineUpload ? (
            <span className="inline-flex shrink-0 items-center rounded-md bg-warning-bg px-[7px] py-[2px] text-[12px] leading-4 font-semibold text-warning-text">
              Rujukan fisik
            </span>
          ) : null}
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
        )}
      </button>

      {expanded ? (
        <div className="space-y-2 border-t border-info-outline/60 bg-surface px-4 py-3 text-[13px] rounded-b-2xl">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <p className="text-[12px] text-text-secondary">Nomor Rujukan</p>
              <p className="font-mono font-semibold text-text-primary select-all tabular-nums">
                {referral.insRefNumber || '-'}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-text-secondary">Faskes Perujuk</p>
              <p className="font-semibold text-text-primary">{referral.faskesPerujuk || '-'}</p>
            </div>
            <div>
              <p className="text-[12px] text-text-secondary">Diagnosis Rujukan</p>
              <p className="font-semibold text-text-primary">{referral.diagnosa || '-'}</p>
            </div>
          </div>

          {onChangeReferral ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={onChangeReferral}
                className="min-h-[40px] text-[13px] font-semibold text-primary hover:underline cursor-pointer"
              >
                Ganti surat rujukan
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
