import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { DoctorDirectoryClient } from '@/components/schedule/DoctorDirectoryClient';
import { serverPublicFetch } from '@/lib/bff/upstream';
import type { DoctorMenu, Organization, ScheduleRangeResponse } from '@/lib/api/types';

export const metadata: Metadata = {
  title: 'Jadwal Praktik Dokter',
  description:
    'Cari jadwal praktik dokter spesialis dan poliklinik rawat jalan Rumah Sakit Akademik UGM beserta ketersediaan kuota pendaftaran.',
};

export default async function JadwalDokterPage() {
  const [clinicsRes, doctorsRes, weekRes] = await Promise.all([
    serverPublicFetch<Organization[]>('/clinics', { revalidateSeconds: 300 }),
    serverPublicFetch<DoctorMenu[]>('/doctors', { revalidateSeconds: 300 }),
    serverPublicFetch<ScheduleRangeResponse>('/schedules/weeks/1', { revalidateSeconds: 60 }),
  ]);

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-[24px] leading-8 font-bold text-text-primary">
          Jadwal Praktik Dokter
        </h1>
        <p className="text-[14px] leading-5 text-text-secondary">
          Pilih poliklinik atau cari nama dokter untuk melihat jadwal praktik dan langsung mendaftar periksa.
        </p>
      </div>

      <Suspense>
        <DoctorDirectoryClient
          initialClinics={clinicsRes.data ?? []}
          initialDoctors={doctorsRes.data ?? []}
          initialWeek={weekRes.data}
        />
      </Suspense>
    </div>
  );
}
