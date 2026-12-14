import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BedDouble,
  CalendarCheck2,
  CalendarPlus,
  Clock,
  FileHeart,
  PhoneCall,
  Receipt,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { Card } from '@/components/ui/Primitives';
import { HomeActiveAgendaWidget } from '@/components/home/HomeActiveAgendaWidget';
import { HeroDoctorSearchBar } from '@/components/home/HeroDoctorSearchBar';

const SERVICES = [
  {
    href: '/daftar-periksa',
    title: 'Daftar Periksa',
    description: 'Daftar rawat jalan pasien Umum maupun BPJS Kesehatan tanpa antre di loket.',
    cta: 'Mulai daftar',
    Icon: CalendarPlus,
  },
  {
    href: '/jadwal-dokter',
    title: 'Jadwal Praktik Dokter',
    description: 'Telusuri jadwal dokter per poliklinik atau nama spesialis beserta ketersediaan kuota terkini.',
    cta: 'Lihat jadwal',
    Icon: Stethoscope,
  },
  {
    href: '/ketersediaan-bed',
    title: 'Ketersediaan Tempat Tidur',
    description: 'Pantau kapasitas ruang rawat inap per kelas perawatan dan fasilitas kamar.',
    cta: 'Cek kapasitas',
    Icon: BedDouble,
  },
  {
    href: '/agenda',
    title: 'Agenda & Tiket Digital',
    description: 'Lihat jadwal kontrol poliklinik, cetak tiket PDF, atau ubah jadwal kunjungan.',
    cta: 'Buka agenda',
    Icon: CalendarCheck2,
  },
  {
    href: '/tagihan',
    title: 'Tagihan & Pembayaran',
    description: 'Pantau rincian tagihan, bayar lewat QRIS atau Virtual Account, dan cetak bukti lunas.',
    cta: 'Lihat tagihan',
    Icon: Receipt,
  },
  {
    href: '/rekam-medis',
    title: 'Rekam Medis & Hasil',
    description: 'Akses riwayat kunjungan, resep obat, hasil laboratorium, serta citra radiologi.',
    cta: 'Buka rekam medis',
    Icon: FileHeart,
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Pilih Pasien & Penjamin',
    desc: 'Tautkan No. RM RSA UGM Anda dan pilih penjamin Umum atau rujukan BPJS Kesehatan.',
  },
  {
    step: '02',
    title: 'Tentukan Dokter & Tanggal',
    desc: 'Lihat jadwal dokter dan ketersediaan kuota langsung dari jadwal resmi rumah sakit.',
  },
  {
    step: '03',
    title: 'Terima Tiket Antrean Digital',
    desc: 'Nomor antrean dan kode booking langsung terbit, siap dicetak atau disimpan di Agenda.',
  },
] as const;

export default function HomePage() {
  return (
    <div className="space-y-10">
      {/* 2-Column Web Hero Banner */}
      <section className="brand-gradient overflow-hidden rounded-3xl p-6 text-on-brand shadow-md md:p-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-[12px] font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Portal Resmi Layanan Pasien · RSA UGM</span>
            </span>

            <h1 className="text-[28px] leading-[36px] font-bold md:text-[38px] md:leading-[46px]">
              Layanan Pasien Terpadu RSA UGM
            </h1>

            <p className="max-w-2xl text-[16px] leading-6 text-white/90">
              Cari dokter spesialis, pantau ketersediaan kamar rawat inap, dan daftar periksa rawat jalan Umum maupun BPJS Kesehatan kapan saja tanpa perlu antre di loket.
            </p>

            {/* Inline Web Doctor Search Bar */}
            <div className="max-w-xl pt-1">
              <HeroDoctorSearchBar />
            </div>
          </div>

          {/* Right Quick Action & Hospital Summary Card */}
          <div className="lg:col-span-5">
            <div className="space-y-4 rounded-2xl border border-white/20 bg-white/10 p-6 backdrop-blur-sm">
              <p className="text-[14px] font-bold uppercase tracking-wide text-white/90">
                Akses Cepat Pasien
              </p>

              <Link
                href="/daftar-periksa"
                className="flex min-h-[54px] w-full items-center justify-between rounded-xl bg-white px-5 text-[15px] font-bold text-[#005EB5] shadow-sm transition-opacity hover:opacity-95"
              >
                <span className="inline-flex items-center gap-2.5">
                  <CalendarPlus className="h-5 w-5" aria-hidden="true" />
                  <span>Daftar Periksa Sekarang</span>
                </span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>

              <div className="grid grid-cols-2 gap-3 pt-1 text-[13px]">
                <div className="rounded-xl bg-white/10 p-3.5">
                  <p className="text-white/75">Penjaminan</p>
                  <p className="mt-0.5 font-bold">Umum &amp; BPJS Kesehatan</p>
                </div>
                <div className="rounded-xl bg-white/10 p-3.5">
                  <p className="text-white/75">Antrean</p>
                  <p className="mt-0.5 font-bold">Terhubung Resmi RSA UGM</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Appointment Widget (visible automatically when signed in) */}
      <HomeActiveAgendaWidget />

      {/* 4-Column Desktop Web Service Grid */}
      <section aria-labelledby="layanan-utama-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="layanan-utama-heading" className="text-[22px] leading-7 font-bold text-text-primary">
              Layanan Pasien Online
            </h2>
            <p className="text-[14px] text-text-secondary">
              Pilih layanan yang Anda butuhkan — tersedia untuk akses publik maupun akun pasien terdaftar.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map(({ href, title, description, cta, Icon }) => (
            <Link key={href} href={href} className="group block">
              <Card className="flex h-full flex-col justify-between gap-5 p-5 transition-all group-hover:-translate-y-0.5 group-hover:border-primary group-hover:shadow-md">
                <div className="space-y-3.5">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-primary"
                    aria-hidden="true"
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[17px] leading-6 font-bold text-text-primary">{title}</h3>
                    <p className="text-[13px] leading-5 text-text-secondary">{description}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary">
                  <span>{cta}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* 3-Column Horizontal How-It-Works Strip + 2-Column Info & IGD */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="space-y-5 p-6 lg:col-span-8">
          <h2 className="text-[18px] leading-6 font-bold text-text-primary">
            Alur Daftar Periksa Online
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="space-y-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container text-[13px] font-bold text-on-primary-container tabular-nums">
                  {item.step}
                </span>
                <h3 className="text-[15px] font-bold text-text-primary">{item.title}</h3>
                <p className="text-[13px] leading-5 text-text-secondary">{item.desc}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-4 border-danger-outline bg-danger-bg p-6 text-danger-text lg:col-span-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>Layanan Gawat Darurat 24 Jam</span>
            </div>
            <h2 className="text-[18px] leading-6 font-bold">
              Instalasi Gawat Darurat (IGD)
            </h2>
            <p className="text-[13px] leading-5 text-current/90">
              Untuk kondisi gawat darurat medis, segera datang ke IGD RSA UGM tanpa perlu mendaftar online.
            </p>
          </div>
          <a
            href="tel:02744530303"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-danger-text px-4 text-[14px] font-bold text-white tabular-nums hover:opacity-95"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>Hubungi IGD (0274)&nbsp;4530303</span>
          </a>
        </Card>
      </section>
    </div>
  );
}
