'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { DiagnosticDetailPanel } from '@/components/medical-record/DiagnosticDetailPanel';

export default function DiagnosticDetailMobilePage() {
  const params = useParams<{ orderId: string }>();
  const orderId = decodeURIComponent(params.orderId || '');

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/rekam-medis"
        className="no-print inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Kembali ke Hasil Pemeriksaan</span>
      </Link>

      <DiagnosticDetailPanel orderId={orderId} />
    </div>
  );
}
