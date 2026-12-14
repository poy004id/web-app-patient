'use client';

import React, { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Info, Stethoscope, UserRound } from 'lucide-react';
import clsx from 'clsx';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { AlertBanner, AppButton, StatusChip } from '@/components/ui/Primitives';
import { useToast } from '@/components/providers/Providers';
import { bffFetch } from '@/lib/api/client';
import type { LinkedPatient } from '@/lib/api/types';
import type { TelemedicineOnlineDoctor } from '@/lib/types/telemedicine';
import { useCreateConsultationRequest } from '@/lib/hooks/useTelemedicine';
import { extractNumericPatientId } from '@/lib/utils/booking';
import { formatRupiah } from '@/lib/utils/format';

interface RequestConsultationDialogProps {
  open: boolean;
  doctor: TelemedicineOnlineDoctor | null;
  onClose: () => void;
}

export function RequestConsultationDialog({
  open,
  doctor,
  onClose,
}: RequestConsultationDialogProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const complaintId = useId();
  const createMutation = useCreateConsultationRequest();

  const patientsQuery = useQuery<LinkedPatient[]>({
    queryKey: ['patients', 'linked'],
    queryFn: () => bffFetch<LinkedPatient[]>('/patient/linked'),
    enabled: open,
  });

  const patientOptions = useMemo(() => {
    return (patientsQuery.data ?? []).map((p, idx) => {
      const numericId = extractNumericPatientId(p);
      return {
        key: String(p.id ?? p.patient_id ?? `patient-${idx}`),
        numericId,
        name: p.name || p.person_nm || 'Pasien',
        mrn: p.mrn || null,
        verified: numericId !== null,
      };
    });
  }, [patientsQuery.data]);

  const firstVerifiedId = useMemo(
    () => patientOptions.find((p) => p.verified)?.numericId ?? null,
    [patientOptions],
  );

  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [complaint, setComplaint] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectivePatientId = selectedPatientId ?? firstVerifiedId;
  const selectedPatientName = useMemo(
    () => patientOptions.find((p) => p.numericId === effectivePatientId)?.name ?? null,
    [patientOptions, effectivePatientId],
  );
  const trimmedComplaint = complaint.trim();
  const canSubmit =
    Boolean(doctor) &&
    effectivePatientId !== null &&
    trimmedComplaint.length >= 10 &&
    !createMutation.isPending;

  const handleClose = () => {
    if (createMutation.isPending) return;
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctor || !effectivePatientId) return;
    if (trimmedComplaint.length < 10) {
      setErrorMsg('Tuliskan keluhan singkat minimal 10 karakter agar dokter dapat meninjau.');
      return;
    }

    setErrorMsg(null);
    try {
      const res = await createMutation.mutateAsync({
        patient_id: effectivePatientId,
        doctor_emp_id: doctor.doctor_id,
        initial_complaint: trimmedComplaint,
      });
      showToast('Permintaan konsultasi terkirim ke dokter.', 'success');
      setComplaint('');
      onClose();
      router.push(`/telemedicine/menunggu/${res.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim permintaan konsultasi.',
      );
    }
  };

  const fee = doctor ? Number(doctor.total_price || doctor.price || 0) : 0;

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      title="Ajukan Konsultasi Telemedicine"
      description="Dokter akan meninjau keluhan Anda terlebih dahulu sebelum tahap pembayaran."
      maxWidthClass="md:max-w-xl"
      footer={
        <>
          <AppButton variant="secondary" onClick={handleClose} disabled={createMutation.isPending}>
            Batal
          </AppButton>
          <AppButton
            type="submit"
            form="telemedicine-request-form"
            loading={createMutation.isPending}
            disabled={!canSubmit}
          >
            Kirim Permintaan
          </AppButton>
        </>
      }
    >
      {doctor ? (
        <form id="telemedicine-request-form" onSubmit={handleSubmit} className="space-y-5">
          {/* Doctor summary */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-muted/60 p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                <Stethoscope className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-text-primary">
                  {doctor.doctor_name}
                </p>
                <p className="truncate text-[12px] text-text-secondary">
                  {doctor.profession_name}
                </p>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[11px] font-medium text-text-secondary">Tarif konsultasi</p>
              <p className="text-[15px] font-bold text-primary tabular-nums">
                {fee > 0 ? formatRupiah(fee) : 'Gratis'}
              </p>
            </div>
          </div>

          {/* Patient selector */}
          <div className="space-y-2">
            <p className="text-[13px] font-semibold text-text-primary">
              Siapa yang akan berkonsultasi?
            </p>
            {patientsQuery.isLoading ? (
              <p className="text-[13px] text-text-secondary">Memuat daftar pasien tertaut...</p>
            ) : patientOptions.length === 0 ? (
              <AlertBanner tone="warning" title="Belum ada pasien tertaut">
                Hubungkan data pasien (No. RM / NIK) di halaman Akun &amp; Keluarga terlebih dahulu
                untuk memulai konsultasi.
              </AlertBanner>
            ) : (
              <div className="space-y-2">
                {patientOptions.map((p) => {
                  const selected = p.verified && effectivePatientId === p.numericId;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      disabled={!p.verified}
                      onClick={() => p.numericId && setSelectedPatientId(p.numericId)}
                      className={clsx(
                        'flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors',
                        !p.verified
                          ? 'cursor-not-allowed border-border bg-surface-muted/40 opacity-60'
                          : selected
                            ? 'cursor-pointer border-primary bg-primary-container/50'
                            : 'cursor-pointer border-border bg-surface hover:bg-surface-muted',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <UserRound
                          className={clsx(
                            'h-4 w-4 shrink-0',
                            selected ? 'text-primary' : 'text-text-secondary',
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-text-primary">
                            {p.name}
                          </p>
                          <p className="text-[12px] text-text-secondary">
                            {p.verified
                              ? p.mrn
                                ? `No. RM ${p.mrn}`
                                : 'Pasien terverifikasi'
                              : 'Menunggu nomor RM'}
                          </p>
                        </div>
                      </div>
                      {selected ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                      ) : !p.verified ? (
                        <StatusChip tone="warning">Belum aktif</StatusChip>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Complaint textarea */}
          <div className="space-y-1.5">
            <label htmlFor={complaintId} className="block text-[13px] font-semibold text-text-primary">
              Keluhan utama
            </label>
            <textarea
              id={complaintId}
              rows={4}
              maxLength={500}
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
              placeholder="Ceritakan keluhan yang dirasakan, sejak kapan muncul, dan gejala penyerta..."
              className="w-full rounded-2xl border border-border-strong bg-surface px-3.5 py-2.5 text-[14px] leading-6 text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <div className="flex items-center justify-between text-[12px] text-text-secondary">
              <span>Minimal 10 karakter</span>
              <span className="tabular-nums">{complaint.length}/500</span>
            </div>
          </div>

          {errorMsg ? (
            <div className="flex items-start gap-2 rounded-xl border border-danger-outline bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger-text">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {selectedPatientName ? (
            <div className="rounded-xl border border-border bg-surface-muted/50 px-3.5 py-2.5 text-[12px] text-text-secondary">
              Pengajuan atas nama{' '}
              <strong className="font-semibold text-text-primary">{selectedPatientName}</strong>{' '}
              kepada <strong className="font-semibold text-text-primary">{doctor.doctor_name}</strong>.
            </div>
          ) : null}

          <div className="flex items-start gap-2.5 rounded-2xl border border-info-outline bg-info-bg px-3.5 py-3 text-[12px] leading-5 text-info-text">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Informasi Layanan Telemedicine</p>
              <p>
                Sesi konsultasi berupa chat selama 30 menit sejak balasan pertama dokter dan tidak
                mencakup peresepan obat. Untuk kondisi gawat darurat, segera hubungi IGD 24 Jam
                (0274)&nbsp;4530303.
              </p>
            </div>
          </div>
        </form>
      ) : null}
    </ModalDialog>
  );
}
