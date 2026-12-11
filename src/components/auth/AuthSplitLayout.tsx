'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarCheck2, ShieldCheck, Stethoscope } from 'lucide-react';

/**
 * Desktop 50/50 Split-Screen Authentication Layout (Web-native Healthcare Portal Pattern):
 * - Left column: centered, calm form with direct back link to Public Home.
 * - Right column (lg+): RSA UGM brand panel explaining 1-Stop Service benefits.
 */
export function AuthSplitLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-12">
      {/* Left Form Column */}
      <div className="flex flex-col justify-between bg-bg px-6 py-6 sm:px-10 lg:col-span-6 xl:col-span-5">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-text-primary">
            <span className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-[13px] font-bold text-on-brand">
              RSA
            </span>
            <span className="text-[15px] font-bold">RSA UGM Online</span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-semibold text-text-secondary hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Beranda</span>
          </Link>
        </div>

        <div className="mx-auto my-8 w-full max-w-md">{children}</div>

        <p className="text-center text-[12px] text-text-tertiary">
          Rumah Sakit Akademik Universitas Gadjah Mada · Terlindungi enkripsi sesi `HttpOnly`
        </p>
      </div>

      {/* Right Brand Showcase Column (Desktop Only) */}
      <div className="brand-gradient hidden flex-col justify-between p-12 text-on-brand lg:col-span-6 lg:flex xl:col-span-7">
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-[12px] font-semibold">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Portal Pasien Resmi RSA UGM</span>
        </div>

        <div className="max-w-lg space-y-6">
          <h2 className="text-[32px] leading-[40px] font-bold">
            Satu akun untuk seluruh layanan kesehatan Anda &amp; keluarga.
          </h2>
          <p className="text-[16px] leading-6 text-white/85">
            Daftar periksa rawat jalan Umum maupun BPJS Kesehatan, pantau jadwal kontrol poliklinik, dan cetak tiket antrean langsung dari browser Anda.
          </p>

          <ul role="list" className="space-y-4 pt-2">
            {[
              {
                Icon: CalendarCheck2,
                title: 'Pendaftaran Umum & BPJS Terintegrasi',
                desc: 'Validasi rujukan V-Claim otomatis dan nomor antrean poliklinik langsung terbit.',
              },
              {
                Icon: Stethoscope,
                title: 'Sinkron dengan Aplikasi Mobile RSA Online',
                desc: 'Cukup gunakan akun & PIN yang sama — data keluarga dan agenda Anda selalu tersinkron.',
              },
              {
                Icon: ShieldCheck,
                title: 'Keamanan Data Medis Standar RS',
                desc: 'Sesi browser dijaga melalui server-side HttpOnly cookie tanpa mengekspos token.',
              },
            ].map(({ Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[15px] font-bold">{title}</p>
                  <p className="text-[13px] leading-5 text-white/80">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[13px] text-white/75 tabular-nums">
          IGD 24 Jam RSA UGM: (0274)&nbsp;4530303 · Jl. Kabupaten (Lingkar Utara), Sleman, DIY
        </p>
      </div>
    </div>
  );
}
