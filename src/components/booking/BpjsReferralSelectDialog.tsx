'use client';

import React, { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Search, ShieldCheck, Upload } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import {
  AlertBanner,
  AppButton,
  Card,
  InlineError,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { SelectSheet } from '@/components/ui/SelectSheet';
import { bffFetch } from '@/lib/api/client';
import type {
  BpjsClinicItem,
  BpjsRujukanItem,
  LinkedPatient,
  PatientBpjsProfile,
} from '@/lib/api/types';
import {
  type BpjsReferralSelection,
  compressImageToDataUri,
  extractNumericPatientId,
  extractRegistrationId,
} from '@/lib/utils/booking';
import { formatCardDate } from '@/lib/utils/format';

export function BpjsReferralSelectDialog({
  open,
  onClose,
  patient,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  patient: LinkedPatient | null;
  onSelect: (ref: BpjsReferralSelection) => void;
}) {
  const manualRefId = useId();
  const offlineCardId = useId();
  const offlineRefId = useId();

  const numericPatientId = extractNumericPatientId(patient);
  const registrationId = extractRegistrationId(patient);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualRefInput, setManualRefInput] = useState('');
  const [manualLoading, setManualLoading] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineCardNo, setOfflineCardNo] = useState('');
  const [offlineRefNo, setOfflineRefNo] = useState('');
  const [offlinePoliKode, setOfflinePoliKode] = useState<string | null>(null);
  const [offlinePoliNama, setOfflinePoliNama] = useState('');
  const [cardFileUri, setCardFileUri] = useState<string>('');
  const [refFileUri, setRefFileUri] = useState<string>('');

  const bpjsQuery = useQuery<PatientBpjsProfile>({
    queryKey: ['patient', numericPatientId, 'bpjs'],
    queryFn: () => bffFetch<PatientBpjsProfile>(`/patient/${numericPatientId}/bpjs`),
    enabled: open && Boolean(numericPatientId),
  });

  const bpjsClinicsQuery = useQuery<BpjsClinicItem[]>({
    queryKey: ['bpjs-clinics'],
    queryFn: () => bffFetch<BpjsClinicItem[]>('/bpjs-clinics'),
    enabled: open && offlineMode,
  });

  const activeReferrals = useMemo(
    () => (bpjsQuery.data?.rujukan_list ?? []).filter((r) => !r.is_expired),
    [bpjsQuery.data],
  );

  // AGENTS.md rule: collapse manual search input behind a toggle when V-Claim referrals exist
  const showManualInput = activeReferrals.length === 0 || manualOpen;

  const pickVclaimReferral = (r: BpjsRujukanItem, cardNo?: string | null) => {
    onSelect({
      insRefNumber: r.no_kunjungan,
      bpjsCardNo: cardNo || bpjsQuery.data?.no_kartu || patient?.bpjs_number || '',
      poliKode: (r.poli_rujukan?.kode || '').trim().toUpperCase(),
      poliNama: r.poli_rujukan?.nama || r.poli_rujukan?.kode || 'Poliklinik BPJS',
      faskesPerujuk: r.nama_perujuk || '-',
      diagnosa: r.diagnosa?.nama || '-',
      berlakuSampai: r.berlaku_sampai || '',
      isOfflineUpload: false,
      payplanParentId: bpjsQuery.data?.payplan_parent_id,
      payplanId: bpjsQuery.data?.payplan_id,
    });
    onClose();
  };

  const handleManualCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualRefInput.trim();
    if (clean.length < 8) {
      setManualError('Masukkan nomor rujukan BPJS yang lengkap.');
      return;
    }

    setManualLoading(true);
    setManualError(null);
    try {
      const res = await bffFetch<any>('/admission-plan/check-bpjs', {
        params: {
          noRujukan: clean,
          nik: patient?.nik || patient?.NIK || undefined,
          patient_id: numericPatientId || undefined,
          registration_id: registrationId || undefined,
        },
      });

      const rujukan = res?.rujukan || res?.data?.rujukan || (Array.isArray(res?.rujukan_list) ? res.rujukan_list[0] : null);
      if (!rujukan) {
        setManualError(res?.message || 'Nomor rujukan tidak ditemukan atau sudah tidak aktif di sistem BPJS Kesehatan.');
        return;
      }

      onSelect({
        insRefNumber: rujukan.no_kunjungan || rujukan.noKunjungan || clean,
        bpjsCardNo:
          res?.no_kartu ||
          rujukan?.peserta?.noKartu ||
          bpjsQuery.data?.no_kartu ||
          patient?.bpjs_number ||
          '',
        poliKode: (
          rujukan?.poli_rujukan?.kode ||
          rujukan?.poliRujukan?.kode ||
          ''
        )
          .trim()
          .toUpperCase(),
        poliNama:
          rujukan?.poli_rujukan?.nama ||
          rujukan?.poliRujukan?.nama ||
          'Poliklinik BPJS',
        faskesPerujuk: rujukan?.nama_perujuk || rujukan?.provPerujuk?.nama || '-',
        diagnosa: rujukan?.diagnosa?.nama || '-',
        berlakuSampai: rujukan?.berlaku_sampai || '',
        isOfflineUpload: false,
        payplanParentId: res?.payplan_parent_id || bpjsQuery.data?.payplan_parent_id,
        payplanId: res?.payplan_id || bpjsQuery.data?.payplan_id,
      });
      onClose();
    } catch (err) {
      setManualError(
        err instanceof Error
          ? err.message
          : 'Gagal memeriksa nomor rujukan BPJS Kesehatan. Jika layanan BPJS sedang gangguan, gunakan opsi Unggah Foto Rujukan Fisik di bawah.',
      );
    } finally {
      setManualLoading(false);
    }
  };

  const handleSubmitOffline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineCardNo.trim() || !offlineRefNo.trim() || !offlinePoliKode) {
      setManualError('Lengkapi nomor kartu BPJS, nomor surat rujukan, dan poliklinik tujuan.');
      return;
    }
    if (!cardFileUri || !refFileUri) {
      setManualError('Unggah foto Kartu BPJS dan foto Surat Rujukan fisik.');
      return;
    }
    onSelect({
      insRefNumber: offlineRefNo.trim(),
      bpjsCardNo: offlineCardNo.trim(),
      poliKode: offlinePoliKode,
      poliNama: offlinePoliNama || offlinePoliKode,
      faskesPerujuk: 'Dokumen rujukan fisik',
      diagnosa: 'Diverifikasi petugas admisi',
      berlakuSampai: '',
      isOfflineUpload: true,
      kartubpjsDataUri: cardFileUri,
      suratrujukanDataUri: refFileUri,
    });
    onClose();
  };

  const bpjsPoliOptions = useMemo(
    () =>
      (bpjsClinicsQuery.data ?? []).map((c) => ({
        value: c.kdpoli,
        label: c.nmpoli,
        subtitle: `Kode poli: ${c.kdpoli}`,
      })),
    [bpjsClinicsQuery.data],
  );

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Pilih Rujukan BPJS Kesehatan"
      description="Poliklinik tujuan akan menyesuaikan surat rujukan BPJS Kesehatan Anda yang masih aktif."
      maxWidthClass="md:max-w-xl"
    >
      <div className="space-y-4">
        {!offlineMode ? (
          <>
            {numericPatientId ? (
              bpjsQuery.isLoading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : bpjsQuery.isError ? (
                <div className="space-y-3">
                  <InlineError
                    title="Data rujukan BPJS Kesehatan belum bisa dimuat"
                    description="Layanan BPJS Kesehatan mungkin sedang sibuk. Anda dapat mencoba lagi, mencari nomor rujukan secara manual, atau mengunggah foto surat rujukan fisik."
                    onRetry={() => bpjsQuery.refetch()}
                  />
                  <AppButton
                    variant="tonal"
                    size="md"
                    fullWidth
                    leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setOfflineMode(true)}
                  >
                    Unggah Dokumen Rujukan Fisik (Saat BPJS Gangguan)
                  </AppButton>
                </div>
              ) : activeReferrals.length > 0 ? (
                <div className="space-y-2.5">
                  <p className="text-[13px] font-semibold text-text-secondary">
                    Rujukan aktif ditemukan ({activeReferrals.length})
                  </p>
                  <ul role="list" className="space-y-2.5">
                    {activeReferrals.map((r) => (
                      <li key={r.no_kunjungan}>
                        <button
                          type="button"
                          onClick={() => pickVclaimReferral(r)}
                          className="block w-full text-left cursor-pointer"
                        >
                          <Card className="space-y-2 border border-border p-4 transition-colors hover:border-primary hover:bg-surface-muted">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <StatusChip
                                tone="success"
                                icon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                              >
                                {r.tipe_rujukan || 'Rujukan Aktif'}
                              </StatusChip>
                              {r.berlaku_sampai ? (
                                <span className="text-[12px] font-medium text-text-secondary tabular-nums">
                                  Berlaku s.d. {formatCardDate(r.berlaku_sampai)}
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[16px] leading-6 font-bold text-text-primary">
                              {r.poli_rujukan?.nama}
                            </p>
                            <p className="text-[13px] text-text-secondary">
                              Perujuk: <strong className="text-text-primary">{r.nama_perujuk}</strong>
                            </p>
                            <p className="font-mono text-[12px] text-text-tertiary tabular-nums">
                              No. {r.no_kunjungan}
                            </p>
                          </Card>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <AlertBanner tone="info" title="Tidak ada rujukan otomatis">
                  Masukkan nomor surat rujukan Faskes 1 / RS Anda pada kolom di bawah.
                </AlertBanner>
              )
            ) : null}

            {/* Smart Collapsible Manual Referral Input */}
            {activeReferrals.length > 0 && !manualOpen ? (
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-border bg-surface-muted px-4 text-[14px] font-semibold text-primary cursor-pointer"
              >
                <span>Cari nomor rujukan lain secara manual</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            {showManualInput ? (
              <form onSubmit={handleManualCheck} className="space-y-3 border-t border-border pt-3">
                {manualError ? (
                  <AlertBanner tone="danger" role="alert">
                    {manualError}
                  </AlertBanner>
                ) : null}
                <div className="space-y-1.5">
                  <label
                    htmlFor={manualRefId}
                    className="block text-[14px] font-semibold text-text-primary"
                  >
                    Nomor Surat Rujukan BPJS
                  </label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                      aria-hidden="true"
                    />
                    <input
                      id={manualRefId}
                      type="text"
                      value={manualRefInput}
                      onChange={(e) => setManualRefInput(e.target.value)}
                      placeholder="Contoh: 12010101..."
                      className="min-h-[52px] w-full rounded-xl border border-border-strong bg-surface pl-10 pr-4 font-mono text-[15px] text-text-primary tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <AppButton type="submit" size="md" loading={manualLoading} fullWidth>
                    Periksa Nomor Rujukan
                  </AppButton>
                  {manualError ? (
                    <AppButton
                      variant="secondary"
                      size="md"
                      fullWidth
                      onClick={() => {
                        setManualError(null);
                        setOfflineMode(true);
                      }}
                    >
                      Layanan BPJS Gangguan? Unggah Foto Rujukan Fisik
                    </AppButton>
                  ) : null}
                </div>
              </form>
            ) : null}
          </>
        ) : (
          <form onSubmit={handleSubmitOffline} className="space-y-4">
            <AlertBanner tone="warning" title="Unggah Dokumen Rujukan Fisik">
              Gunakan fitur ini hanya ketika layanan pengecekan BPJS Kesehatan sedang mengalami gangguan dan Anda memegang surat rujukan fisik yang masih berlaku.
            </AlertBanner>

            {manualError ? (
              <AlertBanner tone="danger" role="alert">
                {manualError}
              </AlertBanner>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor={offlineCardId} className="block text-[14px] font-semibold">
                Nomor Kartu BPJS (13 digit)
              </label>
              <input
                id={offlineCardId}
                type="text"
                inputMode="numeric"
                required
                value={offlineCardNo}
                onChange={(e) => setOfflineCardNo(e.target.value)}
                placeholder="0001234567890"
                className="min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-4 text-[16px] tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={offlineRefId} className="block text-[14px] font-semibold">
                Nomor Surat Rujukan
              </label>
              <input
                id={offlineRefId}
                type="text"
                required
                value={offlineRefNo}
                onChange={(e) => setOfflineRefNo(e.target.value)}
                placeholder="Nomor pada lembar surat rujukan"
                className="min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-4 text-[16px] tabular-nums"
              />
            </div>

            <SelectSheet
              label="Poliklinik tujuan di surat rujukan"
              placeholder="Pilih poliklinik BPJS"
              sheetTitle="Pilih Poliklinik BPJS"
              options={bpjsPoliOptions}
              value={offlinePoliKode}
              onChange={(opt) => {
                setOfflinePoliKode(opt.value);
                setOfflinePoliNama(opt.label);
              }}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer flex-col gap-1.5 rounded-xl border border-dashed border-border-strong bg-surface-muted p-3 text-[13px]">
                <span className="font-semibold text-text-primary">Foto Kartu BPJS</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setCardFileUri(await compressImageToDataUri(f));
                  }}
                  className="text-[12px]"
                />
                {cardFileUri ? (
                  <span className="text-[12px] font-semibold text-success-text">Foto siap diunggah</span>
                ) : null}
              </label>

              <label className="flex cursor-pointer flex-col gap-1.5 rounded-xl border border-dashed border-border-strong bg-surface-muted p-3 text-[13px]">
                <span className="font-semibold text-text-primary">Foto Surat Rujukan</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setRefFileUri(await compressImageToDataUri(f));
                  }}
                  className="text-[12px]"
                />
                {refFileUri ? (
                  <span className="text-[12px] font-semibold text-success-text">Foto siap diunggah</span>
                ) : null}
              </label>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <AppButton variant="secondary" fullWidth onClick={() => setOfflineMode(false)}>
                Kembali ke Daftar Rujukan
              </AppButton>
              <AppButton type="submit" fullWidth>
                Gunakan Dokumen Ini
              </AppButton>
            </div>
          </form>
        )}
      </div>
    </ModalDialog>
  );
}
