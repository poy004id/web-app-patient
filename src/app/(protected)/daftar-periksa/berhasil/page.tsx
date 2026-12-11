'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Copy } from 'lucide-react';
import { AppButton, Card, InfoRow, StatusChip } from '@/components/ui/Primitives';
import { type BookingSuccessResult, loadBookingResult } from '@/lib/utils/booking';
import { maskRm } from '@/lib/utils/mask';
import { useToast } from '@/components/providers/Providers';

/**
 * Terminal Success Screen (AGENTS.md):
 * - Reached exclusively via router.replace() so browser Back skips the submitted confirmation form.
 * - Displays no top back-chevron; guides user cleanly to Agenda Ticket or Home.
 */
export default function DaftarPeriksaBerhasilPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [result] = useState<BookingSuccessResult | null>(() => loadBookingResult());

  useEffect(() => {
    if (!result) {
      router.replace('/agenda');
    }
  }, [result, router]);

  if (!result) return null;

  const ticketTarget = result.admissionId || result.bookingCode;

  return (
    <div className="mx-auto max-w-xl space-y-6 py-4">
      <Card elevation="e1" className="space-y-5 p-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success-bg text-success-text">
          <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">
            Pendaftaran Periksa Berhasil
          </h1>
          <p className="text-[14px] text-text-secondary">
            {result.message || 'Jadwal periksa Anda telah tercatat di sistem antrean RSA UGM.'}
          </p>
        </div>

        {/* Queue Number Display (design-system.md §2: 40/48 bold tabular-nums) */}
        <div className="rounded-2xl border border-dashed border-border-strong bg-surface-muted p-5">
          <p className="text-[12px] font-semibold text-text-secondary">Nomor Antrean Poliklinik</p>
          <p className="mt-1 text-[40px] leading-[48px] font-bold text-primary tabular-nums">
            {result.noAntrean || '-'}
          </p>
          <div className="mt-2 flex items-center justify-center gap-2">
            <StatusChip tone={result.isPending ? 'warning' : 'success'}>
              {result.isPending ? 'Menunggu verifikasi admisi' : 'Terjadwal'}
            </StatusChip>
            <StatusChip tone="info">{result.payplanLabel}</StatusChip>
          </div>
        </div>

        <div className="divide-y divide-border text-left">
          {result.bookingCode ? (
            <InfoRow
              label="Kode Booking"
              value={
                <span className="font-mono font-bold tabular-nums">{result.bookingCode}</span>
              }
              action={
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(result.bookingCode);
                    showToast('Kode booking berhasil disalin.', 'success');
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2.5 text-[13px] font-semibold text-primary hover:bg-primary-container/50 cursor-pointer"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Salin</span>
                </button>
              }
            />
          ) : null}
          <InfoRow label="Pasien" value={`${result.patientName} (${maskRm(result.patientRm)})`} />
          <InfoRow label="Poliklinik" value={result.clinicName} />
          <InfoRow label="Dokter" value={result.doctorName} />
          <InfoRow
            label="Jadwal Periksa"
            value={`${result.dateStr}${result.jamPraktik ? ` · ${result.jamPraktik}` : ''}`}
          />
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <AppButton
            fullWidth
            onClick={() =>
              router.replace(
                ticketTarget
                  ? `/agenda/${encodeURIComponent(ticketTarget)}`
                  : '/agenda',
              )
            }
          >
            Lihat Tiket di Agenda
          </AppButton>
          <AppButton variant="secondary" fullWidth onClick={() => router.replace('/')}>
            Kembali ke Beranda
          </AppButton>
        </div>
      </Card>
    </div>
  );
}
