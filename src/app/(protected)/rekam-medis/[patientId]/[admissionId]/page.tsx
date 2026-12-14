'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { VisitDetailPanel } from '@/components/medical-record/VisitDetailPanel';

export default function VisitDetailMobilePage() {
  const params = useParams<{ patientId: string; admissionId: string }>();
  const patientId = decodeURIComponent(params.patientId || '');
  const admissionId = decodeURIComponent(params.admissionId || '');

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/rekam-medis"
        className="no-print inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Kembali ke Rekam Medis</span>
      </Link>

      <VisitDetailPanel patientId={patientId} admissionId={admissionId} />
    </div>
  );
}
