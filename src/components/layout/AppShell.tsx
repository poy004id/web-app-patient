'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import {
  BedDouble,
  CalendarCheck2,
  CalendarPlus,
  FileText,
  Home,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  PhoneCall,
  Receipt,
  Stethoscope,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSession } from '@/lib/hooks/useSession';

const PUBLIC_NAV = [
  { href: '/', label: 'Beranda' },
  { href: '/jadwal-dokter', label: 'Jadwal Dokter' },
  { href: '/ketersediaan-bed', label: 'Ketersediaan Bed' },
  { href: '/agenda', label: 'Agenda Saya' },
] as const;

const PORTAL_NAV = [
  { href: '/daftar-periksa', label: 'Daftar Periksa', Icon: CalendarPlus, activeBadge: null },
  { href: '/agenda', label: 'Agenda & Tiket', Icon: CalendarCheck2, activeBadge: null },
  { href: '/akun', label: 'Akun & Keluarga', Icon: UserRound, activeBadge: null },
] as const;

const PORTAL_PUBLIC_SHORTCUTS = [
  { href: '/', label: 'Beranda Publik', Icon: Home },
  { href: '/jadwal-dokter', label: 'Jadwal Dokter', Icon: Stethoscope },
  { href: '/ketersediaan-bed', label: 'Ketersediaan Bed', Icon: BedDouble },
] as const;

const PORTAL_UPCOMING_NAV = [
  { label: 'Tagihan & Pembayaran', Icon: Receipt, phase: 'Fase 2' },
  { label: 'Rekam Medis & Lab', Icon: FileText, phase: 'Fase 2' },
  { label: 'Telemedicine Chat', Icon: MessageSquare, phase: 'Fase 3' },
] as const;

const AUTH_PREFIXES = ['/masuk', '/verifikasi-otp', '/daftar', '/lupa-pin'];
const PORTAL_PREFIXES = ['/daftar-periksa', '/agenda', '/akun'];

function isRouteGroup(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { data: session } = useSession();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const isAuthRoute =
    isRouteGroup(pathname, AUTH_PREFIXES) && !pathname.startsWith('/daftar-periksa');
  const isPortalRoute = isRouteGroup(pathname, PORTAL_PREFIXES);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');

  /* ── 1. AUTH SPLIT-SCREEN SHELL ─────────────────────────────────────────── */
  if (isAuthRoute) {
    return (
      <div className="min-h-dvh bg-bg text-text-primary">
        <a
          href="#main-content"
          className="visually-hidden fixed left-3 top-3 z-50 rounded-xl bg-primary px-4 py-2.5 text-[14px] font-semibold text-on-primary shadow-md"
        >
          Langsung ke konten utama
        </a>
        <main id="main-content">{children}</main>
      </div>
    );
  }

  /* ── 2. DESKTOP PATIENT PORTAL SHELL (Left Fixed Sidebar + Top Bar) ─────── */
  if (isPortalRoute) {
    const sidebarContent = (
      <div className="flex h-full flex-col justify-between">
        <div className="space-y-6">
          {/* Sidebar Brand */}
          <div className="flex items-center justify-between px-2">
            <Link href="/" className="flex items-center gap-2.5 font-bold text-text-primary">
              <span className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-[13px] font-bold text-on-brand">
                RSA
              </span>
              <span className="leading-tight">
                <span className="block text-[15px] font-bold">RSA UGM Online</span>
                <span className="block text-[11px] font-medium text-text-secondary">
                  Portal Pasien
                </span>
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Tutup menu navigasi"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-text-secondary hover:bg-surface-muted lg:hidden cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Primary Portal Nav */}
          <nav aria-label="Menu Portal Pasien" className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">
              Layanan Saya
            </p>
            {PORTAL_NAV.map(({ href, label, Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[14px] font-semibold transition-colors',
                    active
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Public Directories Shortcut */}
          <nav aria-label="Informasi Publik" className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">
              Direktori Publik
            </p>
            {PORTAL_PUBLIC_SHORTCUTS.map(({ href, label, Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileDrawerOpen(false)}
                  className={clsx(
                    'flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors',
                    active
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Roadmap Preview (1-Stop Service Phase 2-3) */}
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">
              Segera Hadir
            </p>
            {PORTAL_UPCOMING_NAV.map(({ label, Icon, phase }) => (
              <div
                key={label}
                aria-disabled="true"
                className="flex min-h-[40px] items-center justify-between gap-2 rounded-xl px-3 text-[13px] text-text-tertiary opacity-75"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </span>
                <span className="shrink-0 rounded-md bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium">
                  {phase}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Account Summary & IGD Info */}
        <div className="space-y-3 border-t border-border pt-4">
          {session?.user ? (
            <Link
              href="/akun"
              onClick={() => setMobileDrawerOpen(false)}
              className="flex items-center gap-3 rounded-xl bg-surface-muted p-2.5 hover:bg-border/50"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-on-primary">
                {(session.user.name || 'P').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-text-primary">
                  {session.user.name}
                </p>
                <p className="truncate text-[11px] text-text-secondary">Kelola akun & keluarga</p>
              </div>
            </Link>
          ) : null}

          <div className="rounded-xl border border-danger-outline bg-danger-bg px-3 py-2 text-[12px] text-danger-text">
            <p className="font-bold">IGD 24 Jam RSA UGM</p>
            <p className="tabular-nums">(0274)&nbsp;4530303</p>
          </div>
        </div>
      </div>
    );

    return (
      <div className="flex min-h-dvh bg-bg text-text-primary">
        <a
          href="#main-content"
          className="visually-hidden fixed left-3 top-3 z-50 rounded-xl bg-primary px-4 py-2.5 text-[14px] font-semibold text-on-primary shadow-md"
        >
          Langsung ke konten utama
        </a>

        {/* Fixed Desktop Left Sidebar */}
        <aside className="no-print hidden w-64 shrink-0 border-r border-border bg-surface p-4 lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto">
          {sidebarContent}
        </aside>

        {/* Mobile Slide-over Drawer */}
        {mobileDrawerOpen ? (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-surface p-4 shadow-2xl overflow-y-auto">
              {sidebarContent}
            </aside>
          </div>
        ) : null}

        {/* Right Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-surface/95 px-4 backdrop-blur-sm lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Buka menu navigasi"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-text-primary hover:bg-surface-muted lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-2 text-[14px] font-semibold text-text-secondary">
                <LayoutDashboard className="hidden h-4 w-4 text-primary sm:block" aria-hidden="true" />
                <span className="text-text-primary">
                  {pathname.startsWith('/daftar-periksa')
                    ? 'Daftar Periksa Rawat Jalan'
                    : pathname.startsWith('/agenda')
                      ? 'Agenda & Tiket Digital'
                      : 'Akun & Pasien Keluarga'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Ganti mode tampilan terang atau gelap"
                className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary hover:bg-surface-muted hover:text-text-primary cursor-pointer"
              >
                <Sun className="hidden h-5 w-5 dark:block" aria-hidden="true" />
                <Moon className="block h-5 w-5 dark:hidden" aria-hidden="true" />
              </button>

              {!pathname.startsWith('/daftar-periksa') ? (
                <Link
                  href="/daftar-periksa"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-semibold text-on-primary hover:bg-primary-pressed"
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Daftar Periksa</span>
                </Link>
              ) : null}
            </div>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    );
  }

  /* ── 3. FULL-WIDTH PUBLIC WEB PORTAL SHELL (Top Utility + Wide Navbar) ─── */
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text-primary">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-xl bg-primary px-4 py-2.5 text-[14px] font-semibold text-on-primary shadow-md"
      >
        Langsung ke konten utama
      </a>

      {/* Top Hospital Utility Strip (Desktop Web Standard) */}
      <div className="no-print hidden border-b border-border bg-brand-navy text-[12px] text-white/90 md:block">
        <div className="mx-auto flex h-9 max-w-7xl items-center justify-between px-6">
          <p>
            Rumah Sakit Akademik Universitas Gadjah Mada · Jl. Kabupaten (Lingkar Utara), Kronggahan, Sleman, DIY
          </p>
          <a
            href="tel:02744530303"
            className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline tabular-nums"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            <span>IGD 24 Jam: (0274)&nbsp;4530303</span>
          </a>
        </div>
      </div>

      {/* Main Public Navbar (max-w-7xl) */}
      <header className="no-print sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 lg:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-text-primary">
            <span className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-[13px] font-bold text-on-brand">
              RSA
            </span>
            <span className="leading-tight">
              <span className="block text-[16px] font-bold">RSA UGM Online</span>
              <span className="block text-[11px] font-medium text-text-secondary">
                1-Stop Service Pasien
              </span>
            </span>
          </Link>

          <nav aria-label="Utama" className="hidden items-center gap-1 md:flex">
            {PUBLIC_NAV.map(({ href, label }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex min-h-[42px] items-center rounded-xl px-4 text-[14px] font-semibold transition-colors',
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
              onClick={toggleTheme}
              aria-label="Ganti mode tampilan terang atau gelap"
              className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary hover:bg-surface-muted hover:text-text-primary cursor-pointer"
            >
              <Sun className="hidden h-5 w-5 dark:block" aria-hidden="true" />
              <Moon className="block h-5 w-5 dark:hidden" aria-hidden="true" />
            </button>

            <Link
              href="/daftar-periksa"
              className="hidden min-h-[42px] items-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-semibold text-on-primary hover:bg-primary-pressed sm:inline-flex"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Daftar Periksa</span>
            </Link>

            {session?.authenticated ? (
              <Link
                href="/akun"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-border-strong bg-surface px-3.5 text-[14px] font-semibold text-text-primary hover:bg-surface-muted"
              >
                <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <span className="max-w-[120px] truncate">{session.user?.name || 'Akun Saya'}</span>
              </Link>
            ) : (
              <Link
                href="/masuk"
                className="inline-flex min-h-[42px] items-center rounded-xl border border-border-strong bg-surface px-4 text-[14px] font-semibold text-text-primary hover:bg-surface-muted"
              >
                Masuk
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen((o) => !o)}
              aria-label="Menu navigasi"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-text-primary md:hidden cursor-pointer"
            >
              {mobileDrawerOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Nav (replaces mobile-app bottom tab bar on web) */}
        {mobileDrawerOpen ? (
          <nav
            aria-label="Menu Mobile"
            className="border-t border-border bg-surface px-4 py-3 md:hidden"
          >
            <ul role="list" className="space-y-1">
              {PUBLIC_NAV.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={clsx(
                      'flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-semibold',
                      isActive(href)
                        ? 'bg-primary-container text-on-primary-container'
                        : 'text-text-primary hover:bg-surface-muted',
                    )}
                  >
                    {label}
                  </Link>
                </li>
              ))}
              <li className="pt-2">
                <Link
                  href="/daftar-periksa"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[15px] font-semibold text-on-primary"
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Daftar Periksa</span>
                </Link>
              </li>
            </ul>
          </nav>
        ) : null}
      </header>

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 lg:px-6">
        {children}
      </main>

      {/* Multi-column Public Hospital Web Footer */}
      <footer className="no-print border-t border-border bg-surface py-10 text-[13px] text-text-secondary">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 md:grid-cols-3 lg:px-6">
          <div className="space-y-2">
            <p className="text-[15px] font-bold text-text-primary">RSA UGM Online</p>
            <p className="leading-5">
              Portal 1-Stop Service layanan pasien Rumah Sakit Akademik Universitas Gadjah Mada. Terintegrasi langsung dengan SIMRS dan V-Claim BPJS Kesehatan.
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-[14px] font-bold text-text-primary">Layanan Cepat</p>
            <ul role="list" className="space-y-1.5">
              <li><Link href="/daftar-periksa" className="hover:text-primary hover:underline">Daftar Periksa Rawat Jalan</Link></li>
              <li><Link href="/jadwal-dokter" className="hover:text-primary hover:underline">Direktori & Jadwal Dokter</Link></li>
              <li><Link href="/ketersediaan-bed" className="hover:text-primary hover:underline">Ketersediaan Tempat Tidur</Link></li>
              <li><Link href="/agenda" className="hover:text-primary hover:underline">Agenda & Tiket Digital</Link></li>
            </ul>
          </div>
          <div className="space-y-2">
            <p className="text-[14px] font-bold text-text-primary">Kontak & Darurat</p>
            <p>Jl. Kabupaten (Lingkar Utara), Kronggahan, Trihanggo, Gamping, Sleman, DIY 55291</p>
            <p className="font-semibold text-danger-text tabular-nums">
              IGD 24 Jam: (0274)&nbsp;4530303
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
