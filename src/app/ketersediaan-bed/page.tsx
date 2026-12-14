import type { Metadata } from 'next';
import React from 'react';
import { BedAvailabilityClient } from '@/components/bed/BedAvailabilityClient';
import { serverPublicFetch } from '@/lib/bff/upstream';
import type { BedClassSummary } from '@/lib/api/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Ketersediaan Tempat Tidur (Bed)',
  description:
    'Pantau informasi ketersediaan kamar dan kapasitas tempat tidur rawat inap Rumah Sakit Akademik UGM terkini.',
};

export default async function KetersediaanBedPage() {
  const summaryRes = await serverPublicFetch<BedClassSummary[]>('/bed_availability');

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-[24px] leading-8 font-bold text-text-primary">
          Ketersediaan Tempat Tidur
        </h1>
        <p className="text-[14px] leading-5 text-text-secondary">
          Pilih kelas perawatan untuk melihat rincian ketersediaan tempat tidur per bangsal dan fasilitas kamar.
        </p>
      </div>

      <BedAvailabilityClient initialSummary={summaryRes.data ?? []} />
    </div>
  );
}
