'use client';

import React, { useId, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Building2, Calendar, Clock, Search, Stethoscope, UserRound } from 'lucide-react';
import {
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { DateStrip } from '@/components/ui/DateStrip';
import { SelectSheet } from '@/components/ui/SelectSheet';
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
  const searchParams = useSearchParams();
  const initialMode = searchParams.get('mode') === 'dokter' ? 'dokter' : 'poli';
  const initialQ = searchParams.get('q') || '';

  const poliSearchId = useId();
  const docSearchId = useId();

  const [mode, setMode] = useState<'poli' | 'dokter'>(initialMode);
  const [poliQueryText, setPoliQueryText] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(
    initialClinics[0] ? String(initialClinics[0].org_id) : null,
  );
  const [week, setWeek] = useState(1);
  const [dateIndex, setDateIndex] = useState(0);

  const [doctorKeyword, setDoctorKeyword] = useState(initialQ);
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

  const clinics = useMemo(() => clinicsQuery.data ?? [], [clinicsQuery.data]);
  const effectiveOrgId = selectedOrgId || (clinics[0] ? String(clinics[0].org_id) : null);
  const selectedClinic = clinics.find((c) => String(c.org_id) === effectiveOrgId) || null;

  const filteredClinics = useMemo(() => {
    const q = poliQueryText.trim().toLowerCase();
    if (!q) return clinics;
    return clinics.filter((c) => c.org_nm.toLowerCase().includes(q));
  }, [clinics, poliQueryText]);

  const clinicSchedulesQuery = useQuery<ClinicSchedule[]>({
    queryKey: ['schedules', 'clinic', effectiveOrgId, selectedDay?.date],
    queryFn: () =>
      bffFetch<ClinicSchedule[]>('/schedules', {
        params: {
          org_id: Number(effectiveOrgId),
          schedule_date: selectedDay?.date || '',
        },
      }),
    enabled: mode === 'poli' && Boolean(effectiveOrgId) && Boolean(selectedDay?.date),
  });

  const doctorsQuery = useQuery<DoctorMenu[]>({
    queryKey: ['doctors'],
    queryFn: () => bffFetch<DoctorMenu[]>('/doctors'),
    initialData: initialDoctors.length > 0 ? initialDoctors : undefined,
  });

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

  const effectiveDoctor = activeDoctor || filteredDoctors[0] || null;

  const doctorSchedulesQuery = useQuery<DoctorScheduleDetail[]>({
    queryKey: ['doctors', effectiveDoctor?.dr_user_id, 'schedules'],
    queryFn: () =>
      bffFetch<DoctorScheduleDetail[]>(`/doctors/${effectiveDoctor!.dr_user_id}/schedules`),
    enabled: mode === 'dokter' && Boolean(effectiveDoctor),
  });

  const handleBookFromSchedule = (schedule: ClinicSchedule) => {
    const scheduleDate = schedule.schedule_date || selectedDay?.date || '';
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        'rsa_preset_schedule',
        JSON.stringify({
          schedule: { ...schedule, org_id: Number(effectiveOrgId) || schedule.org_id },
          selectedDate: scheduleDate,
        }),
      );
    }
    router.push(`/daftar-periksa?preset=true&date=${encodeURIComponent(scheduleDate)}`);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* MOBILE COMPACT FILTER BAR (< lg: keeps DateStrip & schedules immediately above the fold) */}
      <div className="space-y-3 lg:hidden">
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
          <SelectSheet
            label="Poliklinik tujuan"
            placeholder="Pilih poliklinik"
            sheetTitle="Pilih Poliklinik"
            searchPlaceholder="Cari nama poliklinik..."
            options={clinics.map((c) => ({ value: String(c.org_id), label: c.org_nm }))}
            value={effectiveOrgId}
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            onChange={(opt) => setSelectedOrgId(opt.value)}
          />
        ) : (
          <SelectSheet
            label="Dokter spesialis"
            placeholder="Cari nama dokter..."
            sheetTitle="Pilih Dokter"
            searchPlaceholder="Cari nama dokter atau spesialis..."
            options={(doctorsQuery.data ?? []).map((d) => ({
              value: String(d.dr_user_id),
              label: d.dr_nm,
              subtitle: d.profession_nm,
            }))}
            value={effectiveDoctor ? String(effectiveDoctor.dr_user_id) : null}
            icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
            onChange={(opt) => {
              const found = (doctorsQuery.data ?? []).find(
                (d) => String(d.dr_user_id) === opt.value,
              );
              if (found) setActiveDoctor(found);
            }}
          />
        )}
      </div>

      {/* LEFT PERMANENT FILTER SIDEBAR (Desktop lg+ 2-Column Web Pattern) */}
      <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:col-span-4 lg:block xl:col-span-3">
        <Card className="space-y-4 p-4">
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-text-tertiary">
              Mode Pencarian
            </p>
            <SegmentedControl<'poli' | 'dokter'>
              ariaLabel="Mode pencarian jadwal dokter"
              options={[
                { value: 'poli', label: 'Poliklinik' },
                { value: 'dokter', label: 'Dokter' },
              ]}
              value={mode}
              onChange={setMode}
            />
          </div>

          {mode === 'poli' ? (
            <div className="space-y-3">
              <search>
                <label htmlFor={poliSearchId} className="visually-hidden">
                  Filter daftar poliklinik
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                    aria-hidden="true"
                  />
                  <input
                    id={poliSearchId}
                    type="search"
                    value={poliQueryText}
                    onChange={(e) => setPoliQueryText(e.target.value)}
                    placeholder="Cari poliklinik..."
                    className="min-h-[44px] w-full rounded-xl border border-border-strong bg-surface-muted pl-9 pr-3 text-[14px] text-text-primary placeholder:text-text-tertiary"
                  />
                </div>
              </search>

              <div className="max-h-[360px] overflow-y-auto pr-1 lg:max-h-[460px]">
                {clinicsQuery.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ) : filteredClinics.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-text-secondary">
                    Poliklinik tidak ditemukan.
                  </p>
                ) : (
                  <ul role="list" className="space-y-1">
                    {filteredClinics.map((c) => {
                      const active = String(c.org_id) === effectiveOrgId;
                      return (
                        <li key={c.org_id}>
                          <button
                            type="button"
                            onClick={() => setSelectedOrgId(String(c.org_id))}
                            aria-current={active ? 'true' : undefined}
                            className={clsx(
                              'flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-colors cursor-pointer',
                              active
                                ? 'bg-primary-container font-bold text-on-primary-container'
                                : 'font-medium text-text-secondary hover:bg-surface-muted hover:text-text-primary',
                            )}
                          >
                            <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="line-clamp-2">{c.org_nm}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <search>
                <label htmlFor={docSearchId} className="visually-hidden">
                  Cari nama dokter atau spesialisasi
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                    aria-hidden="true"
                  />
                  <input
                    id={docSearchId}
                    type="search"
                    value={doctorKeyword}
                    onChange={(e) => setDoctorKeyword(e.target.value)}
                    placeholder="Nama dokter / spesialis..."
                    className="min-h-[44px] w-full rounded-xl border border-border-strong bg-surface-muted pl-9 pr-3 text-[14px] text-text-primary placeholder:text-text-tertiary"
                  />
                </div>
              </search>

              <p className="text-[12px] text-text-secondary tabular-nums">
                Menampilkan <strong>{filteredDoctors.length}</strong> dokter
              </p>

              <div className="max-h-[360px] overflow-y-auto pr-1 lg:max-h-[460px]">
                {doctorsQuery.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                  </div>
                ) : filteredDoctors.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-text-secondary">
                    Dokter tidak ditemukan.
                  </p>
                ) : (
                  <ul role="list" className="space-y-1">
                    {filteredDoctors.map((doc) => {
                      const active = effectiveDoctor?.dr_user_id === doc.dr_user_id;
                      return (
                        <li key={doc.dr_user_id}>
                          <button
                            type="button"
                            onClick={() => setActiveDoctor(doc)}
                            aria-current={active ? 'true' : undefined}
                            className={clsx(
                              'flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer',
                              active
                                ? 'bg-primary-container text-on-primary-container'
                                : 'text-text-primary hover:bg-surface-muted',
                            )}
                          >
                            <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-[13px] font-bold">{doc.dr_nm}</p>
                              <p className="line-clamp-1 text-[12px] text-text-secondary">
                                {doc.profession_nm}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </Card>
      </aside>

      {/* RIGHT MAIN SCHEDULE WORKSPACE */}
      <div className="space-y-5 lg:col-span-8 xl:col-span-9">
        {mode === 'poli' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-wider text-text-tertiary">
                  Poliklinik Terpilih
                </p>
                <h2 className="text-[20px] leading-7 font-bold text-text-primary">
                  {selectedClinic?.org_nm || 'Pilih Poliklinik'}
                </h2>
              </div>
              {selectedDay ? (
                <StatusChip tone="info">{formatCardDate(selectedDay.date)}</StatusChip>
              ) : null}
            </div>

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

            {!effectiveOrgId ? (
              <EmptyState
                icon={<Stethoscope className="h-8 w-8" />}
                title="Pilih poliklinik di panel kiri"
                description="Jadwal dokter dan ketersediaan kuota akan tampil langsung di sini."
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
                description={`Belum ada jadwal dokter untuk ${selectedClinic?.org_nm || 'poli ini'} pada ${formatCardDate(selectedDay?.date)}. Silakan pilih tanggal lain di atas.`}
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
          </>
        ) : effectiveDoctor ? (
          <Card className="space-y-5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-container text-primary">
                  <UserRound className="h-7 w-7" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-[20px] leading-7 font-bold text-text-primary">
                    {effectiveDoctor.dr_nm}
                  </h2>
                  <p className="text-[14px] text-text-secondary">{effectiveDoctor.profession_nm}</p>
                  {effectiveDoctor.polyclinics ? (
                    <p className="mt-1 text-[13px] font-medium text-primary">
                      {effectiveDoctor.polyclinics}
                    </p>
                  ) : null}
                </div>
              </div>
              <AppButton
                variant="secondary"
                size="md"
                onClick={() => router.push('/daftar-periksa')}
              >
                Buka Wizard Daftar Periksa
              </AppButton>
            </div>

            <div className="space-y-3">
              <h3 className="text-[15px] font-bold text-text-primary">Jadwal Praktik Mendatang</h3>
              {doctorSchedulesQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : doctorSchedulesQuery.isError ? (
                <InlineError
                  title="Jadwal dokter belum bisa dimuat"
                  onRetry={() => doctorSchedulesQuery.refetch()}
                />
              ) : (doctorSchedulesQuery.data ?? []).length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-7 w-7" />}
                  title="Belum ada jadwal praktik aktif"
                  description="Silakan pilih dokter lain di panel kiri atau cari melalui tab Poliklinik."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left text-[14px]">
                    <caption className="visually-hidden">
                      Jadwal praktik {effectiveDoctor.dr_nm}
                    </caption>
                    <thead className="bg-surface-muted text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
                      <tr>
                        <th scope="col" className="px-4 py-3">Tanggal</th>
                        <th scope="col" className="px-4 py-3">Jam Praktik</th>
                        <th scope="col" className="px-4 py-3">Poliklinik / Lokasi</th>
                        <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border bg-surface">
                      {(doctorSchedulesQuery.data ?? []).map((slot, idx) => (
                        <tr key={`${slot.schedule_date}-${slot.start_time}-${idx}`}>
                          <td className="px-4 py-3.5 font-semibold text-text-primary">
                            {formatCardDate(slot.schedule_date)}
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-text-secondary">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                              {formatTimeRange(slot.start_time, slot.stop_time)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-text-primary">{slot.location_nm}</td>
                          <td className="px-4 py-3.5 text-right">
                            {slot.schedule_id ? (
                              <AppButton
                                size="md"
                                onClick={() =>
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
                                  })
                                }
                              >
                                Daftar Periksa
                              </AppButton>
                            ) : (
                              <span className="text-[12px] text-text-tertiary">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
        ) : (
          <EmptyState
            icon={<UserRound className="h-8 w-8" />}
            title="Pilih dokter di panel kiri"
            description="Detail jadwal praktik dokter akan tampil secara langsung di panel ini."
          />
        )}
      </div>
    </div>
  );
}
