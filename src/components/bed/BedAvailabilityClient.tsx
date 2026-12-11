'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
  const [selectedClass, setSelectedClass] = useState<BedClassSummary | null>(null);

  const summaryQuery = useQuery<BedClassSummary[]>({
    queryKey: ['bed_availability', 'summary'],
    queryFn: () => bffFetch<BedClassSummary[]>('/bed_availability'),
    initialData: initialSummary.length > 0 ? initialSummary : undefined,
  });

  const wardsQuery = useQuery<BedWardItem[]>({
    queryKey: ['bed_availability', 'wards', selectedClass?.class_code],
    queryFn: () =>
      bffFetch<BedWardItem[]>(`/bed_availability/${encodeURIComponent(selectedClass!.class_code)}`),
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

  const summary = summaryQuery.data ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-text-secondary">
          Data kapasitas tempat tidur diperbarui langsung dari sistem rawat inap RSA UGM.
        </p>
        <AppButton
          variant="secondary"
          size="md"
          loading={summaryQuery.isFetching}
          leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          onClick={() => summaryQuery.refetch()}
        >
          Perbarui Data
        </AppButton>
      </div>

      {summaryQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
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
        <ul role="list" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {summary.map((item) => {
            const tone = mapBedStatusTone(item.availability_status);
            return (
              <li key={item.class_code}>
                <button
                  type="button"
                  onClick={() => setSelectedClass(item)}
                  className="block h-full w-full text-left cursor-pointer"
                >
                  <Card className="flex h-full flex-col justify-between gap-4 p-5 transition-colors hover:border-primary hover:bg-surface-muted/60">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-[17px] leading-6 font-bold text-text-primary">
                        {item.class_name}
                      </h2>
                      <StatusChip tone={tone}>{item.badge_text}</StatusChip>
                    </div>

                    <div className="flex items-baseline justify-between border-t border-border pt-3 tabular-nums">
                      <div>
                        <span className="text-[32px] leading-9 font-bold text-text-primary">
                          {item.available_beds}
                        </span>
                        <span className="ml-1.5 text-[13px] text-text-secondary">
                          bed tersedia
                        </span>
                      </div>
                      <span className="text-[13px] text-text-tertiary">
                        dari {item.total_beds}&nbsp;bed
                      </span>
                    </div>
                  </Card>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Ward & Facilities Detail Modal */}
      <ModalDialog
        open={Boolean(selectedClass)}
        onClose={() => setSelectedClass(null)}
        title={selectedClass?.class_name || 'Rincian Ruang Rawat Inap'}
        description={
          selectedClass
            ? `${selectedClass.available_beds} tersedia dari total ${selectedClass.total_beds} tempat tidur`
            : undefined
        }
        maxWidthClass="md:max-w-xl"
      >
        <div className="space-y-5">
          {facilitiesQuery.data?.facilities?.length ? (
            <div className="space-y-2">
              <h2 className="text-[14px] font-semibold text-text-primary">Fasilitas kelas</h2>
              <div className="flex flex-wrap gap-2">
                {facilitiesQuery.data.facilities.map((f) => (
                  <span
                    key={f.name}
                    className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-[12px] font-medium text-text-primary"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{f.name}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-2.5">
            <h2 className="text-[14px] font-semibold text-text-primary">Rincian per bangsal</h2>
            {wardsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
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
                    <Card className="flex items-center justify-between gap-3 bg-surface-muted p-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-text-primary">{w.org_nm}</p>
                        {w.description ? (
                          <p className="text-[12px] text-text-secondary">{w.description}</p>
                        ) : null}
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="text-[16px] font-bold text-text-primary">
                          {w.available_beds}{' '}
                          <span className="text-[12px] font-normal text-text-secondary">
                            / {w.total_beds}
                          </span>
                        </p>
                        <StatusChip tone={mapBedStatusTone(w.availability_status)}>
                          {w.available_beds > 0 ? 'Tersedia' : 'Penuh'}
                        </StatusChip>
                      </div>
                    </Card>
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
