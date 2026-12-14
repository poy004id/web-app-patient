'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Loader2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { AppButton } from '@/components/ui/Primitives';
import { getBffUrl } from '@/lib/api/client';

function resolveMedicalImageSrc(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    // Route relative backend paths through BFF when possible
    const idx = trimmed.indexOf('/medical-record/');
    if (idx !== -1) return getBffUrl(trimmed.slice(idx));
    return trimmed;
  }
  if (trimmed.startsWith('/medical-record/')) {
    return getBffUrl(trimmed);
  }
  // Raw base64 string from PACS/SIMRS
  return `data:image/jpeg;base64,${trimmed}`;
}

export function RadiologyLightboxDialog({
  open,
  onClose,
  title,
  images,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  images: string[];
  loading?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);

  const safeIndex = Math.min(index, Math.max(images.length - 1, 0));
  const currentSrc = images[safeIndex] ? resolveMedicalImageSrc(images[safeIndex]) : '';

  const goTo = (nextIdx: number) => {
    setIndex(nextIdx);
    setZoom(1);
  };

  const handleDownload = () => {
    if (!currentSrc) return;
    const a = document.createElement('a');
    a.href = currentSrc;
    a.download = `citra-radiologi-${safeIndex + 1}.jpg`;
    a.click();
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        setZoom(1);
        onClose();
      }}
      title={title || 'Citra Radiologi'}
      description={
        images.length > 0 ? `Gambar ${safeIndex + 1} dari ${images.length}` : undefined
      }
      maxWidthClass="md:max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <AppButton
              variant="secondary"
              size="md"
              disabled={zoom <= 1}
              leftIcon={<ZoomOut className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            >
              Perkecil
            </AppButton>
            <AppButton
              variant="secondary"
              size="md"
              disabled={zoom >= 3}
              leftIcon={<ZoomIn className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            >
              Perbesar
            </AppButton>
            {zoom > 1 ? (
              <AppButton
                variant="text"
                size="md"
                leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setZoom(1)}
              >
                Reset
              </AppButton>
            ) : null}
          </div>

          <AppButton
            variant="tonal"
            size="md"
            disabled={!currentSrc}
            leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
            onClick={handleDownload}
          >
            Unduh Citra
          </AppButton>
        </div>

        {/* Image viewport with strict overflow containment (medical-record-ehr SKILL.md §4) */}
        <div className="relative flex min-h-[360px] max-h-[65dvh] items-center justify-center overflow-auto rounded-2xl border border-border bg-slate-950 p-4">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-slate-300">
              <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
              <p className="text-[14px]">Memuat citra radiologi...</p>
            </div>
          ) : currentSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentSrc}
              alt={`${title} — gambar ${safeIndex + 1}`}
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              className="max-h-[58dvh] max-w-full rounded-lg object-contain transition-transform duration-200"
            />
          ) : (
            <p className="text-[14px] text-slate-300">Citra medis belum tersedia.</p>
          )}
        </div>

        {images.length > 1 ? (
          <div className="flex items-center justify-between gap-2">
            <AppButton
              variant="secondary"
              size="md"
              disabled={safeIndex <= 0}
              leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              onClick={() => goTo(Math.max(0, safeIndex - 1))}
            >
              Sebelumnya
            </AppButton>
            <span className="text-[13px] font-semibold text-text-secondary tabular-nums">
              {safeIndex + 1} / {images.length}
            </span>
            <AppButton
              variant="secondary"
              size="md"
              disabled={safeIndex >= images.length - 1}
              onClick={() => goTo(Math.min(images.length - 1, safeIndex + 1))}
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </AppButton>
          </div>
        ) : null}
      </div>
    </ModalDialog>
  );
}
