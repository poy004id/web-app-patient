'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, ChevronDown, ChevronUp, QrCode } from 'lucide-react';
import { Skeleton } from '@/components/ui/Primitives';
import { bffFetch } from '@/lib/api/client';
import type { PaymentInstructionGroup } from '@/lib/api/types';
import { formatRupiah } from '@/lib/utils/format';

interface PaymentInstructionsCardProps {
  type: 'qris' | 'va';
  bic?: string | null;
  vaNumber?: string | null;
  amount?: number | null;
  defaultOpen?: boolean;
}

function formatGuideTitle(title: string): string {
  return title === 'Bank Lain' ? title : title.replace(/^Bank\s+/i, '');
}

function hydrateStepText(step: string, vaNumber?: string | null, amount?: number | null): string {
  let text = step;
  if (vaNumber) {
    text = text.replace(/\{va_number\}/g, vaNumber);
  }
  if (typeof amount === 'number' && Number.isFinite(amount)) {
    text = text.replace(/\{amount\}/g, formatRupiah(amount));
  }
  return text;
}

/**
 * Reusable dynamic payment instruction accordion powered by `/patient/billing/payment-instructions`.
 * Shared across Billing Detail and Telemedicine Payment screens; hydrates `{va_number}` and `{amount}`.
 */
export function PaymentInstructionsCard({
  type,
  bic,
  vaNumber,
  amount,
  defaultOpen = true,
}: PaymentInstructionsCardProps) {
  const [expandedTitle, setExpandedTitle] = useState<string | null>(null);

  const query = useQuery<PaymentInstructionGroup[]>({
    queryKey: ['billing', 'instructions', type, bic || ''],
    queryFn: async () => {
      const res = await bffFetch<PaymentInstructionGroup[]>(
        '/patient/billing/payment-instructions',
        {
          params: {
            type,
            ...(bic ? { bic } : {}),
          },
        },
      );
      return Array.isArray(res) ? res : [];
    },
    staleTime: 3_600_000,
  });

  const groups = query.data ?? [];
  const activeTitle =
    expandedTitle !== null
      ? expandedTitle
      : defaultOpen && groups.length > 0
        ? groups[0].title
        : null;

  return (
    <section
      aria-label="Cara Pembayaran"
      className="no-print space-y-3 rounded-2xl border border-border bg-surface p-4"
    >
      <div className="space-y-0.5">
        <h3 className="text-[14px] font-bold text-text-primary">Cara Pembayaran</h3>
        <p className="text-[12px] text-text-secondary">
          {type === 'va'
            ? 'Pilih bank atau kanal pembayaran yang Anda gunakan.'
            : 'Ikuti langkah berikut untuk menyelesaikan pembayaran melalui QRIS.'}
        </p>
      </div>

      {query.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl bg-surface-muted p-3.5 text-[13px] leading-5 text-text-secondary">
          {type === 'va' ? (
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>Buka aplikasi mobile banking atau ATM bank Anda.</li>
              <li>Pilih menu <strong>Transfer / Pembayaran Virtual Account</strong>.</li>
              <li>
                Masukkan nomor Virtual Account{' '}
                {vaNumber ? <strong className="font-mono text-text-primary">{vaNumber}</strong> : 'di atas'}.
              </li>
              <li>
                Pastikan nama pasien dan nominal{' '}
                {amount ? <strong className="text-text-primary">{formatRupiah(amount)}</strong> : 'tagihan'}{' '}
                sudah sesuai, lalu selesaikan pembayaran.
              </li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>Buka aplikasi mobile banking atau dompet digital yang mendukung QRIS.</li>
              <li>Pilih menu <strong>Scan / Bayar QRIS</strong> lalu pindai kode QR di atas (atau unggah gambar QRIS yang telah diunduh).</li>
              <li>Pastikan nominal tagihan sudah sesuai dan konfirmasi pembayaran.</li>
            </ol>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {groups.map((guide, idx) => {
            const isExpanded = activeTitle === guide.title;
            return (
              <div
                key={`${guide.title}-${idx}`}
                className="overflow-hidden rounded-xl border border-border bg-surface"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedTitle(isExpanded ? '' : guide.title)}
                  className="flex min-h-[46px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[13px] font-semibold text-text-primary hover:bg-surface-muted cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    {type === 'va' ? (
                      <Building2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    ) : (
                      <QrCode className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                    <span>{formatGuideTitle(guide.title)}</span>
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
                  )}
                </button>

                {isExpanded ? (
                  <div className="space-y-3 border-t border-border bg-surface-muted/40 p-3.5 text-[13px] text-text-secondary">
                    {(guide.channels ?? []).map((ch, cIdx) => (
                      <div key={`${ch.name}-${cIdx}`} className="space-y-1.5 rounded-xl bg-surface p-3">
                        <p className="text-[13px] font-bold text-text-primary">{ch.name}</p>
                        <ol className="list-decimal space-y-1 pl-4 leading-5">
                          {(ch.steps ?? []).map((step, sIdx) => (
                            <li key={sIdx}>{hydrateStepText(step, vaNumber, amount)}</li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
