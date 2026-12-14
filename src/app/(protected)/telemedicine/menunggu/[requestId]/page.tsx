'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  PhoneCall,
  RefreshCw,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import {
  AlertBanner,
  AppButton,
  Card,
  InlineError,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import {
  ConsultationProgressSteps,
  type ConsultationStepItem,
} from '@/components/telemedicine/ConsultationProgressSteps';
import { useToast } from '@/components/providers/Providers';
import {
  useCancelConsultationRequest,
  useTelemedicineRequestStatus,
} from '@/lib/hooks/useTelemedicine';
import { formatMmSs, getRejectionCategoryLabel } from '@/lib/utils/telemedicine';
import { formatRupiah, parseDbDate } from '@/lib/utils/format';

export default function TelemedicineWaitingPage() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();

  const requestId = Number(params.requestId);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasRefetchedOnExpireRef = useRef(false);

  const cancelMutation = useCancelConsultationRequest();

  const statusQuery = useTelemedicineRequestStatus(requestId, {
    refetchInterval: 5_000,
  });

  const req = statusQuery.data;
  const isWaiting = req?.status === 'pending_doctor';
  const isPreparingRoom = req?.status === 'active' && !req.room_id;

  // 1-second tick for countdown
  useEffect(() => {
    if (!isWaiting || !req?.expires_at) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isWaiting, req?.expires_at]);

  const expiresAt = req?.expires_at;
  const remainingSeconds = useMemo(() => {
    if (!isWaiting) return 0;
    if (expiresAt) {
      const parsed = parseDbDate(expiresAt);
      const expiry = parsed ? parsed.valueOf() : new Date(expiresAt).getTime();
      if (Number.isFinite(expiry)) {
        return Math.max(0, Math.floor((expiry - nowMs) / 1000));
      }
    }
    if (typeof req?.expires_in_seconds === 'number') {
      return Math.max(0, req.expires_in_seconds);
    }
    return 0;
  }, [expiresAt, isWaiting, nowMs, req?.expires_in_seconds]);

  // Refetch once when countdown reaches 0
  useEffect(() => {
    if (isWaiting && req?.expires_at && remainingSeconds === 0 && !hasRefetchedOnExpireRef.current) {
      hasRefetchedOnExpireRef.current = true;
      statusQuery.refetch();
    }
  }, [isWaiting, req?.expires_at, remainingSeconds, statusQuery]);

  // Auto-redirect when doctor accepts or consultation already completed
  useEffect(() => {
    if (!req) return;
    if ((req.status === 'active' || req.status === 'completed') && req.room_id) {
      showToast(
        req.status === 'completed'
          ? 'Konsultasi telah selesai. Membuka arsip percakapan...'
          : 'Dokter menyetujui konsultasi! Membuka ruang chat...',
        'success',
      );
      router.replace(`/telemedicine/chat/${encodeURIComponent(req.room_id)}`);
    } else if (req.status === 'accepted_waiting_payment') {
      showToast('Dokter menyetujui permintaan Anda. Silakan selesaikan pembayaran.', 'info');
      router.replace(`/telemedicine/bayar/${req.id}`);
    }
  }, [req, router, showToast]);

  const handleConfirmCancel = async () => {
    try {
      await cancelMutation.mutateAsync(requestId);
      setCancelOpen(false);
      showToast('Permintaan konsultasi dibatalkan.', 'info');
      router.replace('/telemedicine');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membatalkan permintaan konsultasi.',
        'danger',
      );
    }
  };

  if (statusQuery.isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (statusQuery.isError || !req) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Link
          href="/telemedicine"
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Telemedicine</span>
        </Link>
        <InlineError
          description="Gagal memuat status permintaan konsultasi."
          onRetry={() => statusQuery.refetch()}
        />
      </div>
    );
  }

  const price = Number(req.price || 0);
  const isFree = req.is_free || price === 0;
  const priceLabel = isFree ? 'Gratis' : formatRupiah(price);
  const isTerminal =
    req.status === 'rejected' ||
    req.status === 'expired' ||
    req.status === 'canceled' ||
    (req.status === 'completed' && !req.room_id);

  const createdLabel = parseDbDate(req.created_at)?.format('HH.mm');
  const expiresLabel = parseDbDate(req.expires_at)?.format('HH.mm');

  const steps: ConsultationStepItem[] = [
    {
      key: 'sent',
      label: 'Permintaan terkirim',
      status: 'done',
      meta: createdLabel ? `${createdLabel} WIB` : undefined,
    },
    {
      key: 'review',
      label: 'Dokter meninjau keluhan',
      status: isWaiting ? 'active' : 'done',
      meta:
        isWaiting && expiresLabel
          ? `Batas respons pukul ${expiresLabel} WIB`
          : undefined,
    },
    ...(isFree
      ? []
      : [
          {
            key: 'payment',
            label: 'Pembayaran',
            status: 'todo' as const,
            trailing: priceLabel,
          },
        ]),
    {
      key: 'chat',
      label: 'Chat dengan dokter',
      status: 'todo',
      trailing: '30 menit',
    },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/telemedicine"
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Telemedicine</span>
        </Link>

        <AppButton
          variant="text"
          size="md"
          leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          onClick={() => statusQuery.refetch()}
        >
          Perbarui
        </AppButton>
      </div>

      {/* Doctor Header Card */}
      <Card className="flex items-center gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-container text-primary">
          <Stethoscope className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold text-text-primary">
            {req.doctor?.name || 'Dokter RSA UGM'}
          </p>
          {req.doctor?.profession ? (
            <p className="truncate text-[13px] text-text-secondary">{req.doctor.profession}</p>
          ) : null}
        </div>
        <StatusChip tone={isTerminal ? 'danger' : 'info'}>
          {req.status === 'rejected'
            ? 'Ditolak'
            : req.status === 'expired'
              ? 'Waktu Habis'
              : req.status === 'canceled'
                ? 'Dibatalkan'
                : 'Menunggu Dokter'}
        </StatusChip>
      </Card>

      {/* Main Status Card */}
      {isTerminal ? (
        <Card className="space-y-4">
          {req.status === 'rejected' && req.rejection_category === 'emergency' ? (
            <AlertBanner tone="danger" title="Segera Menuju IGD Terdekat">
              <p>
                Dokter menilai keluhan Anda memerlukan penanganan gawat darurat secara langsung.
              </p>
              <a
                href="tel:02744530303"
                className="mt-2 inline-flex items-center gap-1.5 font-bold underline"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>IGD 24 Jam RSA UGM: (0274)&nbsp;4530303</span>
              </a>
            </AlertBanner>
          ) : null}

          <div className="flex items-start gap-3">
            {req.status === 'rejected' ? (
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-danger-text" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-text-secondary" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <h1 className="text-[18px] font-bold text-text-primary">
                {req.status === 'rejected'
                  ? 'Permintaan Tidak Dapat Dilanjutkan'
                  : req.status === 'expired'
                    ? 'Dokter Belum Sempat Merespons'
                    : 'Permintaan Konsultasi Dibatalkan'}
              </h1>
              <p className="text-[14px] leading-6 text-text-secondary">
                {req.status === 'rejected'
                  ? getRejectionCategoryLabel(req.rejection_category)
                  : req.status === 'expired'
                    ? 'Batas waktu respons dokter telah berakhir. Tidak ada biaya yang dikenakan.'
                    : 'Permintaan ini telah dibatalkan. Anda dapat memilih dokter online lain kapan saja.'}
              </p>
            </div>
          </div>

          {req.doctor_notes ? (
            <div className="rounded-2xl border border-border bg-surface-muted/60 p-4">
              <p className="text-[12px] font-semibold text-text-secondary">Catatan dari Dokter</p>
              <p className="mt-1 text-[14px] leading-6 text-text-primary">{req.doctor_notes}</p>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 pt-2">
            <Link
              href="/telemedicine"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-primary px-5 text-[14px] font-semibold text-on-primary hover:bg-primary-pressed"
            >
              Pilih Dokter Lain
            </Link>
            {req.rejection_category === 'offline_clinic_needed' ? (
              <Link
                href="/daftar-periksa"
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-border-strong bg-surface px-5 text-[14px] font-semibold text-text-primary hover:bg-surface-muted"
              >
                Daftar Periksa Poliklinik
              </Link>
            ) : null}
          </div>
        </Card>
      ) : (
        <>
          {isPreparingRoom ? (
            <Card className="space-y-3 text-center">
              <h1 className="text-[18px] font-bold text-text-primary">
                Menyiapkan ruang konsultasi...
              </h1>
              <p className="text-[13px] text-text-secondary">
                Dokter telah menyetujui permintaan Anda. Mohon tunggu beberapa detik sementara
                ruang chat dibuka.
              </p>
            </Card>
          ) : (
            <Card className="space-y-4 text-center">
              <div className="space-y-1">
                <h1 className="text-[20px] font-bold text-text-primary">
                  Dokter sedang membaca keluhan Anda
                </h1>
                <p className="text-[13px] text-text-secondary">
                  Halaman ini akan berpindah otomatis begitu dokter merespons.
                </p>
              </div>

              <div className="py-3">
                <p className="text-[44px] leading-none font-bold text-primary tabular-nums">
                  {formatMmSs(remainingSeconds)}
                </p>
                <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-text-secondary">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  <span>Sisa waktu respons dokter</span>
                </p>
              </div>

              <p className="text-[12px] text-text-secondary">
                Anda boleh membuka halaman lain. Status konsultasi tetap tampil di halaman Telemedicine.
              </p>
            </Card>
          )}

          <Card>
            <ConsultationProgressSteps steps={steps} />
          </Card>

          <Card className="space-y-2.5 text-[13px]">
            <div className="flex justify-between gap-4">
              <span className="text-text-secondary">Pasien</span>
              <span className="font-semibold text-text-primary">
                {req.patient_name || 'Pasien'}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-text-secondary">No. Permintaan</span>
              <span className="font-semibold text-text-primary tabular-nums">#{req.id}</span>
            </div>
            {req.initial_complaint || req.complaint ? (
              <div className="border-t border-border pt-2.5">
                <p className="text-text-secondary">Keluhan Awal</p>
                <p className="mt-1 leading-5 text-text-primary">
                  {req.initial_complaint || req.complaint}
                </p>
              </div>
            ) : null}
          </Card>

          <div className="flex flex-col items-center gap-2 pt-1">
            <p className="text-[12px] text-text-secondary">
              Gratis jika dibatalkan atau tidak direspons oleh dokter.
            </p>
            <AppButton
              variant="danger"
              fullWidth
              loading={cancelMutation.isPending}
              onClick={() => setCancelOpen(true)}
            >
              Batalkan Permintaan
            </AppButton>
          </div>
        </>
      )}

      <ModalDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Batalkan permintaan konsultasi?"
        description="Dokter mungkin sedang membaca keluhan Anda. Jika dibatalkan, Anda perlu mengajukan permintaan baru."
        footer={
          <>
            <AppButton variant="secondary" onClick={() => setCancelOpen(false)}>
              Lanjut Menunggu
            </AppButton>
            <AppButton
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={handleConfirmCancel}
            >
              Ya, Batalkan
            </AppButton>
          </>
        }
      >
        <p className="text-[13px] text-text-secondary">
          Tidak ada biaya yang dikenakan untuk pembatalan pada tahap ini.
        </p>
      </ModalDialog>
    </div>
  );
}
