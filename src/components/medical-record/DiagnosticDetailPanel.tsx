'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical, Image as ImageIcon, Printer } from 'lucide-react';
import {
  AppButton,
  Card,
  InlineError,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { RadiologyLightboxDialog } from './RadiologyLightboxDialog';
import { bffFetch } from '@/lib/api/client';
import { formatFullDate } from '@/lib/utils/format';

export function DiagnosticDetailPanel({ orderId }: { orderId: string }) {
  const [galleryOpen, setGalleryOpen] = useState(false);

  const detailQuery = useQuery<any>({
    queryKey: ['diagnostic', 'detail', orderId],
    queryFn: () =>
      bffFetch<any>(`/medical-record/diagnostic-results/${encodeURIComponent(orderId)}`),
    enabled: Boolean(orderId),
  });

  const radImagesQuery = useQuery<string[]>({
    queryKey: ['medical-record', 'radiology-images', orderId],
    queryFn: () =>
      bffFetch<string[]>(`/medical-record/radiology/${encodeURIComponent(orderId)}/images`),
    enabled: galleryOpen && Boolean(orderId),
  });

  if (detailQuery.isLoading) {
    return (
      <Card className="space-y-4 p-6">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-52 w-full" />
      </Card>
    );
  }

  if (detailQuery.isError || !detailQuery.data?.order_info) {
    return (
      <InlineError
        title="Rincian hasil pemeriksaan belum bisa dimuat"
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  const orderInfo = detailQuery.data.order_info;
  const isLab = orderInfo.type === 'lab';
  const labRegistrations: any[] = detailQuery.data.lab_registrations || [];
  const radResult = detailQuery.data.radiology_result;

  return (
    <div className="space-y-4">
      <Card elevation="e1" className="print-ticket space-y-5 p-6">
        {/* Clean Diagnostic Header (medical-record-ehr SKILL.md §3: Patient Name + Gender • Age, no RM) */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <StatusChip
              tone={isLab ? 'info' : 'warning'}
              icon={<FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {orderInfo.type_label || (isLab ? 'Laboratorium' : 'Radiologi')}
            </StatusChip>
            <h2 className="text-[20px] leading-7 font-bold text-text-primary">
              {orderInfo.patient_name || 'Pasien'}
            </h2>
            {orderInfo.gender || orderInfo.age ? (
              <p className="text-[13px] text-text-secondary">
                {[orderInfo.gender, orderInfo.age].filter(Boolean).join(' • ')}
              </p>
            ) : null}
          </div>

          <AppButton
            variant="tonal"
            size="md"
            className="no-print"
            leftIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
            onClick={() => window.print()}
          >
            Cetak Hasil
          </AppButton>
        </div>

        {/* Lab Results Tables per Registration */}
        {isLab ? (
          labRegistrations.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-text-secondary">
              Hasil pemeriksaan laboratorium belum diterbitkan.
            </p>
          ) : (
            <div className="space-y-6">
              {labRegistrations.map((reg, rIdx) => (
                <div key={rIdx} className="space-y-3">
                  <p className="text-[13px] font-bold text-text-secondary">
                    Tanggal Pemeriksaan: {formatFullDate(reg.registered_dttm)}
                  </p>
                  {(reg.orders || []).map((ord: any, oIdx: number) => (
                    <div key={oIdx} className="space-y-2">
                      <p className="text-[14px] font-bold text-text-primary">
                        {ord.order_name || ord.title || 'Panel Pemeriksaan'}
                      </p>
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="w-full border-collapse text-left text-[13px]">
                          <caption className="visually-hidden">
                            Hasil {ord.order_name || 'Laboratorium'}
                          </caption>
                          <thead className="bg-surface-muted text-[12px] font-semibold text-text-secondary">
                            <tr>
                              <th scope="col" className="px-3.5 py-2.5">Parameter</th>
                              <th scope="col" className="px-3.5 py-2.5 text-right">Hasil</th>
                              <th scope="col" className="px-3.5 py-2.5">Nilai Rujukan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border bg-surface">
                            {(ord.results || ord.items || []).map((row: any, idx: number) => {
                              const flag = String(row.flag || row.abnormal_flag || '').toUpperCase();
                              const isHigh = flag === 'H' || flag === 'HIGH';
                              const isLow = flag === 'L' || flag === 'LOW';
                              return (
                                <tr key={idx}>
                                  <td className="px-3.5 py-2.5 font-medium text-text-primary">
                                    {row.test_name || row.parameter || row.name || '-'}
                                  </td>
                                  <td
                                    className={`px-3.5 py-2.5 text-right font-bold tabular-nums ${
                                      isHigh
                                        ? 'text-[#C62828] dark:text-[#F4877F]'
                                        : isLow
                                          ? 'text-[#1D4ED8] dark:text-[#8EC0FF]'
                                          : 'text-text-primary'
                                    }`}
                                  >
                                    {row.result || row.value || '-'} {row.unit || ''}
                                    {isHigh ? ' (Tinggi)' : isLow ? ' (Rendah)' : ''}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-text-secondary tabular-nums">
                                    {row.reference_range || row.normal_range || '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )
        ) : (
          /* Radiology Expertise + Lazy Image Gallery Button */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[16px] font-bold text-text-primary">
                  {radResult?.exam_name || orderInfo.exam_name || 'Pemeriksaan Radiologi'}
                </p>
                {orderInfo.registered_dttm ? (
                  <p className="text-[13px] text-text-secondary">
                    {formatFullDate(orderInfo.registered_dttm)}
                  </p>
                ) : null}
              </div>

              <AppButton
                size="md"
                className="no-print"
                leftIcon={<ImageIcon className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setGalleryOpen(true)}
              >
                Lihat Citra Radiologi
              </AppButton>
            </div>

            {radResult?.expertise || radResult?.result || radResult?.conclusion ? (
              <div className="rounded-2xl border border-border bg-surface-muted/50 p-4 text-[14px] leading-6 text-text-primary whitespace-pre-line">
                {radResult.expertise || radResult.result || radResult.conclusion}
              </div>
            ) : (
              <p className="py-4 text-[14px] text-text-secondary">
                Hasil bacaan radiologi sedang dalam proses verifikasi dokter spesialis radiologi.
              </p>
            )}
          </div>
        )}
      </Card>

      <RadiologyLightboxDialog
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        title={radResult?.exam_name || orderInfo.exam_name || 'Citra Radiologi'}
        images={radImagesQuery.data ?? []}
        loading={radImagesQuery.isFetching}
      />
    </div>
  );
}
