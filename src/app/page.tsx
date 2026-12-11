import React from 'react';
import Link from 'next/link';
import {
  BedDouble,
  CalendarCheck2,
  CalendarPlus,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { AlertBanner, Card } from '@/components/ui/Primitives';
import { HomeActiveAgendaWidget } from '@/components/home/HomeActiveAgendaWidget';

const QUICK_MENUS = [
  {
    href: '/daftar-periksa',
    title: 'Daftar Periksa',
    description: 'Pendaftaran rawat jalan Umum & BPJS Kesehatan',
    Icon: CalendarPlus,
  },
  {
    href: '/jadwal-dokter',
    title: 'Jadwal Dokter',
    description: 'Cari jadwal praktik per poliklinik atau dokter',
    Icon: Stethoscope,
  },
  {
    href: '/ketersediaan-bed',
    title: 'Ketersediaan Bed',
    description: 'Kapasitas ruang rawat inap secara real-time',
    Icon: BedDouble,
  },
  {
    href: '/agenda',
    title: 'Agenda & Tiket',
    description: 'Lihat nomor antrean, cetak tiket, atau ubah jadwal',
    Icon: CalendarCheck2,
  },
] as const;

export default function HomePage() {
  return (
    <div className="space-y-6">
      {/* Brand Hero Banner (BRImo-inspired calm blue gradient from design-system.md) */}
      <section className="brand-gradient rounded-3xl p-6 text-on-brand shadow-md md:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold text-on-brand">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rumah Sakit Akademik Universitas Gadjah Mada</span>
            </span>
            <h1 className="text-[24px] leading-8 font-bold md:text-[30px] md:leading-9">
              Layanan pasien terpadu dalam satu pintu
            </h1>
            <p className="text-[15px] leading-[22px] text-white/90">
              Cek jadwal praktik dokter, pantau ketersediaan kamar rawat inap, dan daftar periksa poliklinik Umum maupun BPJS Kesehatan dari browser Anda.
            </p>
          </div>

          <div className="shrink-0">
            <Link
              href="/daftar-periksa"
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-white px-6 text-[15px] font-bold text-[#005EB5] shadow-sm transition-opacity hover:opacity-95 md:w-auto"
            >
              <CalendarPlus className="h-5 w-5" aria-hidden="true" />
              <span>Daftar Periksa</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Active Upcoming Appointment (rendered dynamically when signed in) */}
      <HomeActiveAgendaWidget />

      {/* 1-Stop Service Quick Tiles */}
      <section aria-labelledby="layanan-utama-heading" className="space-y-3">
        <h2 id="layanan-utama-heading" className="text-[17px] leading-6 font-semibold text-text-primary">
          Layanan utama
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_MENUS.map(({ href, title, description, Icon }) => (
            <Link key={href} href={href} className="group block">
              <Card className="flex h-full items-start gap-3.5 p-4 transition-colors group-hover:border-primary group-hover:bg-surface-muted/60">
                <div
                  className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary"
                  aria-hidden="true"
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[16px] leading-6 font-bold text-text-primary">{title}</p>
                  <p className="text-[13px] leading-[18px] text-text-secondary">{description}</p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* Calm Emergency IGD Notice (design-system.md: red reserved strictly for emergency/error) */}
      <AlertBanner
        tone="danger"
        title="Kondisi Gawat Darurat (IGD 24 Jam)"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Untuk kondisi darurat medis, segera menuju Instalasi Gawat Darurat RSA UGM tanpa perlu melakukan pendaftaran online.
          </span>
          <a
            href="tel:02744530303"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-danger-text px-3 py-1.5 text-[13px] font-semibold text-white tabular-nums"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>(0274)&nbsp;4530303</span>
          </a>
        </div>
      </AlertBanner>
    </div>
  );
}
