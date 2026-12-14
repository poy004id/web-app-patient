'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import clsx from 'clsx';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  QrCode,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import { PinStepUpGuard } from '@/components/security/PinStepUpGuard';
import {
  AlertBanner,
  AppButton,
  Card,
  InlineError,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { LocalQrisCard } from '@/components/billing/LocalQrisCard';
import {
  ConsultationProgressSteps,
  type ConsultationStepItem,
} from '@/components/telemedicine/ConsultationProgressSteps';
import { useToast } from '@/components/providers/Providers';
import { bffFetch } from '@/lib/api/client';

interface VaInstructionChannel {
  channel?: string;
  title?: string;
  steps?: string[];
}
import {
  useCancelConsultationRequest,
  usePayConsultationRequest,
  useTelemedicineOrderStatus,
  useTelemedicineRequestStatus,
} from '@/lib/hooks/useTelemedicine';
import type {
  TelemedicinePaymentMethodOption,
  TelemedicinePaymentOrder,
} from '@/lib/types/telemedicine';
import { formatMmSs } from '@/lib/utils/telemedicine';
import { formatRupiah, parseDbDate } from '@/lib/utils/format';

function TelemedicinePaymentContent() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();

  const requestId = Number(params.requestId);
  const [selectedMethod, setSelectedMethod] = useState<TelemedicinePaymentMethodOption | null>(
    null,
  );
  const [orderData, setOrderData] = useState<TelemedicinePaymentOrder | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoRestoredRef = useRef(false);

  const payMutation = usePayConsultationRequest();
  const cancelMutation = useCancelConsultationRequest();

  const requestQuery = useTelemedicineRequestStatus(requestId);
  const req = requestQuery.data;

  const paymentMethods = useMemo(() => req?.payment_methods ?? [], [req?.payment_methods]);
  const activeMethod = selectedMethod ?? paymentMethods[0] ?? null;

  // Poll order status every 10 seconds once a bill is generated
  const orderStatusQuery = useTelemedicineOrderStatus(orderData?.order_id || '', {
    enabled: Boolean(orderData?.order_id),
    refetchInterval: 10_000,
  });

  // Fetch dynamic VA payment instructions when VA is active
  const vaInstructionsQuery = useQuery<VaInstructionChannel[]>({
    queryKey: ['payment-instructions', orderData?.payment.bic || 'VA'],
    queryFn: () =>
      bffFetch<VaInstructionChannel[]>('/patient/billing/payment-instructions', {
        params: {
          type: 'va',
          ...(orderData?.payment.bic ? { bic: orderData.payment.bic } : {}),
        },
      }),
    enabled: orderData?.payment.type === 'va',
    staleTime: 300_000,
  });

  const handleGeneratePayment = useCallback(
    async (method: TelemedicinePaymentMethodOption | null) => {
      if (!method || !Number.isFinite(requestId)) return;
      try {
        const res = await payMutation.mutateAsync({
          requestId,
          payment_method: method.type,
          bic: method.bic,
        });
        setOrderData(res);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Gagal membuat instruksi pembayaran.',
          'danger',
        );
        requestQuery.refetch();
      }
    },
    [payMutation, requestId, requestQuery, showToast],
  );

  // Restore existing open bill idempotently ONLY while waiting for payment (avoid racing post-paid redirect)
  useEffect(() => {
    if (
      autoRestoredRef.current ||
      orderData ||
      req?.status !== 'accepted_waiting_payment' ||
      !req.billing_id ||
      !req.active_payment_method
    ) {
      return;
    }
    const openMethod = paymentMethods.find((m) => m.type === req.active_payment_method);
    if (!openMethod) return;
    autoRestoredRef.current = true;
    const timer = setTimeout(() => {
      void handleGeneratePayment(openMethod);
    }, 0);
    return () => clearTimeout(timer);
  }, [req?.status, req?.billing_id, req?.active_payment_method, paymentMethods, orderData, handleGeneratePayment]);

  // Countdown tick for payment due_date
  useEffect(() => {
    if (!orderData?.payment.due_date) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [orderData?.payment.due_date]);

  // Redirect to chat as soon as paid & room ready
  useEffect(() => {
    const status = orderStatusQuery.data;
    if (status?.is_paid && status?.room_id) {
      showToast('Pembayaran berhasil! Membuka ruang chat...', 'success');
      router.replace(`/telemedicine/chat/${encodeURIComponent(status.room_id)}`);
    }
  }, [orderStatusQuery.data, router, showToast]);

  // Redirect if request is still waiting for doctor, already active, or ended
  useEffect(() => {
    if (!req) return;
    if (req.status === 'pending_doctor') {
      router.replace(`/telemedicine/menunggu/${req.id}`);
    } else if ((req.status === 'active' || req.status === 'completed') && req.room_id) {
      router.replace(`/telemedicine/chat/${encodeURIComponent(req.room_id)}`);
    } else if (req.status === 'expired') {
      showToast('Waktu pembayaran habis. Silakan ajukan konsultasi kembali.', 'info');
      router.replace('/telemedicine');
    } else if (req.status === 'canceled' || req.status === 'rejected') {
      router.replace('/telemedicine');
    }
  }, [req, router, showToast]);

  const remainingSeconds = useMemo(() => {
    const target = orderData?.payment.due_date || req?.expires_at;
    if (!target) return 0;
    const parsed = parseDbDate(target);
    const expiry = parsed ? parsed.valueOf() : new Date(target).getTime();
    const diff = Math.floor((expiry - nowMs) / 1000);
    return Math.max(0, Number.isFinite(diff) ? diff : 0);
  }, [orderData?.payment.due_date, req?.expires_at, nowMs]);

  const isBillExpired = Boolean(orderData?.payment.due_date) && remainingSeconds === 0;

  const handleCopyVa = async (vaNumber?: string) => {
    if (!vaNumber) return;
    try {
      await navigator.clipboard.writeText(vaNumber);
      showToast('Nomor Virtual Account berhasil disalin.', 'success');
    } catch {
      showToast('Gagal menyalin nomor Virtual Account.', 'danger');
    }
  };

  const handleConfirmCancel = async () => {
    try {
      await cancelMutation.mutateAsync(requestId);
      setCancelOpen(false);
      showToast('Konsultasi berhasil dibatalkan.', 'info');
      router.replace('/telemedicine');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membatalkan konsultasi.',
        'danger',
      );
      orderStatusQuery.refetch();
    }
  };

  if (requestQuery.isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (requestQuery.isError || !req) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/telemedicine"
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Telemedicine</span>
        </Link>
        <InlineError
          description="Gagal memuat detail pembayaran konsultasi."
          onRetry={() => requestQuery.refetch()}
        />
      </div>
    );
  }

  const price = Number(req.price || orderData?.payment.amount || 0);
  const priceLabel = formatRupiah(price);

  const steps: ConsultationStepItem[] = [
    { key: 'sent', label: 'Permintaan terkirim', status: 'done' },
    { key: 'accepted', label: 'Dokter menerima', status: 'done' },
    {
      key: 'payment',
      label: 'Pembayaran',
      status: 'active',
      meta: orderData?.payment.due_date
        ? `Bayar sebelum ${(parseDbDate(orderData.payment.due_date) ?? dayjs(orderData.payment.due_date)).format('HH.mm')} WIB`
        : req.expires_at
          ? `Pilih metode sebelum ${(parseDbDate(req.expires_at) ?? dayjs(req.expires_at)).format('HH.mm')} WIB`
          : 'Pilih metode pembayaran',
      trailing: priceLabel,
    },
    { key: 'chat', label: 'Chat dengan dokter', status: 'todo', trailing: '30 menit' },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/telemedicine"
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Telemedicine</span>
        </Link>
        <StatusChip tone="warning">Menunggu Pembayaran</StatusChip>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Left Main Payment Area */}
        <div className="space-y-5">
          {req.doctor_notes ? (
            <AlertBanner tone="info" title="Pesan dari Dokter">
              {req.doctor_notes}
            </AlertBanner>
          ) : null}

          <Card className="space-y-5">
            {orderData ? (
              <div className="space-y-5">
                {orderData.payment.type === 'qris' && orderData.payment.qr_string ? (
                  <LocalQrisCard
                    uuid={orderData.payment.uuid}
                    billingId={orderData.payment.billing_id}
                    amount={orderData.payment.amount}
                    qrString={orderData.payment.qr_string}
                    timeLeft={formatMmSs(remainingSeconds)}
                    isTimeLow={remainingSeconds > 0 && remainingSeconds <= 180}
                    isExpired={isBillExpired}
                    isTelemedicineBill
                    onRegenerated={() => {}}
                  />
                ) : (
                  /* Virtual Account Payment Card */
                  <div className="space-y-4 rounded-2xl border border-border bg-surface-muted/50 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
                          {orderData.payment.bank_name ||
                            orderData.payment.label ||
                            'Virtual Account'}
                        </p>
                        <p className="text-[26px] font-bold text-primary tabular-nums">
                          {formatRupiah(orderData.payment.amount)}
                        </p>
                      </div>
                      <StatusChip
                        tone={remainingSeconds <= 180 ? 'warning' : 'info'}
                        icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        {isBillExpired ? 'Kedaluwarsa' : `Sisa ${formatMmSs(remainingSeconds)}`}
                      </StatusChip>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-text-secondary">Nomor Virtual Account</p>
                        <p className="truncate font-mono text-[18px] font-bold tracking-wider text-text-primary tabular-nums">
                          {orderData.payment.va_number || '-'}
                        </p>
                      </div>
                      <AppButton
                        variant="secondary"
                        size="md"
                        leftIcon={<Copy className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => handleCopyVa(orderData.payment.va_number)}
                      >
                        Salin
                      </AppButton>
                    </div>

                    {vaInstructionsQuery.data && vaInstructionsQuery.data.length > 0 ? (
                      <div className="space-y-3 border-t border-border pt-3">
                        <p className="text-[13px] font-bold text-text-primary">Cara Pembayaran</p>
                        {vaInstructionsQuery.data.map((ch, idx) => (
                          <details
                            key={ch.channel || idx}
                            open={idx === 0}
                            className="rounded-xl border border-border bg-surface px-3.5 py-2.5"
                          >
                            <summary className="cursor-pointer text-[13px] font-semibold text-text-primary">
                              {ch.channel || ch.title || 'Panduan Pembayaran'}
                            </summary>
                            <ol className="mt-2 list-decimal space-y-1 pl-5 text-[12px] leading-5 text-text-secondary">
                              {(ch.steps ?? []).map((step: string, sIdx: number) => (
                                <li key={sIdx}>{step}</li>
                              ))}
                            </ol>
                          </details>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[12px] text-text-secondary">
                    Status pembayaran dicek otomatis setiap 10 detik.
                  </p>
                  <AppButton
                    variant="secondary"
                    size="md"
                    loading={orderStatusQuery.isFetching}
                    leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => orderStatusQuery.refetch()}
                  >
                    Cek Status Pembayaran
                  </AppButton>
                </div>
              </div>
            ) : (
              /* Method selection step */
              <div className="space-y-4">
                <div>
                  <h1 className="text-[18px] font-bold text-text-primary">
                    Pilih Metode Pembayaran
                  </h1>
                  <p className="mt-1 text-[13px] text-text-secondary">
                    Setelah pembayaran terverifikasi, ruang chat bersama dokter langsung terbuka.
                  </p>
                </div>

                {paymentMethods.length === 0 ? (
                  <AlertBanner tone="warning" title="Metode pembayaran belum tersedia">
                    Silakan muat ulang beberapa saat lagi.
                  </AlertBanner>
                ) : (
                  <div className="space-y-2.5">
                    {paymentMethods.map((m) => {
                      const selected =
                        activeMethod?.type === m.type && activeMethod?.bic === m.bic;
                      return (
                        <button
                          key={`${m.type}-${m.bic ?? ''}`}
                          type="button"
                          onClick={() => setSelectedMethod(m)}
                          className={clsx(
                            'flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-colors cursor-pointer',
                            selected
                              ? 'border-primary bg-primary-container/50'
                              : 'border-border bg-surface hover:bg-surface-muted',
                          )}
                        >
                          <div className="flex items-center gap-3">
                            {m.type === 'qris' ? (
                              <QrCode className="h-5 w-5 text-primary" aria-hidden="true" />
                            ) : (
                              <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
                            )}
                            <span className="text-[14px] font-semibold text-text-primary">
                              {m.label}
                            </span>
                          </div>
                          {selected ? (
                            <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}

                <AppButton
                  fullWidth
                  size="lg"
                  loading={payMutation.isPending}
                  disabled={!activeMethod || payMutation.isPending}
                  onClick={() => handleGeneratePayment(activeMethod)}
                >
                  Bayar {priceLabel}
                </AppButton>
              </div>
            )}
          </Card>
        </div>

        {/* Right Summary Rail */}
        <aside className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                <Stethoscope className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-text-primary">
                  {req.doctor?.name || 'Dokter RSA UGM'}
                </p>
                {req.doctor?.profession ? (
                  <p className="truncate text-[12px] text-text-secondary">
                    {req.doctor.profession}
                  </p>
                ) : null}
              </div>
            </div>

            <dl className="space-y-2 border-t border-border pt-3 text-[13px]">
              <div className="flex justify-between gap-3">
                <dt className="text-text-secondary">Pasien</dt>
                <dd className="text-right font-semibold text-text-primary">
                  {req.patient_name || 'Pasien'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-secondary">Total Biaya</dt>
                <dd className="text-right font-bold text-primary tabular-nums">{priceLabel}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <ConsultationProgressSteps steps={steps} />
          </Card>

          <AppButton
            variant="danger"
            fullWidth
            disabled={cancelMutation.isPending || Boolean(orderStatusQuery.data?.is_paid)}
            onClick={() => setCancelOpen(true)}
          >
            Batalkan Konsultasi
          </AppButton>
        </aside>
      </div>

      <ModalDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Batalkan konsultasi?"
        description="Kode pembayaran akan dibatalkan. Jangan lakukan pembayaran setelah konsultasi dibatalkan."
        footer={
          <>
            <AppButton variant="secondary" onClick={() => setCancelOpen(false)}>
              Kembali
            </AppButton>
            <AppButton
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={handleConfirmCancel}
            >
              Ya, Batalkan Konsultasi
            </AppButton>
          </>
        }
      >
        <p className="text-[13px] text-text-secondary">
          Jika pembayaran sudah telanjur dilakukan, sistem akan tetap memverifikasi status pembayaran
          Anda.
        </p>
      </ModalDialog>
    </div>
  );
}

export default function TelemedicinePaymentPage() {
  return (
    <PinStepUpGuard sectionLabel="Pembayaran Telemedicine">
      <TelemedicinePaymentContent />
    </PinStepUpGuard>
  );
}
