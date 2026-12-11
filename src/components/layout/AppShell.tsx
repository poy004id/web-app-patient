'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import {
  BedDouble,
  CalendarCheck2,
  CalendarPlus,
  Home,
  Moon,
  Stethoscope,
  Sun,
  UserRound,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSession } from '@/lib/hooks/useSession';

const NAV_ITEMS = [
  { href: '/', label: 'Beranda', Icon: Home },
  { href: '/jadwal-dokter', label: 'Jadwal Dokter', Icon: Stethoscope },
  { href: '/ketersediaan-bed', label: 'Ketersediaan Bed', Icon: BedDouble },
  { href: '/agenda', label: 'Agenda', Icon: CalendarCheck2 },
  { href: '/akun', label: 'Akun', Icon: UserRound },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { data: session } = useSession();

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text-primary">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-xl bg-primary px-4 py-2.5 text-[14px] font-semibold text-on-primary shadow-md"
      >
        Langsung ke konten utama
      </a>

      {/* Desktop & Mobile Sticky Header */}
      <header className="no-print sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
          <Link
            href="/"
            className="flex min-h-[48px] items-center gap-2.5 rounded-xl pr-2 font-bold text-text-primary"
          >
            <span className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-[14px] font-bold text-on-brand">
              RSA
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-bold">RSA UGM Online</span>
              <span className="block text-[12px] font-medium text-text-secondary">
                Layanan Pasien Terpadu
              </span>
            </span>
          </Link>

          {/* Primary Desktop Navigation */}
          <nav aria-label="Utama" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex min-h-[44px] items-center rounded-xl px-3.5 text-[14px] font-semibold transition-colors',
                    active
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
                  )}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Ganti mode tampilan terang atau gelap"
              className="flex h-12 w-12 items-center justify-center rounded-full text-text-secondary hover:bg-surface-muted hover:text-text-primary cursor-pointer"
            >
              <Sun className="hidden h-5 w-5 dark:block" aria-hidden="true" />
              <Moon className="block h-5 w-5 dark:hidden" aria-hidden="true" />
            </button>

            <Link
              href="/daftar-periksa"
              className="hidden min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-semibold text-on-primary hover:bg-primary-pressed sm:inline-flex"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Daftar Periksa</span>
            </Link>

            {!session?.authenticated ? (
              <Link
                href="/masuk"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-border-strong bg-surface px-3.5 text-[14px] font-semibold text-text-primary hover:bg-surface-muted"
              >
                Masuk
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content Landmark */}
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 md:pb-12">
        {children}
      </main>

      {/* Desktop Footer */}
      <footer className="no-print hidden border-t border-border bg-surface py-6 text-[13px] text-text-secondary md:block">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4">
          <p>Rumah Sakit Akademik Universitas Gadjah Mada — Jl. Kabupaten (Lingkar Utara), Kronggahan, Sleman, DIY</p>
          <p className="tabular-nums font-medium text-danger-text">IGD 24 Jam: (0274)&nbsp;4530303</p>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (design-system.md §7: 64px height + safe area, 12px caption) */}
      <nav
        aria-label="Bawah"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul role="list" className="grid h-16 grid-cols-5">
          {NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = isActive(href);
            const shortLabel =
              href === '/jadwal-dokter'
                ? 'Jadwal'
                : href === '/ketersediaan-bed'
                  ? 'Bed'
                  : label;
            return (
              <li key={href} className="flex">
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex w-full flex-col items-center justify-center gap-1 text-[12px] leading-4 font-medium transition-colors',
                    active ? 'text-primary font-semibold' : 'text-text-secondary',
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="truncate">{shortLabel}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
