'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ChevronRight, Receipt } from 'lucide-react';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { BillingDetailPanel } from '@/components/billing/BillingDetailPanel';
import { bffFetch } from '@/lib/api/client';
import type { BillingListItem, BillingListResponse, LinkedPatient } from '@/lib/api/types';
import { extractNumericPatientId } from '@/lib/utils/booking';
import { formatCardDate, formatRupiah } from '@/lib/utils/format';

function resolveBillingPaymentType(item: BillingListItem): 'qris' | 'va' {
  if (item.payment_method === 'qris' || item.payment_method === 'va') {
    return item.payment_method;
  }
  if (item.type === 'qris' || item.type === 'va') {
    return item.type;
  }
  return item.va_number ? 'va' : 'qris';
}

export default function TagihanPage() {
  const router = useRouter();
  const [status, setStatus] = useState<'unpaid' | 'paid'>('unpaid');
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [selectedBill, setSelectedBill] = useState<{ uuid: string; type: 'qris' | 'va' } | null>(
    null,
  );

  const patientsQuery = useQuery<LinkedPatient[]>({
    queryKey: ['patients', 'linked'],
    queryFn: () => bffFetch<LinkedPatient[]>('/patient/linked'),
  });

  const billingsQuery = useQuery<BillingListResponse>({
    queryKey: ['billing', 'list', status, selectedPatientId ?? 'all', page],
    queryFn: () =>
      bffFetch<BillingListResponse>('/patient/billing/all', {
        params: {
          status,
          page,
          limit: 15,
          patient_id: selectedPatientId || undefined,
        },
      }),
  });

  const items = useMemo(() => billingsQuery.data?.items ?? [], [billingsQuery.data]);
  const summary = billingsQuery.data?.summary;

  const activeBill = useMemo(() => {
    if (selectedBill && items.some((i) => i.uuid === selectedBill.uuid)) {
      return selectedBill;
    }
    if (items[0]) {
      return { uuid: items[0].uuid, type: resolveBillingPaymentType(items[0]) };
    }
    return null;
  }, [items, selectedBill]);

  const verifiedPatients = useMemo(
    () =>
      (patientsQuery.data ?? [])
        .map((p) => ({
          id: extractNumericPatientId(p),
          name: p.name || p.person_nm || 'Pasien',
        }))
        .filter((p): p is { id: number; name: string } => p.id !== null),
    [patientsQuery.data],
  );

  const handleSelectBill = (item: BillingListItem) => {
    const paymentType = resolveBillingPaymentType(item);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      router.push(`/tagihan/${encodeURIComponent(item.uuid)}?type=${paymentType}`);
      return;
    }
    setSelectedBill({ uuid: item.uuid, type: paymentType });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] leading-8 font-bold text-text-primary">
          Tagihan &amp; Pembayaran
        </h1>
        <p className="text-[14px] text-text-secondary">
          Pantau tagihan layanan rumah sakit, bayar melalui QRIS atau Virtual Account, dan lihat riwayat pembayaran Anda.
        </p>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-[13px] font-medium text-text-secondary">Total Belum Dibayar</p>
          <p className="mt-1 text-[28px] leading-9 font-bold text-warning-text tabular-nums">
            {formatRupiah(summary?.unpaid_amount ?? 0)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-text-secondary">Jumlah Tagihan Aktif</p>
          <p className="mt-1 text-[28px] leading-9 font-bold text-text-primary tabular-nums">
            {summary?.unpaid_count ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-text-secondary">Tagihan Lunas</p>
          <p className="mt-1 text-[28px] leading-9 font-bold text-success-text tabular-nums">
            {summary?.paid_count ?? 0}
          </p>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <SegmentedControl<'unpaid' | 'paid'>
            ariaLabel="Filter status tagihan"
            options={[
              { value: 'unpaid', label: 'Belum Dibayar' },
              { value: 'paid', label: 'Lunas' },
            ]}
            value={status}
            onChange={(next) => {
              setStatus(next);
              setPage(1);
              setSelectedBill(null);
            }}
          />
        </div>

        {verifiedPatients.length > 1 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter pasien">
            <button
              type="button"
              onClick={() => {
                setSelectedPatientId(null);
                setPage(1);
              }}
              aria-pressed={selectedPatientId === null}
              className={clsx(
                'min-h-[40px] rounded-full border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer',
                selectedPatientId === null
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border-strong bg-surface text-text-primary hover:bg-surface-muted',
              )}
            >
              Semua Pasien
            </button>
            {verifiedPatients.map((p) => {
              const active = selectedPatientId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPatientId(p.id);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={clsx(
                    'min-h-[40px] max-w-full truncate rounded-full border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-border-strong bg-surface text-text-primary hover:bg-surface-muted',
                  )}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Master-Detail Content */}
      {billingsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <Skeleton className="h-96 w-full lg:col-span-7" />
        </div>
      ) : billingsQuery.isError ? (
        <InlineError
          title="Daftar tagihan belum bisa dimuat"
          onRetry={() => billingsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-8 w-8" />}
          title={status === 'unpaid' ? 'Tidak ada tagihan aktif' : 'Belum ada riwayat pembayaran'}
          description={
            status === 'unpaid'
              ? 'Semua tagihan layanan Anda telah terselesaikan.'
              : 'Riwayat tagihan yang sudah lunas akan tampil di sini.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Bill List */}
          <div className="space-y-3 lg:col-span-5">
            <ul role="list" className="space-y-3">
              {items.map((item) => {
                const isSelected = activeBill?.uuid === item.uuid;
                const isPaidItem = item.status === 'paid';
                return (
                  <li key={item.uuid}>
                    <button
                      type="button"
                      onClick={() => handleSelectBill(item)}
                      aria-current={isSelected ? 'true' : undefined}
                      className="block w-full text-left cursor-pointer"
                    >
                      <Card
                        className={clsx(
                          'flex items-center justify-between gap-3 p-4 transition-colors',
                          isSelected
                            ? 'border-2 border-primary bg-primary-container/25'
                            : 'hover:border-primary/60 hover:bg-surface-muted/50',
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusChip tone={isPaidItem ? 'success' : 'warning'}>
                              {isPaidItem ? 'Lunas' : 'Belum dibayar'}
                            </StatusChip>
                            <StatusChip tone="info">
                              {resolveBillingPaymentType(item) === 'qris'
                                ? 'QRIS'
                                : item.bank_name || 'VA'}
                            </StatusChip>
                          </div>
                          <p className="line-clamp-2 text-[15px] leading-5 font-bold text-text-primary">
                            {item.billing_info || 'Tagihan Layanan'}
                          </p>
                          <p className="text-[12px] text-text-secondary">
                            {item.patient_name || '-'} · {formatCardDate(item.created_at)}
                          </p>
                          <p className="text-[17px] font-bold text-primary tabular-nums">
                            {formatRupiah(item.billing_amount)}
                          </p>
                        </div>
                        <ChevronRight
                          className="h-5 w-5 shrink-0 text-text-tertiary"
                          aria-hidden="true"
                        />
                      </Card>
                    </button>
                  </li>
                );
              })}
            </ul>

            {billingsQuery.data?.pagination?.total_pages &&
            billingsQuery.data.pagination.total_pages > 1 ? (
              <div className="flex items-center justify-between pt-2">
                <AppButton
                  variant="secondary"
                  size="md"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </AppButton>
                <span className="text-[13px] text-text-secondary tabular-nums">
                  Halaman {page} dari {billingsQuery.data.pagination.total_pages}
                </span>
                <AppButton
                  variant="secondary"
                  size="md"
                  disabled={!billingsQuery.data.pagination.has_more}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </AppButton>
              </div>
            ) : null}
          </div>

          {/* Right Sticky Payment Detail Panel (Desktop lg+ only) */}
          <div className="hidden lg:sticky lg:top-20 lg:col-span-7 lg:block">
            {activeBill ? (
              <BillingDetailPanel
                uuid={activeBill.uuid}
                type={activeBill.type}
                onSwitchUuid={(newUuid) =>
                  setSelectedBill({ uuid: newUuid, type: activeBill.type })
                }
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
