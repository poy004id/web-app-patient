'use client';

import React, { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ChevronRight, FileHeart, FlaskConical, Search } from 'lucide-react';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { VisitDetailPanel } from '@/components/medical-record/VisitDetailPanel';
import { DiagnosticDetailPanel } from '@/components/medical-record/DiagnosticDetailPanel';
import { bffFetch } from '@/lib/api/client';
import type {
  DiagnosticListItem,
  DiagnosticListResponse,
  LinkedPatient,
  MedicalRecordListItem,
  MedicalRecordListResponse,
} from '@/lib/api/types';
import { extractNumericPatientId } from '@/lib/utils/booking';
import { formatCardDate } from '@/lib/utils/format';

export default function RekamMedisPage() {
  const router = useRouter();
  const searchInputId = useId();

  const [section, setSection] = useState<'visits' | 'diagnostics'>('visits');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('ALL');
  const [visitType, setVisitType] = useState<string>('all');
  const [diagType, setDiagType] = useState<string>('all');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [page, setPage] = useState(1);

  const [selectedVisit, setSelectedVisit] = useState<{
    patientId: string;
    admissionId: string;
  } | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const patientsQuery = useQuery<LinkedPatient[]>({
    queryKey: ['patients', 'linked'],
    queryFn: () => bffFetch<LinkedPatient[]>('/patient/linked'),
  });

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

  const trimmedSearch = searchKeyword.trim();

  const visitsQuery = useQuery<MedicalRecordListResponse>({
    queryKey: ['medical-record', 'visits', selectedPatientId, visitType, trimmedSearch, page],
    queryFn: () =>
      bffFetch<MedicalRecordListResponse>('/medical-record', {
        params: {
          patient_id: selectedPatientId === 'ALL' ? undefined : selectedPatientId,
          type: visitType === 'all' ? undefined : visitType,
          search: trimmedSearch || undefined,
          page,
          limit: 15,
        },
      }),
    enabled: section === 'visits',
  });

  const diagnosticsQuery = useQuery<DiagnosticListResponse>({
    queryKey: ['medical-record', 'diagnostics', selectedPatientId, diagType, trimmedSearch, page],
    queryFn: () =>
      bffFetch<DiagnosticListResponse>('/medical-record/diagnostic-results', {
        params: {
          patient_id: selectedPatientId === 'ALL' ? undefined : selectedPatientId,
          type: diagType === 'all' ? undefined : diagType,
          search: trimmedSearch || undefined,
          page,
          limit: 15,
        },
      }),
    enabled: section === 'diagnostics',
  });

  const visits = useMemo(() => visitsQuery.data?.items ?? [], [visitsQuery.data]);
  const diagnostics = useMemo(() => diagnosticsQuery.data?.items ?? [], [diagnosticsQuery.data]);
  const visitPagination = visitsQuery.data?.pagination;
  const diagPagination = diagnosticsQuery.data?.pagination;

  const activeVisit = useMemo(() => {
    if (
      selectedVisit &&
      visits.some(
        (v) =>
          String(v.admission_id) === selectedVisit.admissionId &&
          String(v.patient_id) === selectedVisit.patientId,
      )
    ) {
      return selectedVisit;
    }
    if (visits[0]) {
      return {
        patientId: String(visits[0].patient_id),
        admissionId: String(visits[0].admission_id),
      };
    }
    return null;
  }, [selectedVisit, visits]);

  const activeOrderId = useMemo(() => {
    if (selectedOrderId && diagnostics.some((d) => String(d.order_id) === selectedOrderId)) {
      return selectedOrderId;
    }
    return diagnostics[0] ? String(diagnostics[0].order_id) : null;
  }, [diagnostics, selectedOrderId]);

  const handleOpenVisit = (v: MedicalRecordListItem) => {
    const pid = String(v.patient_id);
    const aid = String(v.admission_id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      router.push(`/rekam-medis/${encodeURIComponent(pid)}/${encodeURIComponent(aid)}`);
      return;
    }
    setSelectedVisit({ patientId: pid, admissionId: aid });
  };

  const handleOpenDiagnostic = (d: DiagnosticListItem) => {
    const oid = String(d.order_id); // preserve string leading zeros
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      router.push(`/rekam-medis/hasil/${encodeURIComponent(oid)}`);
      return;
    }
    setSelectedOrderId(oid);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] leading-8 font-bold text-text-primary">
          Rekam Medis &amp; Hasil Pemeriksaan
        </h1>
        <p className="text-[14px] text-text-secondary">
          Akses riwayat kunjungan rawat jalan, rawat inap, resep obat, serta hasil laboratorium dan radiologi Anda.
        </p>
      </div>

      {/* Section Switcher + Search + Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-md">
            <SegmentedControl<'visits' | 'diagnostics'>
              ariaLabel="Pilih jenis data rekam medis"
              options={[
                { value: 'visits', label: 'Riwayat Kunjungan' },
                { value: 'diagnostics', label: 'Hasil Lab & Radiologi' },
              ]}
              value={section}
              onChange={(next) => {
                setSection(next);
                setPage(1);
              }}
            />
          </div>

          <search className="w-full lg:max-w-sm">
            <label htmlFor={searchInputId} className="visually-hidden">
              Cari dokter, poliklinik, diagnosis, atau jenis pemeriksaan
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                aria-hidden="true"
              />
              <input
                id={searchInputId}
                type="search"
                value={searchKeyword}
                onChange={(e) => {
                  setSearchKeyword(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  section === 'visits'
                    ? 'Cari dokter, poliklinik, atau diagnosis...'
                    : 'Cari pemeriksaan lab atau radiologi...'
                }
                className="min-h-[48px] w-full rounded-xl border border-border-strong bg-surface pl-10 pr-4 text-[15px] text-text-primary placeholder:text-text-tertiary"
              />
            </div>
          </search>
        </div>

        {/* Category + Patient Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter kategori">
            {(section === 'visits'
              ? [
                  { value: 'all', label: 'Semua Kunjungan' },
                  { value: 'outpatient', label: 'Rawat Jalan' },
                  { value: 'inpatient', label: 'Rawat Inap' },
                ]
              : [
                  { value: 'all', label: 'Semua Hasil' },
                  { value: 'lab', label: 'Laboratorium' },
                  { value: 'radiology', label: 'Radiologi' },
                ]
            ).map((opt) => {
              const active = (section === 'visits' ? visitType : diagType) === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    if (section === 'visits') setVisitType(opt.value);
                    else setDiagType(opt.value);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={clsx(
                    'min-h-[38px] rounded-full border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-border-strong bg-surface text-text-secondary hover:bg-surface-muted',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {verifiedPatients.length > 1 ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter pasien">
              <button
                type="button"
                onClick={() => {
                  setSelectedPatientId('ALL');
                  setPage(1);
                }}
                aria-pressed={selectedPatientId === 'ALL'}
                className={clsx(
                  'min-h-[38px] rounded-full border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer',
                  selectedPatientId === 'ALL'
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border-strong bg-surface text-text-primary hover:bg-surface-muted',
                )}
              >
                Semua Pasien
              </button>
              {verifiedPatients.map((p) => {
                const idStr = String(p.id);
                const active = selectedPatientId === idStr;
                return (
                  <button
                    key={idStr}
                    type="button"
                    onClick={() => {
                      setSelectedPatientId(idStr);
                      setPage(1);
                    }}
                    aria-pressed={active}
                    className={clsx(
                      'min-h-[38px] max-w-full truncate rounded-full border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer',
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
      </div>

      {/* SECTION 1: RIWAYAT KUNJUNGAN */}
      {section === 'visits' ? (
        visitsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
            <Skeleton className="h-96 w-full lg:col-span-7" />
          </div>
        ) : visitsQuery.isError ? (
          <InlineError
            title="Riwayat kunjungan belum bisa dimuat"
            onRetry={() => visitsQuery.refetch()}
          />
        ) : visits.length === 0 ? (
          <EmptyState
            icon={<FileHeart className="h-8 w-8" />}
            title="Belum ada riwayat kunjungan"
            description="Riwayat kunjungan yang sesuai dengan filter Anda akan tampil di sini."
          />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <ul role="list" className="space-y-3">
                {visits.map((v) => {
                  const isSelected =
                    activeVisit?.admissionId === String(v.admission_id) &&
                    activeVisit?.patientId === String(v.patient_id);
                  const unitTitle = v.ward_name || v.org_nm || v.clinic_name || 'Poliklinik';
                  const diagCode = v.primary_diagnosis?.code || v.diagnosis_code;
                  const diagName = v.primary_diagnosis?.name || v.diagnosis_name;

                  return (
                    <li key={`${v.patient_id}-${v.admission_id}`}>
                      <button
                        type="button"
                        onClick={() => handleOpenVisit(v)}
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
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-[12px] font-medium text-text-secondary">
                              {v.visit_type_label || 'Kunjungan'}
                              {v.payplan_name ? ` · ${v.payplan_name}` : ''}
                            </p>
                            <h2 className="line-clamp-2 text-[15px] leading-5 font-bold text-text-primary">
                              {unitTitle}
                            </h2>
                            <p className="line-clamp-1 text-[13px] text-text-secondary">
                              {v.doctor_name || '-'}
                            </p>
                            {diagCode || diagName ? (
                              <p className="line-clamp-1 text-[13px] text-text-primary">
                                Diagnosis:{' '}
                                {diagCode ? (
                                  <span className="font-bold text-text-secondary">[{diagCode}] </span>
                                ) : null}
                                {diagName}
                              </p>
                            ) : null}
                            <p className="text-[12px] text-text-tertiary">
                              {v.patient_name ? `${v.patient_name} · ` : ''}
                              {formatCardDate(v.admission_date)}
                              {v.stay_days ? ` (${v.stay_days}\u00A0hari)` : ''}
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

              {visitPagination && visitPagination.total_pages > 1 ? (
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
                    Halaman {page} dari {visitPagination.total_pages}
                  </span>
                  <AppButton
                    variant="secondary"
                    size="md"
                    disabled={page >= visitPagination.total_pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Berikutnya
                  </AppButton>
                </div>
              ) : null}
            </div>

            <div className="hidden lg:sticky lg:top-20 lg:col-span-7 lg:block">
              {activeVisit ? (
                <VisitDetailPanel
                  patientId={activeVisit.patientId}
                  admissionId={activeVisit.admissionId}
                />
              ) : null}
            </div>
          </div>
        )
      ) : /* SECTION 2: HASIL LAB & RADIOLOGI */
      diagnosticsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-96 w-full lg:col-span-7" />
        </div>
      ) : diagnosticsQuery.isError ? (
        <InlineError
          title="Daftar hasil pemeriksaan belum bisa dimuat"
          onRetry={() => diagnosticsQuery.refetch()}
        />
      ) : diagnostics.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-8 w-8" />}
          title="Belum ada hasil pemeriksaan"
          description="Hasil pemeriksaan laboratorium dan radiologi yang sesuai filter akan tampil di sini."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <ul role="list" className="space-y-3">
              {diagnostics.map((d) => {
                const oid = String(d.order_id);
                const isSelected = activeOrderId === oid;
                const isLab = d.type === 'lab';
                const examDate = d.registered_dttm || d.exam_date || d.ordered_dttm;

                return (
                  <li key={oid}>
                    <button
                      type="button"
                      onClick={() => handleOpenDiagnostic(d)}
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
                          <StatusChip tone={isLab ? 'info' : 'warning'}>
                            {d.type_label || (isLab ? 'Laboratorium' : 'Radiologi')}
                          </StatusChip>
                          <h2 className="line-clamp-2 text-[15px] leading-5 font-bold text-text-primary">
                            {d.exam_name || d.title || 'Pemeriksaan Penunjang'}
                          </h2>
                          <p className="text-[12px] text-text-secondary">
                            {d.patient_name || 'Pasien'} · {formatCardDate(examDate)}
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

            {diagPagination && diagPagination.total_pages > 1 ? (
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
                  Halaman {page} dari {diagPagination.total_pages}
                </span>
                <AppButton
                  variant="secondary"
                  size="md"
                  disabled={page >= diagPagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </AppButton>
              </div>
            ) : null}
          </div>

          <div className="hidden lg:sticky lg:top-20 lg:col-span-7 lg:block">
            {activeOrderId ? <DiagnosticDetailPanel orderId={activeOrderId} /> : null}
          </div>
        </div>
      )}
    </div>
  );
}
