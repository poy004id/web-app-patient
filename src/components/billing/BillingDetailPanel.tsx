'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Printer,
  RefreshCw,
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
import { LocalQrisCard } from './LocalQrisCard';
import { bffFetch } from '@/lib/api/client';
import type { BillingDetail, PaymentInstructionGroup } from '@/lib/api/types';
import { formatFullDate, formatRupiah, parseDbDate } from '@/lib/utils/format';
import { useToast } from '@/components/providers/Providers';

const pad2 = (n: number) => String(n).padStart(2, '0');
const TIME_LOW_SECONDS = 15 * 60;

export function BillingDetailPanel({
  uuid,
  type,
  onSwitchUuid,
}: {
  uuid: string;
  type: 'qris' | 'va';
  onSwitchUuid?: (newUuid: string) => void;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [timeLeft, setTimeLeft] = useState('');
  const [isTimeLow, setIsTimeLow] = useState(false);
  const [expiredForUuid, setExpiredForUuid] = useState<string | null>(null);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [checkingManual, setCheckingManual] = useState(false);

  const safeType: 'qris' | 'va' = type === 'va' ? 'va' : 'qris';

  const detailQuery = useQuery<BillingDetail>({
    queryKey: ['billing', 'detail', uuid, safeType],
    queryFn: () =>
      bffFetch<BillingDetail>(`/patient/billing/${encodeURIComponent(uuid)}/detail`, {
        params: { type: safeType },
      }),
    enabled: Boolean(uuid && safeType),
  });

  const billing = detailQuery.data;
  const isPaid = billing?.status === 'paid';
  const isQrisExpired = Boolean(
    billing &&
      billing.type === 'qris' &&
      (expiredForUuid === uuid ||
        (billing.due_date &&
          dayjs().isAfter(parseDbDate(billing.due_date) || dayjs(billing.due_date)))),
  );
  const isTelemedicineBill = billing?.billing_category === 'telemedicine';
  const shouldPoll = Boolean(billing && !isPaid && !isQrisExpired);

  // Silent 15-second status polling while open & unpaid (capped at 10 minutes)
  const pollStartedRef = useRef<number | null>(null);
  useEffect(() => {
    if (!shouldPoll) return;
    pollStartedRef.current = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - (pollStartedRef.current ?? Date.now()) > 10 * 60 * 1000) {
        clearInterval(timer);
        return;
      }
      void detailQuery.refetch();
    }, 15_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldPoll, uuid]);

  // Invalidate list once paid
  useEffect(() => {
    if (isPaid) {
      void qc.invalidateQueries({ queryKey: ['billing', 'list'] });
    }
  }, [isPaid, qc]);

  // Countdown timer
  useEffect(() => {
    if (!billing?.due_date || isPaid || isQrisExpired) {
      return;
    }
    const due = parseDbDate(billing.due_date) || dayjs(billing.due_date);
    const tick = () => {
      const diff = due.diff(dayjs(), 'second');
      setIsTimeLow(diff < TIME_LOW_SECONDS);
      if (diff <= 0) {
        setTimeLeft('00:00:00');
        setExpiredForUuid(uuid);
        return;
      }
      setTimeLeft(
        `${pad2(Math.floor(diff / 3600))}:${pad2(Math.floor((diff % 3600) / 60))}:${pad2(diff % 60)}`,
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [billing?.due_date, isPaid, isQrisExpired, uuid]);

  const instructionsQuery = useQuery<PaymentInstructionGroup[]>({
    queryKey: ['billing', 'instructions', billing?.type || type, billing?.bic || ''],
    queryFn: () =>
      bffFetch<PaymentInstructionGroup[]>('/patient/billing/payment-instructions', {
        params: { type: billing?.type || type, bic: billing?.bic || undefined },
      }),
    enabled: instructionsOpen && Boolean(billing),
    staleTime: 3_600_000,
  });

  const handleManualCheck = async () => {
    setCheckingManual(true);
    try {
      const res = await detailQuery.refetch();
      if (res.data?.status === 'paid') {
        showToast('Pembayaran telah diterima. Terima kasih!', 'success');
        void qc.invalidateQueries({ queryKey: ['billing', 'list'] });
      } else {
        showToast('Pembayaran belum kami terima. Coba lagi beberapa saat setelah membayar.', 'info');
      }
    } finally {
      setCheckingManual(false);
    }
  };

  if (detailQuery.isLoading) {
    return (
      <Card className="space-y-4 p-6">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-64 w-full" />
      </Card>
    );
  }

  if (detailQuery.isError || !billing) {
    return (
      <InlineError
        title="Rincian tagihan belum bisa dimuat"
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  const isQris = billing.type === 'qris' && Boolean(billing.qr_string);
  const isVa = billing.type === 'va' && Boolean(billing.va_number);

  return (
    <div className="space-y-4">
      <Card elevation="e1" className="print-ticket space-y-5 p-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip
                tone={isPaid ? 'success' : isQrisExpired ? 'danger' : 'warning'}
                icon={isPaid ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : undefined}
              >
                {isPaid ? 'Lunas' : isQrisExpired ? 'Kedaluwarsa' : 'Menunggu Pembayaran'}
              </StatusChip>
              <StatusChip tone="info">
                {billing.type === 'qris' ? 'QRIS' : billing.bank_name || 'Virtual Account'}
              </StatusChip>
            </div>
            <h2 className="text-[20px] leading-7 font-bold text-text-primary">
              {billing.billing_info || 'Tagihan Layanan Rumah Sakit'}
            </h2>
            <p className="text-[13px] text-text-secondary">
              Pasien: <strong className="text-text-primary">{billing.patient_name || '-'}</strong>
            </p>
          </div>

          <AppButton
            variant="tonal"
            size="md"
            className="no-print"
            leftIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
            onClick={() => window.print()}
          >
            Cetak Bukti
          </AppButton>
        </div>

        {/* Payment Surface: Paid Banner OR Local QRIS OR Virtual Account */}
        {isPaid ? (
          <AlertBanner tone="success" title="Pembayaran telah diterima">
            Tagihan sebesar <strong className="tabular-nums">{formatRupiah(billing.billing_amount)}</strong> telah lunas
            {billing.paid_at ? ` pada ${formatFullDate(billing.paid_at)}` : ''}.
          </AlertBanner>
        ) : isQris && billing.qr_string ? (
          <LocalQrisCard
            uuid={uuid}
            billingId={billing.billing_id}
            amount={billing.billing_amount}
            qrString={billing.qr_string}
            timeLeft={timeLeft}
            isTimeLow={isTimeLow}
            isExpired={isQrisExpired}
            isTelemedicineBill={isTelemedicineBill}
            onRegenerated={(newUuid) => {
              void qc.invalidateQueries({ queryKey: ['billing', 'list'] });
              if (newUuid && onSwitchUuid) {
                onSwitchUuid(newUuid);
              } else {
                void detailQuery.refetch();
              }
            }}
          />
        ) : isVa && billing.va_number ? (
          <div className="space-y-4 rounded-2xl border border-border bg-surface-muted/50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-text-secondary">
                Nomor Virtual Account {billing.bank_name || ''}
              </p>
              {timeLeft ? (
                <StatusChip
                  tone={isTimeLow ? 'warning' : 'info'}
                  icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Sisa waktu: {timeLeft}
                </StatusChip>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface px-4 py-3">
              <span className="font-mono text-[22px] font-bold tracking-wider text-primary tabular-nums select-all">
                {billing.va_number}
              </span>
              <AppButton
                variant="tonal"
                size="md"
                className="no-print"
                leftIcon={<Copy className="h-4 w-4" aria-hidden="true" />}
                onClick={() => {
                  navigator.clipboard?.writeText(billing.va_number || '');
                  showToast('Nomor Virtual Account berhasil disalin.', 'success');
                }}
              >
                Salin VA
              </AppButton>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[13px] text-text-secondary">Total yang harus dibayar</span>
              <span className="text-[22px] font-bold text-text-primary tabular-nums">
                {formatRupiah(billing.billing_amount)}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-surface-muted/50 p-4 text-center">
            <p className="text-[13px] text-text-secondary">Total Tagihan</p>
            <p className="mt-1 text-[28px] font-bold text-text-primary tabular-nums">
              {formatRupiah(billing.billing_amount)}
            </p>
          </div>
        )}

        {/* Manual Status Check Action */}
        {!isPaid && !isQrisExpired ? (
          <div className="no-print">
            <AppButton
              fullWidth
              loading={checkingManual}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={handleManualCheck}
            >
              Periksa Status Pembayaran
            </AppButton>
          </div>
        ) : null}

        {/* Dynamic Payment Instructions Accordion */}
        {!isPaid && (isQris || isVa) ? (
          <div className="no-print rounded-xl border border-border">
            <button
              type="button"
              aria-expanded={instructionsOpen}
              onClick={() => setInstructionsOpen((o) => !o)}
              className="flex min-h-[48px] w-full items-center justify-between px-4 py-2.5 text-[14px] font-semibold text-text-primary hover:bg-surface-muted cursor-pointer"
            >
              <span>Panduan cara membayar</span>
              {instructionsOpen ? (
                <ChevronUp className="h-4 w-4 text-text-secondary" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-text-secondary" aria-hidden="true" />
              )}
            </button>
            {instructionsOpen ? (
              <div className="space-y-4 border-t border-border p-4 text-[13px] text-text-secondary">
                {instructionsQuery.isLoading ? (
                  <Skeleton className="h-20 w-full" />
                ) : (instructionsQuery.data ?? []).length === 0 ? (
                  <p>
                    Gunakan aplikasi mobile banking atau ATM pilihan Anda, masukkan nomor tujuan atau pindai QRIS, lalu pastikan nominal sesuai tagihan.
                  </p>
                ) : (
                  (instructionsQuery.data ?? []).map((group) => (
                    <div key={group.title} className="space-y-2.5">
                      <p className="font-bold text-text-primary">{group.title}</p>
                      {group.channels.map((ch) => (
                        <div key={ch.name} className="space-y-1 rounded-xl bg-surface-muted p-3">
                          <p className="font-semibold text-text-primary">{ch.name}</p>
                          <ol className="list-decimal space-y-1 pl-4">
                            {ch.steps.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ol>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Billing Metadata */}
        <div className="grid grid-cols-1 gap-x-6 divide-y divide-border border-t border-border pt-2 sm:grid-cols-2 sm:divide-y-0">
          <InfoRow label="Nomor Tagihan" value={<span className="font-mono tabular-nums">{billing.billing_id || '-'}</span>} />
          <InfoRow label="Tanggal Tagihan" value={formatFullDate(billing.created_at)} />
          {billing.admission_date ? (
            <InfoRow label="Tanggal Kunjungan" value={formatFullDate(billing.admission_date)} />
          ) : null}
          {billing.paid_at ? (
            <InfoRow label="Waktu Pembayaran" value={formatFullDate(billing.paid_at)} />
          ) : null}
        </div>

        {/* Itemized Lines */}
        {billing.items && billing.items.length > 0 ? (
          <div className="space-y-2.5 border-t border-border pt-4">
            <h3 className="text-[14px] font-bold text-text-primary">Rincian Item Tagihan</h3>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full border-collapse text-left text-[13px]">
                <caption className="visually-hidden">Rincian item tagihan</caption>
                <thead className="bg-surface-muted text-[12px] font-semibold text-text-secondary">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5">Layanan / Tindakan</th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {billing.items.map((line, idx) => {
                    const qty = line.qty ?? line.quantity ?? 1;
                    const total = line.subtotal ?? line.amount ?? line.price ?? 0;
                    return (
                      <tr key={idx}>
                        <td className="px-3.5 py-2.5 text-text-primary">
                          {line.item_name || line.name || line.description || 'Item layanan'}
                          {qty > 1 ? (
                            <span className="ml-1 text-text-secondary tabular-nums">× {qty}</span>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-semibold text-text-primary tabular-nums">
                          {formatRupiah(total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
