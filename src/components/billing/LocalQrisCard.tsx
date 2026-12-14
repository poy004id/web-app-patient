'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Clock, Download, RefreshCw } from 'lucide-react';
import { AlertBanner, AppButton, StatusChip } from '@/components/ui/Primitives';
import { bffFetch } from '@/lib/api/client';
import { formatRupiah } from '@/lib/utils/format';
import { useToast } from '@/components/providers/Providers';

/**
 * Renders QRIS 100% locally in the browser using `qrcode` (zero third-party API calls).
 * Always places the QR on a solid white background in both light and dark modes (design-system.md §12).
 */
export function LocalQrisCard({
  uuid,
  billingId,
  amount,
  qrString,
  timeLeft,
  isTimeLow,
  isExpired,
  isTelemedicineBill,
  onRegenerated,
}: {
  uuid: string;
  billingId: string;
  amount: number;
  qrString: string;
  timeLeft: string;
  isTimeLow: boolean;
  isExpired: boolean;
  isTelemedicineBill: boolean;
  onRegenerated: (newUuid?: string) => void;
}) {
  const { showToast } = useToast();
  const [dataUrl, setDataUrl] = useState<string>('');
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrString, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [qrString]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `QRIS-RSA-UGM-${billingId || uuid}.png`;
    link.click();
    showToast('Gambar QRIS berhasil diunduh.', 'success');
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const res = await bffFetch<{ new_uuid?: string }>(
        `/patient/billing/qris/${encodeURIComponent(uuid)}/regenerate`,
        { method: 'POST' },
      );
      showToast('Kode QRIS baru berhasil diterbitkan.', 'success');
      onRegenerated(res?.new_uuid);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal memperbarui kode QRIS.',
        'danger',
      );
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface-muted/50 p-5 text-center">
      <div className="space-y-1">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
          Pembayaran QRIS
        </p>
        <p className="text-[28px] leading-9 font-bold text-primary tabular-nums">
          {formatRupiah(amount)}
        </p>
      </div>

      {!isExpired && timeLeft ? (
        <div className="flex justify-center">
          <StatusChip
            tone={isTimeLow ? 'warning' : 'info'}
            icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Sisa waktu: {timeLeft}
          </StatusChip>
        </div>
      ) : null}

      {isExpired ? (
        <div className="space-y-3 py-2 text-left">
          <AlertBanner tone="warning" title="Kode QRIS telah kedaluwarsa">
            {isTelemedicineBill
              ? 'Untuk keamanan transaksi, silakan buat ulang tagihan melalui alur Telemedicine.'
              : 'Masa berlaku kode QRIS telah habis. Anda dapat menerbitkan kode QRIS baru untuk menyelesaikan pembayaran.'}
          </AlertBanner>
          {!isTelemedicineBill ? (
            <AppButton
              fullWidth
              loading={regenerating}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={handleRegenerate}
            >
              Perbarui QRIS
            </AppButton>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4">
          {/* Mandatory white frame in all color schemes so QR remains scannable */}
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            {dataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dataUrl}
                alt={`Kode QRIS pembayaran tagihan ${billingId}`}
                width={240}
                height={240}
                className="h-60 w-60"
              />
            ) : (
              <div className="flex h-60 w-60 items-center justify-center text-[13px] text-slate-500">
                Menyiapkan kode QRIS...
              </div>
            )}
          </div>

          <p className="max-w-sm text-[13px] leading-5 text-text-secondary">
            Pindai kode QRIS di atas menggunakan aplikasi mobile banking atau dompet digital Anda.
          </p>

          <AppButton
            variant="secondary"
            size="md"
            disabled={!dataUrl}
            leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
            onClick={handleDownload}
          >
            Unduh Gambar QRIS
          </AppButton>
        </div>
      )}
    </div>
  );
}
