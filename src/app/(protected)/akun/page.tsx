'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import { LogOut, Monitor, Moon, Sun, UserPlus, Users } from 'lucide-react';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { LinkExistingPatientDialog } from '@/components/patient/LinkExistingPatientDialog';
import { bffFetch } from '@/lib/api/client';
import type { LinkedPatient } from '@/lib/api/types';
import { useSession } from '@/lib/hooks/useSession';
import { maskEmail, maskPhone, maskRm } from '@/lib/utils/mask';
import { clearPinVerification } from '@/lib/utils/pinStepUp';
import { useToast } from '@/components/providers/Providers';

export default function AkunPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const { data: session, isLoading: sessionLoading } = useSession();

  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const patientsQuery = useQuery<LinkedPatient[]>({
    queryKey: ['patients', 'linked'],
    queryFn: () => bffFetch<LinkedPatient[]>('/patient/linked'),
  });

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await bffFetch('/auth/logout', { method: 'POST', unwrap: false });
      clearPinVerification();
      qc.clear();
      showToast('Anda telah keluar dari akun.', 'info');
      router.replace('/');
    } finally {
      setLoggingOut(false);
      setLogoutDialogOpen(false);
    }
  };

  const user = session?.user;
  const patients = patientsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-8 font-bold text-text-primary">Akun &amp; Pasien Keluarga</h1>
          <p className="text-[14px] text-text-secondary">
            Kelola profil pemilik akun, daftar nomor rekam medis keluarga, dan preferensi tampilan web.
          </p>
        </div>
        <AppButton
          variant="tonal"
          size="md"
          leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setLinkDialogOpen(true)}
        >
          Tautkan No. RM
        </AppButton>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column: Account Profile, Theme & Sign Out */}
        <div className="space-y-4 lg:col-span-4">
          <Card elevation="e1" className="space-y-3 p-5">
        {sessionLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-text-secondary">Pemilik Akun</p>
              <p className="text-[20px] leading-7 font-bold text-text-primary break-words">
                {user?.name || 'Pengguna RSA Online'}
              </p>
              <p className="mt-0.5 text-[13px] text-text-secondary tabular-nums">
                {maskPhone(user?.phone)}
                {user?.email ? ` · ${maskEmail(user.email)}` : ''}
              </p>
            </div>
            <StatusChip tone="success">Aktif</StatusChip>
          </div>
        )}
          </Card>

          {/* Tri-state Theme Preference */}
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Moon className="h-5 w-5 text-primary" aria-hidden="true" />
              ) : theme === 'light' ? (
                <Sun className="h-5 w-5 text-primary" aria-hidden="true" />
              ) : (
                <Monitor className="h-5 w-5 text-primary" aria-hidden="true" />
              )}
              <h2 className="text-[16px] leading-6 font-semibold text-text-primary">Tema tampilan</h2>
            </div>
            <SegmentedControl<'system' | 'light' | 'dark'>
              ariaLabel="Pilih mode tema tampilan"
              options={[
                { value: 'system', label: 'Sistem' },
                { value: 'light', label: 'Terang' },
                { value: 'dark', label: 'Gelap' },
              ]}
              value={(theme as 'system' | 'light' | 'dark') || 'system'}
              onChange={(val) => setTheme(val)}
            />
          </Card>

          <Card>
            <AppButton
              variant="danger"
              fullWidth
              leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setLogoutDialogOpen(true)}
            >
              Keluar dari Akun
            </AppButton>
          </Card>
        </div>

        {/* Right Column: Linked Patients Grid */}
        <section
          className="space-y-3 lg:col-span-8"
          aria-labelledby="linked-patients-heading"
        >
        <div className="flex items-center justify-between">
          <h2 id="linked-patients-heading" className="text-[17px] leading-6 font-semibold text-text-primary">
            Pasien tertaut ({patients.length})
          </h2>
        </div>

        {patientsQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : patientsQuery.isError ? (
          <InlineError
            title="Daftar pasien belum bisa dimuat"
            onRetry={() => patientsQuery.refetch()}
          />
        ) : patients.length === 0 ? (
          <EmptyState
            icon={<Users className="h-8 w-8" />}
            title="Belum ada pasien tertaut"
            description="Tautkan Nomor Rekam Medis (No. RM) RSA UGM Anda atau anggota keluarga untuk mulai menggunakan layanan Daftar Periksa."
            action={
              <AppButton onClick={() => setLinkDialogOpen(true)}>
                Tautkan Rekam Medis
              </AppButton>
            }
          />
        ) : (
          <ul role="list" className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {patients.map((p) => {
              const displayName = p.name || p.person_nm || 'Pasien';
              const rm = p.rm_number || p.mrn || p.no_rm;
              const isSelf = Boolean(p.isSelf || p.is_self);
              return (
                <li key={String(p.id)}>
                  <Card className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isSelf ? <StatusChip tone="info">Utama</StatusChip> : null}
                        {p.civitasLabel ? (
                          <StatusChip tone="success">{p.civitasLabel}</StatusChip>
                        ) : null}
                        {p.isPending ? (
                          <StatusChip tone="warning">Menunggu verifikasi</StatusChip>
                        ) : null}
                      </div>
                      <p className="text-[16px] leading-6 font-bold text-text-primary break-words">
                        {displayName}
                      </p>
                      <p className="text-[13px] text-text-secondary tabular-nums">
                        No. RM: {p.isPending ? 'Diterbitkan saat verifikasi' : maskRm(rm)}
                      </p>
                    </div>
                    <AppButton
                      variant="secondary"
                      size="md"
                      onClick={() =>
                        router.push(`/daftar-periksa?patientId=${encodeURIComponent(String(p.id))}`)
                      }
                    >
                      Daftar Periksa
                    </AppButton>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
        </section>
      </div>

      <LinkExistingPatientDialog
        open={linkDialogOpen}
        onClose={() => setLinkDialogOpen(false)}
      />

      <ModalDialog
        open={logoutDialogOpen}
        onClose={() => setLogoutDialogOpen(false)}
        title="Keluar dari akun?"
        description="Anda perlu memasukkan PIN kembali saat ingin mengakses Agenda atau Daftar Periksa."
      >
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row">
          <AppButton
            variant="secondary"
            fullWidth
            autoFocus
            onClick={() => setLogoutDialogOpen(false)}
          >
            Batal
          </AppButton>
          <AppButton variant="danger" fullWidth loading={loggingOut} onClick={handleLogout}>
            Ya, Keluar
          </AppButton>
        </div>
      </ModalDialog>
    </div>
  );
}
