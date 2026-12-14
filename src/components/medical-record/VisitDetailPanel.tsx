'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, FileText, Image as ImageIcon, Pill, Printer, Stethoscope } from 'lucide-react';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
} from '@/components/ui/Primitives';
import { RadiologyLightboxDialog } from './RadiologyLightboxDialog';
import { bffFetch } from '@/lib/api/client';
import { formatFullDate } from '@/lib/utils/format';

type DetailTab = 'summary' | 'results' | 'prescription' | 'physical';

/**
 * Formats ICD diagnosis & procedure strictly per medical-record-ehr SKILL.md §1:
 * `[Code] Disease Name` with bold muted code and NO flashy pill/chip background.
 */
function IcdLine({ code, name }: { code?: string | null; name?: string | null }) {
  if (!code && !name) return null;
  return (
    <p className="text-[15px] leading-[22px] text-text-primary break-words">
      {code ? <span className="font-bold text-text-secondary">[{code}] </span> : null}
      <span className="font-semibold">{name || '-'}</span>
    </p>
  );
}

export function VisitDetailPanel({
  patientId,
  admissionId,
}: {
  patientId: string;
  admissionId: string;
}) {
  const [tab, setTab] = useState<DetailTab>('summary');
  const [lightboxOrderId, setLightboxOrderId] = useState<string | null>(null);
  const [lightboxTitle, setLightboxTitle] = useState('Citra Radiologi');

  const detailQuery = useQuery<any>({
    queryKey: ['medical-record', 'detail', patientId, admissionId],
    queryFn: () =>
      bffFetch<any>(
        `/medical-record/${encodeURIComponent(patientId)}/${encodeURIComponent(admissionId)}`,
      ),
    enabled: Boolean(patientId && admissionId),
  });

  // Lazy load radiology images ONLY when user explicitly opens gallery (medical-record-ehr SKILL.md §2)
  const radImagesQuery = useQuery<string[]>({
    queryKey: ['medical-record', 'radiology-images', lightboxOrderId],
    queryFn: () =>
      bffFetch<string[]>(
        `/medical-record/radiology/${encodeURIComponent(String(lightboxOrderId))}/images`,
      ),
    enabled: Boolean(lightboxOrderId),
  });

  if (detailQuery.isLoading) {
    return (
      <Card className="space-y-4 p-6">
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="h-48 w-full" />
      </Card>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <InlineError
        title="Rincian kunjungan belum bisa dimuat"
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  const d = detailQuery.data;
  const admInfo = d.admission_info || {};
  const diagnosis = d.diagnosis || {};
  const primaryDiag = diagnosis.primary || diagnosis.utama || null;
  const secondaryDiags: any[] = diagnosis.secondary || diagnosis.penyerta || [];
  const procedures: any[] = d.procedures_icd9 || [];
  const vitalSigns: any[] = d.vital_signs || [];
  const physicalExams: any[] = d.physical_examinations || [];
  const prescriptions: any[] = d.prescriptions || [];
  const labResults: any[] = d.lab_results || [];
  const radResults: any[] = d.radiology_results || [];
  const planNotes: any[] = d.soap?.plan_notes || [];

  const clinicOrWard = admInfo.ward_name || admInfo.org_nm || admInfo.clinic_name || 'Kunjungan';

  return (
    <div className="space-y-4">
      <Card elevation="e1" className="print-ticket space-y-5 p-6">
        {/* Clean Header (plain-text payplan, NO red allergy banner per medical-record-ehr SKILL.md §1) */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <p className="text-[12px] font-semibold text-text-secondary">
              {admInfo.visit_type_label || 'Kunjungan Medis'}
              {admInfo.payplan_name ? ` · ${admInfo.payplan_name}` : ''}
            </p>
            <h2 className="text-[20px] leading-7 font-bold text-text-primary">{clinicOrWard}</h2>
            <p className="text-[14px] font-medium text-text-secondary">
              {admInfo.doctor_name || '-'}
            </p>
            <p className="text-[13px] text-text-tertiary">
              {formatFullDate(admInfo.admission_date)}
              {admInfo.discharge_date
                ? ` – ${formatFullDate(admInfo.discharge_date)}`
                : ''}
            </p>
          </div>

          <AppButton
            variant="tonal"
            size="md"
            className="no-print"
            leftIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
            onClick={() => window.print()}
          >
            Cetak Resume
          </AppButton>
        </div>

        {/* Diagnosis Block (ICD format [Code] Name) */}
        {primaryDiag || secondaryDiags.length > 0 ? (
          <div className="space-y-2 rounded-2xl bg-surface-muted/70 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
              Diagnosis
            </p>
            {primaryDiag ? (
              <IcdLine
                code={primaryDiag.code || primaryDiag.icd_code}
                name={primaryDiag.name || primaryDiag.diagnosis_name || primaryDiag.description}
              />
            ) : null}
            {secondaryDiags.map((sd, i) => (
              <IcdLine
                key={i}
                code={sd.code || sd.icd_code}
                name={sd.name || sd.diagnosis_name || sd.description}
              />
            ))}
          </div>
        ) : null}

        {/* Detail Tabs */}
        <div className="no-print">
          <SegmentedControl<DetailTab>
            ariaLabel="Bagian rekam medis kunjungan"
            options={[
              { value: 'summary', label: 'Ringkasan' },
              { value: 'results', label: 'Hasil' },
              { value: 'prescription', label: 'Resep' },
              { value: 'physical', label: 'Fisik' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {/* Tab 1: Ringkasan (Tanda Vital, Prosedur, Rencana/Edukasi) */}
        {tab === 'summary' ? (
          <div className="space-y-5">
            {vitalSigns.length > 0 ? (
              <div className="space-y-2.5">
                <h3 className="flex items-center gap-2 text-[14px] font-bold text-text-primary">
                  <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Tanda-Tanda Vital</span>
                </h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {vitalSigns.map((v, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-border bg-surface-muted/50 p-3"
                    >
                      <p className="text-[12px] text-text-secondary">
                        {v.label || v.name || v.parameter}
                      </p>
                      <p className="mt-0.5 text-[16px] font-bold text-text-primary tabular-nums">
                        {v.value} {v.unit || ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {procedures.length > 0 ? (
              <div className="space-y-2">
                <h3 className="flex items-center gap-2 text-[14px] font-bold text-text-primary">
                  <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Tindakan / Prosedur Medis</span>
                </h3>
                <ul role="list" className="space-y-2">
                  {procedures.map((proc, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl border border-border bg-surface p-3"
                    >
                      <IcdLine
                        code={proc.code || proc.icd_code}
                        name={proc.name || proc.procedure_name || proc.description}
                      />
                      {proc.performer || proc.doctor_name ? (
                        <p className="mt-1 text-[12px] text-text-secondary">
                          Oleh: {proc.performer || proc.doctor_name}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {planNotes.length > 0 ? (
              <div className="space-y-2">
                <h3 className="flex items-center gap-2 text-[14px] font-bold text-text-primary">
                  <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Catatan &amp; Rencana Perawatan</span>
                </h3>
                <ul role="list" className="space-y-2">
                  {planNotes.map((note, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl border border-border bg-surface-muted/40 p-3.5 text-[14px] leading-5 text-text-primary whitespace-pre-line"
                    >
                      {typeof note === 'string' ? note : note.content || note.text || '-'}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {vitalSigns.length === 0 && procedures.length === 0 && planNotes.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-7 w-7" />}
                title="Ringkasan klinis belum tersedia"
                description="Catatan medis dari kunjungan ini belum diterbitkan."
              />
            ) : null}
          </div>
        ) : null}

        {/* Tab 2: Hasil Lab & Radiologi */}
        {tab === 'results' ? (
          <div className="space-y-5">
            {labResults.length > 0 ? (
              <div className="space-y-2.5">
                <h3 className="text-[14px] font-bold text-text-primary">Hasil Laboratorium</h3>
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <caption className="visually-hidden">Hasil pemeriksaan laboratorium</caption>
                    <thead className="bg-surface-muted text-[12px] font-semibold text-text-secondary">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5">Pemeriksaan</th>
                        <th scope="col" className="px-3.5 py-2.5 text-right">Hasil</th>
                        <th scope="col" className="px-3.5 py-2.5">Nilai Rujukan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border bg-surface">
                      {labResults.map((row, idx) => {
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
            ) : null}

            {radResults.length > 0 ? (
              <div className="space-y-2.5">
                <h3 className="text-[14px] font-bold text-text-primary">Hasil Radiologi</h3>
                <ul role="list" className="space-y-3">
                  {radResults.map((rad, idx) => {
                    const orderIdStr = rad.order_id ? String(rad.order_id) : null;
                    return (
                      <li key={idx} className="space-y-2 rounded-xl border border-border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[15px] font-bold text-text-primary">
                            {rad.exam_name || rad.title || 'Pemeriksaan Radiologi'}
                          </p>
                          {orderIdStr ? (
                            <AppButton
                              variant="tonal"
                              size="md"
                              className="no-print"
                              leftIcon={<ImageIcon className="h-4 w-4" aria-hidden="true" />}
                              onClick={() => {
                                setLightboxTitle(rad.exam_name || 'Citra Radiologi');
                                setLightboxOrderId(orderIdStr);
                              }}
                            >
                              Lihat Citra
                            </AppButton>
                          ) : null}
                        </div>
                        {rad.expertise || rad.conclusion || rad.result ? (
                          <p className="text-[13px] leading-5 text-text-secondary whitespace-pre-line">
                            {rad.expertise || rad.conclusion || rad.result}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {labResults.length === 0 && radResults.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-7 w-7" />}
                title="Tidak ada hasil penunjang pada kunjungan ini"
              />
            ) : null}
          </div>
        ) : null}

        {/* Tab 3: Resep Obat */}
        {tab === 'prescription' ? (
          prescriptions.length === 0 ? (
            <EmptyState
              icon={<Pill className="h-7 w-7" />}
              title="Tidak ada resep obat pada kunjungan ini"
            />
          ) : (
            <ul role="list" className="space-y-2.5">
              {prescriptions.map((med, idx) => (
                <li
                  key={idx}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-surface p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-text-primary">
                      {med.medicine_name || med.drug_name || med.name || 'Obat'}
                    </p>
                    {med.signa || med.dosage || med.instruction ? (
                      <p className="mt-0.5 text-[13px] text-text-secondary">
                        {med.signa || med.dosage || med.instruction}
                      </p>
                    ) : null}
                  </div>
                  {med.qty || med.quantity ? (
                    <span className="text-[13px] font-semibold text-primary tabular-nums">
                      {med.qty || med.quantity} {med.unit || ''}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )
        ) : null}

        {/* Tab 4: Pemeriksaan Fisik */}
        {tab === 'physical' ? (
          physicalExams.length === 0 ? (
            <EmptyState
              icon={<Stethoscope className="h-7 w-7" />}
              title="Belum ada catatan pemeriksaan fisik"
            />
          ) : (
            <ul role="list" className="space-y-2.5">
              {physicalExams.map((ex, idx) => (
                <li
                  key={idx}
                  className="rounded-xl border border-border bg-surface-muted/40 p-3.5"
                >
                  <p className="text-[13px] font-bold text-text-primary">
                    {ex.organ || ex.title || ex.label || 'Pemeriksaan Fisik'}
                  </p>
                  <p className="mt-1 text-[14px] leading-5 text-text-secondary whitespace-pre-line">
                    {ex.result || ex.finding || ex.content || '-'}
                  </p>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </Card>

      <RadiologyLightboxDialog
        open={Boolean(lightboxOrderId)}
        onClose={() => setLightboxOrderId(null)}
        title={lightboxTitle}
        images={radImagesQuery.data ?? []}
        loading={radImagesQuery.isFetching}
      />
    </div>
  );
}
