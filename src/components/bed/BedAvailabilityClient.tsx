'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { BedDouble, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  Skeleton,
  StatusChip,
  type SemanticTone,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { bffFetch } from '@/lib/api/client';
import type { BedClassSummary, BedFacilitiesInfo, BedWardItem } from '@/lib/api/types';

function mapBedStatusTone(status: BedClassSummary['availability_status']): SemanticTone {
  if (status === 'success') return 'success';
  if (status === 'warning') return 'warning';
  return 'danger';
}

export function BedAvailabilityClient({
  initialSummary,
}: {
  initialSummary: BedClassSummary[];
}) {
  const [selectedCode, setSelectedCode] = useState<string | null>(
    initialSummary[0]?.class_code ?? null,
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const handleSelectClass = (classCode: string) => {
    setSelectedCode(classCode);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDetailOpen(true);
    }
  };

  const summaryQuery = useQuery<BedClassSummary[]>({
    queryKey: ['bed_availability', 'summary'],
    queryFn: () => bffFetch<BedClassSummary[]>('/bed_availability'),
    initialData: initialSummary.length > 0 ? initialSummary : undefined,
  });

  const summary = useMemo(() => summaryQuery.data ?? [], [summaryQuery.data]);
  const selectedClass =
    summary.find((s) => s.class_code === selectedCode) ?? summary[0] ?? null;

  const totals = useMemo(() => {
    return summary.reduce(
      (acc, cur) => ({
        available: acc.available + Number(cur.available_beds || 0),
        occupied: acc.occupied + Number(cur.occupied_beds || 0),
        total: acc.total + Number(cur.total_beds || 0),
      }),
      { available: 0, occupied: 0, total: 0 },
    );
  }, [summary]);

  const wardsQuery = useQuery<BedWardItem[]>({
    queryKey: ['bed_availability', 'wards', selectedClass?.class_code],
    queryFn: () =>
      bffFetch<BedWardItem[]>(
        `/bed_availability/${encodeURIComponent(selectedClass!.class_code)}`,
      ),
    enabled: Boolean(selectedClass?.class_code),
  });

  const facilitiesQuery = useQuery<BedFacilitiesInfo>({
    queryKey: ['bed_availability', 'facilities', selectedClass?.class_code],
    queryFn: () =>
      bffFetch<BedFacilitiesInfo>(
        `/bed_availability/${encodeURIComponent(selectedClass!.class_code)}/facilities`,
      ),
    enabled: Boolean(selectedClass?.class_code && selectedClass?.has_facilities),
    staleTime: 86_400_000,
  });

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Cards + Refresh */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-[13px] font-medium text-text-secondary">Total Bed Tersedia</p>
          <p className="mt-1 text-[32px] leading-9 font-bold text-success-text tabular-nums">
            {totals.available}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-text-secondary">Total Sedang Terisi</p>
          <p className="mt-1 text-[32px] leading-9 font-bold text-text-primary tabular-nums">
            {totals.occupied}
          </p>
        </Card>
        <Card className="flex items-center justify-between gap-3 p-5">
          <div>
            <p className="text-[13px] font-medium text-text-secondary">Total Kapasitas RS</p>
            <p className="mt-1 text-[32px] leading-9 font-bold text-primary tabular-nums">
              {totals.total}
            </p>
          </div>
          <AppButton
            variant="secondary"
            size="md"
            loading={summaryQuery.isFetching}
            leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            onClick={() => summaryQuery.refetch()}
          >
            Perbarui
          </AppButton>
        </Card>
      </div>

      {summaryQuery.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : summaryQuery.isError ? (
        <InlineError
          title="Ketersediaan tempat tidur belum bisa dimuat"
          onRetry={() => summaryQuery.refetch()}
        />
      ) : summary.length === 0 ? (
        <EmptyState
          icon={<BedDouble className="h-8 w-8" />}
          title="Data belum tersedia"
          description="Informasi kapasitas tempat tidur sedang diperbarui."
        />
      ) : (
        /* 2-Column Web Master-Detail: Data Table Left + Ward & Facilities Panel Right */
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <Card noPadding className="overflow-hidden lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[14px]">
                <caption className="visually-hidden">
                  Ringkasan ketersediaan tempat tidur per kelas perawatan RSA UGM
                </caption>
                <thead className="border-b border-border bg-surface-muted text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">Kelas Perawatan</th>
                    <th scope="col" className="px-4 py-3.5 text-right">Tersedia</th>
                    <th scope="col" className="px-4 py-3.5 text-right">Total</th>
                    <th scope="col" className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {summary.map((item) => {
                    const active = selectedClass?.class_code === item.class_code;
                    const tone = mapBedStatusTone(item.availability_status);
                    return (
                      <tr
                        key={item.class_code}
                        onClick={() => handleSelectClass(item.class_code)}
                        className={clsx(
                          'cursor-pointer transition-colors',
                          active ? 'bg-primary-container/45' : 'hover:bg-surface-muted/70',
                        )}
                      >
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectClass(item.class_code);
                            }}
                            className="text-left font-bold text-text-primary cursor-pointer"
                          >
                            {item.class_name}
                          </button>
                        </td>
                        <td className="px-4 py-4 text-right text-[18px] font-bold text-text-primary tabular-nums">
                          {item.available_beds}
                        </td>
                        <td className="px-4 py-4 text-right text-text-secondary tabular-nums">
                          {item.total_beds}
                        </td>
                        <td className="px-5 py-4">
                          <StatusChip tone={tone}>{item.badge_text}</StatusChip>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Right Sticky Inline Ward & Facilities Panel (Desktop lg+ only; mobile uses bottom sheet) */}
          <aside className="hidden lg:sticky lg:top-20 lg:col-span-5 lg:block">
            {selectedClass ? (
              <Card className="space-y-5 p-5">
                <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-text-tertiary">
                      Rincian Kelas Terpilih
                    </p>
                    <h2 className="mt-0.5 text-[20px] leading-7 font-bold text-text-primary">
                      {selectedClass.class_name}
                    </h2>
                    <p className="text-[13px] text-text-secondary tabular-nums">
                      {selectedClass.available_beds} tersedia dari {selectedClass.total_beds}&nbsp;tempat tidur
                    </p>
                  </div>
                  <StatusChip tone={mapBedStatusTone(selectedClass.availability_status)}>
                    {selectedClass.badge_text}
                  </StatusChip>
                </div>

                {facilitiesQuery.data?.facilities?.length ? (
                  <div className="space-y-2">
                    <h3 className="text-[13px] font-bold text-text-primary">Fasilitas Kamar</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {facilitiesQuery.data.facilities.map((f) => (
                        <span
                          key={f.name}
                          className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-[12px] font-medium text-text-primary"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>{f.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-2.5">
                  <h3 className="text-[13px] font-bold text-text-primary">Rincian per Bangsal</h3>
                  {wardsQuery.isLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                    </div>
                  ) : wardsQuery.isError ? (
                    <InlineError
                      title="Rincian bangsal belum bisa dimuat"
                      onRetry={() => wardsQuery.refetch()}
                    />
                  ) : (wardsQuery.data ?? []).length === 0 ? (
                    <p className="py-4 text-center text-[13px] text-text-secondary">
                      Tidak ada rincian bangsal untuk kelas ini.
                    </p>
                  ) : (
                    <ul role="list" className="space-y-2">
                      {(wardsQuery.data ?? []).map((w) => (
                        <li key={`${w.org_nm}-${w.description}`}>
                          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/70 px-3.5 py-2.5">
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-semibold text-text-primary">
                                {w.org_nm}
                              </p>
                              {w.description ? (
                                <p className="text-[12px] text-text-secondary">{w.description}</p>
                              ) : null}
                            </div>
                            <div className="text-right tabular-nums">
                              <p className="text-[15px] font-bold text-text-primary">
                                {w.available_beds}{' '}
                                <span className="text-[12px] font-normal text-text-secondary">
                                  / {w.total_beds}
                                </span>
                              </p>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>
            ) : null}
          </aside>
        </div>
      )}

      {/* Mobile Bottom Sheet for Ward & Facilities Detail */}
      <ModalDialog
        open={mobileDetailOpen && Boolean(selectedClass)}
        onClose={() => setMobileDetailOpen(false)}
        title={selectedClass?.class_name || 'Rincian Kelas Perawatan'}
        description={
          selectedClass
            ? `${selectedClass.available_beds} tersedia dari ${selectedClass.total_beds} tempat tidur`
            : undefined
        }
      >
        <div className="space-y-4">
          {facilitiesQuery.data?.facilities?.length ? (
            <div className="space-y-2">
              <h2 className="text-[13px] font-bold text-text-primary">Fasilitas Kamar</h2>
              <div className="flex flex-wrap gap-1.5">
                {facilitiesQuery.data.facilities.map((f) => (
                  <span
                    key={f.name}
                    className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-[12px] font-medium text-text-primary"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{f.name}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <h2 className="text-[13px] font-bold text-text-primary">Rincian per Bangsal</h2>
            {wardsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : wardsQuery.isError ? (
              <InlineError
                title="Rincian bangsal belum bisa dimuat"
                onRetry={() => wardsQuery.refetch()}
              />
            ) : (wardsQuery.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-[13px] text-text-secondary">
                Tidak ada rincian bangsal untuk kelas ini.
              </p>
            ) : (
              <ul role="list" className="space-y-2">
                {(wardsQuery.data ?? []).map((w) => (
                  <li key={`${w.org_nm}-${w.description}`}>
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/70 px-3.5 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-text-primary">{w.org_nm}</p>
                        {w.description ? (
                          <p className="text-[12px] text-text-secondary">{w.description}</p>
                        ) : null}
                      </div>
                      <p className="text-[15px] font-bold text-text-primary tabular-nums">
                        {w.available_beds}{' '}
                        <span className="text-[12px] font-normal text-text-secondary">
                          / {w.total_beds}
                        </span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
