'use client';

import React, { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Building2, Calendar, Search, Stethoscope, UserRound } from 'lucide-react';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
} from '@/components/ui/Primitives';
import { SelectSheet } from '@/components/ui/SelectSheet';
import { DateStrip } from '@/components/ui/DateStrip';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { ScheduleCardItem } from './ScheduleCardItem';
import { bffFetch } from '@/lib/api/client';
import type {
  ClinicSchedule,
  DoctorMenu,
  DoctorScheduleDetail,
  Organization,
  ScheduleRangeResponse,
} from '@/lib/api/types';
import { formatCardDate, formatTimeRange } from '@/lib/utils/format';

export function DoctorDirectoryClient({
  initialClinics,
  initialDoctors,
  initialWeek,
}: {
  initialClinics: Organization[];
  initialDoctors: DoctorMenu[];
  initialWeek: ScheduleRangeResponse | null;
}) {
  const router = useRouter();
  const searchInputId = useId();

  const [mode, setMode] = useState<'poli' | 'dokter'>('poli');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [week, setWeek] = useState(1);
  const [dateIndex, setDateIndex] = useState(0);
  const [doctorKeyword, setDoctorKeyword] = useState('');
  const [activeDoctor, setActiveDoctor] = useState<DoctorMenu | null>(null);

  const clinicsQuery = useQuery<Organization[]>({
    queryKey: ['clinics'],
    queryFn: () => bffFetch<Organization[]>('/clinics'),
    initialData: initialClinics.length > 0 ? initialClinics : undefined,
  });

  const weekQuery = useQuery<ScheduleRangeResponse>({
    queryKey: ['schedules', 'week', week],
    queryFn: () => bffFetch<ScheduleRangeResponse>(`/schedules/weeks/${week}`),
    initialData: week === 1 && initialWeek ? initialWeek : undefined,
  });

  const days = weekQuery.data?.schedule ?? [];
  const selectedDay = days[Math.min(dateIndex, Math.max(days.length - 1, 0))];

  const clinicSchedulesQuery = useQuery<ClinicSchedule[]>({
    queryKey: ['schedules', 'clinic', selectedOrgId, selectedDay?.date],
    queryFn: () =>
      bffFetch<ClinicSchedule[]>('/schedules', {
        params: {
          org_id: Number(selectedOrgId),
          schedule_date: selectedDay?.date || '',
        },
      }),
    enabled: mode === 'poli' && Boolean(selectedOrgId) && Boolean(selectedDay?.date),
  });

  const doctorsQuery = useQuery<DoctorMenu[]>({
    queryKey: ['doctors'],
    queryFn: () => bffFetch<DoctorMenu[]>('/doctors'),
    initialData: initialDoctors.length > 0 ? initialDoctors : undefined,
  });

  const doctorSchedulesQuery = useQuery<DoctorScheduleDetail[]>({
    queryKey: ['doctors', activeDoctor?.dr_user_id, 'schedules'],
    queryFn: () =>
      bffFetch<DoctorScheduleDetail[]>(`/doctors/${activeDoctor!.dr_user_id}/schedules`),
    enabled: Boolean(activeDoctor),
  });

  const clinicOptions = useMemo(
    () =>
      (clinicsQuery.data ?? []).map((c) => ({
        value: String(c.org_id),
        label: c.org_nm,
      })),
    [clinicsQuery.data],
  );

  const filteredDoctors = useMemo(() => {
    const list = doctorsQuery.data ?? [];
    const q = doctorKeyword.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.dr_nm.toLowerCase().includes(q) ||
        (d.profession_nm && d.profession_nm.toLowerCase().includes(q)) ||
        (d.polyclinics && d.polyclinics.toLowerCase().includes(q)),
    );
  }, [doctorKeyword, doctorsQuery.data]);

  const handleBookFromSchedule = (schedule: ClinicSchedule) => {
    const scheduleDate = schedule.schedule_date || selectedDay?.date || '';
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        'rsa_preset_schedule',
        JSON.stringify({
          schedule: { ...schedule, org_id: Number(selectedOrgId) || schedule.org_id },
          selectedDate: scheduleDate,
        }),
      );
    }
    router.push(`/daftar-periksa?preset=true&date=${encodeURIComponent(scheduleDate)}`);
  };

  return (
    <div className="space-y-5">
      <SegmentedControl<'poli' | 'dokter'>
        ariaLabel="Mode pencarian jadwal dokter"
        options={[
          { value: 'poli', label: 'Per Poliklinik' },
          { value: 'dokter', label: 'Per Dokter' },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === 'poli' ? (
        <div className="space-y-4">
          <SelectSheet
            label="Poliklinik tujuan"
            placeholder="Pilih poliklinik untuk melihat jadwal dokter"
            sheetTitle="Pilih Poliklinik"
            searchPlaceholder="Cari nama poliklinik..."
            options={clinicOptions}
            value={selectedOrgId}
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            onChange={(opt) => {
              setSelectedOrgId(opt.value);
            }}
          />

          {days.length > 0 ? (
            <DateStrip
              days={days}
              selectedIndex={Math.min(dateIndex, Math.max(days.length - 1, 0))}
              onSelectIndex={setDateIndex}
              canPrevWeek={Boolean(weekQuery.data?.previous && week > 1)}
              canNextWeek={Boolean(weekQuery.data?.next)}
              onPrevWeek={() => {
                setWeek((w) => Math.max(1, w - 1));
                setDateIndex(0);
              }}
              onNextWeek={() => {
                setWeek((w) => w + 1);
                setDateIndex(0);
              }}
              loading={weekQuery.isFetching}
            />
          ) : null}

          {!selectedOrgId ? (
            <EmptyState
              icon={<Stethoscope className="h-8 w-8" />}
              title="Pilih poliklinik terlebih dahulu"
              description="Gunakan pemilih poliklinik di atas untuk menampilkan dokter yang berpraktik beserta ketersediaan kuotanya."
            />
          ) : clinicSchedulesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : clinicSchedulesQuery.isError ? (
            <InlineError
              title="Jadwal dokter belum bisa dimuat"
              onRetry={() => clinicSchedulesQuery.refetch()}
            />
          ) : (clinicSchedulesQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-8 w-8" />}
              title="Tidak ada jadwal praktik"
              description={`Belum ada jadwal dokter pada ${formatCardDate(selectedDay?.date)}. Silakan pilih tanggal lain di atas.`}
            />
          ) : (
            <ul role="list" className="space-y-3">
              {(clinicSchedulesQuery.data ?? []).map((item) => (
                <li key={item.schedule_id}>
                  <ScheduleCardItem
                    schedule={item}
                    ctaLabel="Daftar Periksa"
                    onSelect={handleBookFromSchedule}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <search>
            <label htmlFor={searchInputId} className="visually-hidden">
              Cari nama dokter atau spesialisasi
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                aria-hidden="true"
              />
              <input
                id={searchInputId}
                type="search"
                value={doctorKeyword}
                onChange={(e) => setDoctorKeyword(e.target.value)}
                placeholder="Cari nama dokter, spesialis, atau poliklinik..."
                autoComplete="off"
                className="min-h-[52px] w-full rounded-2xl border border-border-strong bg-surface pl-10 pr-4 text-[16px] text-text-primary placeholder:text-text-tertiary"
              />
            </div>
          </search>

          {doctorsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : doctorsQuery.isError ? (
            <InlineError
              title="Direktori dokter belum bisa dimuat"
              onRetry={() => doctorsQuery.refetch()}
            />
          ) : filteredDoctors.length === 0 ? (
            <EmptyState
              icon={<UserRound className="h-8 w-8" />}
              title="Dokter tidak ditemukan"
              description="Coba kata kunci nama dokter atau bidang spesialisasi lainnya."
            />
          ) : (
            <ul role="list" className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredDoctors.map((doc) => (
                <li key={doc.dr_user_id}>
                  <Card className="flex h-full items-center justify-between gap-3 p-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary"
                        aria-hidden="true"
                      >
                        <UserRound className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-3 text-[15px] leading-[22px] font-bold text-text-primary break-words">
                          {doc.dr_nm}
                        </h3>
                        <p className="line-clamp-2 text-[13px] leading-[18px] text-text-secondary">
                          {doc.profession_nm}
                        </p>
                        {doc.polyclinics ? (
                          <p className="mt-0.5 line-clamp-1 text-[12px] text-text-tertiary">
                            {doc.polyclinics}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <AppButton
                      variant="tonal"
                      size="md"
                      onClick={() => setActiveDoctor(doc)}
                    >
                      Jadwal
                    </AppButton>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Per-Doctor Schedule Modal */}
      <ModalDialog
        open={Boolean(activeDoctor)}
        onClose={() => setActiveDoctor(null)}
        title={activeDoctor?.dr_nm || 'Jadwal Dokter'}
        description={activeDoctor?.profession_nm}
        maxWidthClass="md:max-w-xl"
      >
        <div className="space-y-3">
          {doctorSchedulesQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : doctorSchedulesQuery.isError ? (
            <InlineError
              title="Jadwal praktik dokter belum bisa dimuat"
              onRetry={() => doctorSchedulesQuery.refetch()}
            />
          ) : (doctorSchedulesQuery.data ?? []).length === 0 ? (
            <p className="py-6 text-center text-[14px] text-text-secondary">
              Belum ada jadwal praktik aktif yang tersedia untuk dokter ini dalam waktu dekat.
            </p>
          ) : (
            <ul role="list" className="space-y-2.5">
              {(doctorSchedulesQuery.data ?? []).map((slot, idx) => (
                <li key={`${slot.schedule_date}-${slot.start_time}-${idx}`}>
                  <Card className="flex flex-wrap items-center justify-between gap-3 bg-surface-muted p-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-text-primary">
                        {formatCardDate(slot.schedule_date)}
                      </p>
                      <p className="text-[13px] text-text-secondary tabular-nums">
                        {formatTimeRange(slot.start_time, slot.stop_time)} · {slot.location_nm}
                      </p>
                    </div>
                    {slot.schedule_id ? (
                      <AppButton
                        size="md"
                        onClick={() => {
                          setActiveDoctor(null);
                          handleBookFromSchedule({
                            schedule_id: slot.schedule_id!,
                            location_id: '',
                            clinic_nm: slot.location_nm,
                            dr_nm: slot.dr_nm,
                            dr_user_id: slot.dr_user_id,
                            profession_nm: slot.profession_nm,
                            is_available: slot.is_available !== false,
                            start_time: slot.start_time,
                            stop_time: slot.stop_time,
                            label: '',
                            schedule_date: slot.schedule_date,
                          });
                        }}
                      >
                        Daftar Periksa
                      </AppButton>
                    ) : null}
                  </Card>
                </li>
              ))}
            </ul>
          )}

          <div className="pt-2">
            <AppButton
              variant="secondary"
              fullWidth
              onClick={() => {
                setActiveDoctor(null);
                router.push('/daftar-periksa');
              }}
            >
              Mulai Daftar Periksa
            </AppButton>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
