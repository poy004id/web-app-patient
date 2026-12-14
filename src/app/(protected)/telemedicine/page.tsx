'use client';

import React, { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import 'dayjs/locale/id';
import clsx from 'clsx';
import {
  ArrowRight,
  Clock,
  CreditCard,
  History,
  MessageSquareText,
  PhoneCall,
  RefreshCw,
  Search,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import {
  AlertBanner,
  AppButton,
  Card,
  EmptyState,
  InlineError,
  SegmentedControl,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { PinStepUpGuard } from '@/components/security/PinStepUpGuard';
import { RequestConsultationDialog } from '@/components/telemedicine/RequestConsultationDialog';
import {
  useTelemedicineOnlineDoctors,
  useTelemedicineRequests,
  useTelemedicineRooms,
  useTelemedicineSpecialities,
} from '@/lib/hooks/useTelemedicine';
import type {
  ActiveConsultationItem,
  ConsultationHistoryItem,
  TelemedicineOnlineDoctor,
} from '@/lib/types/telemedicine';
import {
  deriveActiveConsultations,
  deriveConsultationHistory,
  getHistoryStatusMeta,
  getRejectionCategoryLabel,
} from '@/lib/utils/telemedicine';
import { formatCardDate, formatRupiah, parseDbDate } from '@/lib/utils/format';

dayjs.locale('id');

function getActiveCardHref(item: ActiveConsultationItem): string {
  if (item.kind === 'chat' && item.roomId) {
    return `/telemedicine/chat/${encodeURIComponent(item.roomId)}`;
  }
  if (item.kind === 'payment') {
    return `/telemedicine/bayar/${item.request.id}`;
  }
  return `/telemedicine/menunggu/${item.request.id}`;
}

export default function TelemedicineHubPage() {
  const searchId = useId();
  const historySearchId = useId();

  const [tab, setTab] = useState<'doctors' | 'history'>('doctors');
  const [selectedProfessionId, setSelectedProfessionId] = useState<number | undefined>(undefined);
  const [doctorKeyword, setDoctorKeyword] = useState('');
  const [historyKeyword, setHistoryKeyword] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState<TelemedicineOnlineDoctor | null>(null);
  const [selectedHistoryDetail, setSelectedHistoryDetail] = useState<ConsultationHistoryItem | null>(
    null,
  );

  // Poll active requests every 10s while there is a pending/waiting-payment item
  const requestsQuery = useTelemedicineRequests({ refetchInterval: 10_000 });
  const roomsQuery = useTelemedicineRooms();
  const specialitiesQuery = useTelemedicineSpecialities();
  const doctorsQuery = useTelemedicineOnlineDoctors(selectedProfessionId);

  const activeConsultations = useMemo(
    () => deriveActiveConsultations(requestsQuery.data ?? [], roomsQuery.data ?? []),
    [requestsQuery.data, roomsQuery.data],
  );

  const historyItems = useMemo(
    () => deriveConsultationHistory(requestsQuery.data ?? [], roomsQuery.data ?? []),
    [requestsQuery.data, roomsQuery.data],
  );

  const filteredDoctors = useMemo(() => {
    const q = doctorKeyword.trim().toLowerCase();
    const list = doctorsQuery.data ?? [];
    if (!q) return list;
    return list.filter(
      (d) =>
        d.doctor_name.toLowerCase().includes(q) ||
        d.profession_name.toLowerCase().includes(q),
    );
  }, [doctorsQuery.data, doctorKeyword]);

  const filteredHistory = useMemo(() => {
    const q = historyKeyword.trim().toLowerCase();
    if (!q) return historyItems;
    return historyItems.filter(
      (item) =>
        item.doctorName.toLowerCase().includes(q) ||
        (item.doctorSpeciality || '').toLowerCase().includes(q) ||
        item.patientName.toLowerCase().includes(q),
    );
  }, [historyItems, historyKeyword]);

  const groupedHistory = useMemo(() => {
    const groups = new Map<string, ConsultationHistoryItem[]>();
    for (const item of filteredHistory) {
      const parsed = parseDbDate(item.date) ?? dayjs(item.date);
      const label = parsed.isValid() ? parsed.format('MMMM YYYY') : 'Lainnya';
      const arr = groups.get(label) ?? [];
      arr.push(item);
      groups.set(label, arr);
    }
    return Array.from(groups.entries());
  }, [filteredHistory]);

  const hasActiveConsultation = activeConsultations.length > 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[24px] leading-8 font-bold tracking-tight text-text-primary">
            Telemedicine
          </h1>
          <p className="mt-1 text-[14px] text-text-secondary">
            Konsultasi chat langsung bersama dokter RSA UGM yang sedang online.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SegmentedControl
            ariaLabel="Pilih tampilan Telemedicine"
            value={tab}
            onChange={(v) => setTab(v as 'doctors' | 'history')}
            options={[
              { value: 'doctors', label: 'Dokter Online' },
              { value: 'history', label: `Riwayat (${historyItems.length})` },
            ]}
          />
        </div>
      </div>

      {/* Active Consultations Banner ("Sedang Berjalan") */}
      {activeConsultations.length > 0 ? (
        <section aria-label="Konsultasi sedang berjalan" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-text-primary">Sedang Berjalan</h2>
            <span className="text-[12px] text-text-secondary">
              Status diperbarui otomatis setiap 10 detik
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {activeConsultations.map((item) => {
              const href = getActiveCardHref(item);
              const badge =
                item.kind === 'payment'
                  ? { label: 'Menunggu Pembayaran', tone: 'warning' as const }
                  : item.kind === 'chat'
                    ? {
                        label: item.deadline ? 'Sesi Chat Berlangsung' : 'Menunggu Balasan Dokter',
                        tone: 'success' as const,
                      }
                    : { label: 'Menunggu Respons Dokter', tone: 'info' as const };

              const ctaLabel =
                item.kind === 'payment'
                  ? 'Bayar Sekarang'
                  : item.kind === 'chat'
                    ? 'Buka Ruang Chat'
                    : 'Lihat Status';

              return (
                <Card
                  key={item.key}
                  className="flex flex-col justify-between gap-4 border-primary/40 bg-primary-container/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <StatusChip tone={badge.tone}>{badge.label}</StatusChip>
                      <p className="truncate text-[16px] font-bold text-text-primary">
                        {item.doctorName}
                      </p>
                      {item.doctorSpeciality ? (
                        <p className="truncate text-[13px] text-text-secondary">
                          {item.doctorSpeciality}
                        </p>
                      ) : null}
                      <p className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                        <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Pasien: {item.patientName}</span>
                      </p>
                    </div>

                    {item.kind === 'payment' && item.price > 0 ? (
                      <div className="shrink-0 text-right">
                        <p className="text-[11px] text-text-secondary">Biaya</p>
                        <p className="text-[15px] font-bold text-primary tabular-nums">
                          {formatRupiah(item.price)}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                    <span className="flex items-center gap-1.5 text-[12px] text-text-secondary tabular-nums">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {item.deadline
                        ? `Batas waktu ${(parseDbDate(item.deadline) ?? dayjs(item.deadline)).format('HH.mm')} WIB`
                        : 'Timer 30 menit dimulai saat dokter membalas'}
                    </span>

                    <Link
                      href={href}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-[13px] font-semibold text-on-primary hover:bg-primary-pressed"
                    >
                      {item.kind === 'payment' ? (
                        <CreditCard className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{ctaLabel}</span>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* TAB 1: ONLINE DOCTORS DIRECTORY */}
      {tab === 'doctors' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Left Filter Rail */}
          <aside className="space-y-4">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-bold text-text-primary">Cari Dokter</h2>
                <button
                  type="button"
                  onClick={() => {
                    doctorsQuery.refetch();
                    specialitiesQuery.refetch();
                  }}
                  aria-label="Muat ulang daftar dokter online"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-muted hover:text-text-primary cursor-pointer"
                >
                  <RefreshCw
                    className={clsx('h-4 w-4', doctorsQuery.isFetching && 'animate-spin')}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                  aria-hidden="true"
                />
                <input
                  id={searchId}
                  type="search"
                  value={doctorKeyword}
                  onChange={(e) => setDoctorKeyword(e.target.value)}
                  placeholder="Nama dokter atau spesialis..."
                  className="h-10 w-full rounded-xl border border-border-strong bg-surface pl-9 pr-3 text-[13px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">
                  Spesialisasi Online
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedProfessionId(undefined)}
                  className={clsx(
                    'flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer',
                    selectedProfessionId === undefined
                      ? 'bg-primary-container font-semibold text-on-primary-container'
                      : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
                  )}
                >
                  <span>Semua Spesialisasi</span>
                </button>
                {(specialitiesQuery.data ?? []).map((sp) => {
                  const active = selectedProfessionId === sp.profession_id;
                  return (
                    <button
                      key={sp.profession_id}
                      type="button"
                      onClick={() => setSelectedProfessionId(sp.profession_id)}
                      className={clsx(
                        'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-colors cursor-pointer',
                        active
                          ? 'bg-primary-container font-semibold text-on-primary-container'
                          : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
                      )}
                    >
                      <span className="truncate">{sp.profession_name}</span>
                      <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold text-text-secondary tabular-nums">
                        {sp.total_online}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card className="space-y-2 bg-surface-muted/40">
              <p className="text-[13px] font-bold text-text-primary">Alur Konsultasi</p>
              <ol className="list-decimal space-y-1 pl-4 text-[12px] leading-5 text-text-secondary">
                <li>Pilih dokter yang sedang online dan tulis keluhan singkat.</li>
                <li>Tunggu dokter meninjau dan menyetujui permintaan Anda.</li>
                <li>Selesaikan pembayaran QRIS atau Virtual Account.</li>
                <li>Mulai sesi chat 30 menit bersama dokter (tanpa resep obat).</li>
              </ol>
            </Card>
          </aside>

          {/* Right Doctor Grid */}
          <div className="space-y-4">
            {hasActiveConsultation ? (
              <AlertBanner tone="info" title="Anda memiliki konsultasi yang sedang berjalan">
                Selesaikan konsultasi aktif di atas terlebih dahulu sebelum mengajukan permintaan
                konsultasi baru.
              </AlertBanner>
            ) : null}

            {doctorsQuery.isLoading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Card key={i} className="space-y-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-12 w-12 rounded-2xl" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </div>
                    <Skeleton className="h-9 w-full rounded-xl" />
                  </Card>
                ))}
              </div>
            ) : doctorsQuery.isError ? (
              <InlineError
                description="Gagal memuat daftar dokter online."
                onRetry={() => doctorsQuery.refetch()}
              />
            ) : filteredDoctors.length === 0 ? (
              <EmptyState
                icon={<Stethoscope className="h-10 w-10 text-text-tertiary" aria-hidden="true" />}
                title="Belum ada dokter yang sedang online"
                description={
                  doctorKeyword
                    ? 'Tidak ditemukan dokter online yang cocok dengan kata kunci pencarian Anda.'
                    : 'Saat ini belum ada dokter yang membuka sesi telemedicine. Silakan muat ulang beberapa saat lagi.'
                }
                action={
                  <AppButton
                    variant="secondary"
                    leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => {
                      setDoctorKeyword('');
                      setSelectedProfessionId(undefined);
                      doctorsQuery.refetch();
                    }}
                  >
                    Muat Ulang
                  </AppButton>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredDoctors.map((doc) => {
                  const fee = Number(doc.total_price || doc.price || 0);
                  return (
                    <Card key={doc.doctor_id} className="flex flex-col justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        {doc.avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={doc.avatar}
                            alt={doc.doctor_name}
                            width={48}
                            height={48}
                            className="h-12 w-12 shrink-0 rounded-2xl border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-container text-[16px] font-bold text-primary">
                            {doc.doctor_name.replace(/^dr\.?\s*/i, '').slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <StatusChip tone="success">Online</StatusChip>
                          <h3 className="truncate text-[15px] font-bold text-text-primary">
                            {doc.doctor_name}
                          </h3>
                          <p className="truncate text-[13px] text-text-secondary">
                            {doc.profession_name}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                        <div>
                          <p className="text-[11px] text-text-secondary">Biaya konsultasi</p>
                          <p className="text-[15px] font-bold text-primary tabular-nums">
                            {fee > 0 ? formatRupiah(fee) : 'Gratis'}
                          </p>
                        </div>

                        <AppButton
                          size="md"
                          disabled={hasActiveConsultation}
                          onClick={() => setSelectedDoctor(doc)}
                        >
                          Konsultasi
                        </AppButton>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: CONSULTATION HISTORY */
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
              aria-hidden="true"
            />
            <input
              id={historySearchId}
              type="search"
              value={historyKeyword}
              onChange={(e) => setHistoryKeyword(e.target.value)}
              placeholder="Cari dokter, spesialis, atau nama pasien..."
              className="h-11 w-full rounded-xl border border-border-strong bg-surface pl-10 pr-3 text-[14px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
            />
          </div>

          {requestsQuery.isLoading || roomsQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
          ) : groupedHistory.length === 0 ? (
            <EmptyState
              icon={<History className="h-10 w-10 text-text-tertiary" aria-hidden="true" />}
              title="Belum ada riwayat konsultasi"
              description="Riwayat konsultasi telemedicine yang telah selesai atau dibatalkan akan tampil di sini."
            />
          ) : (
            <div className="space-y-6">
              {groupedHistory.map(([monthLabel, items]) => (
                <section key={monthLabel} className="space-y-2.5">
                  <h2 className="text-[13px] font-bold uppercase tracking-wider text-text-secondary">
                    {monthLabel}
                  </h2>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {items.map((item) => {
                      const meta = getHistoryStatusMeta(item.status);
                      const hasChatArchive = Boolean(item.roomId);

                      return (
                        <Card key={item.key} className="flex flex-col justify-between gap-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                              <p className="truncate text-[15px] font-bold text-text-primary">
                                {item.doctorName}
                              </p>
                              {item.doctorSpeciality ? (
                                <p className="truncate text-[13px] text-text-secondary">
                                  {item.doctorSpeciality}
                                </p>
                              ) : null}
                            </div>
                            <span className="shrink-0 text-[12px] text-text-secondary tabular-nums">
                              {formatCardDate(item.date)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                            <span className="truncate text-[12px] text-text-secondary">
                              Pasien: {item.patientName}
                            </span>

                            {hasChatArchive && item.roomId ? (
                              <Link
                                href={`/telemedicine/chat/${encodeURIComponent(item.roomId)}`}
                                className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
                              >
                                <span>Lihat Arsip Chat</span>
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedHistoryDetail(item)}
                                className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline cursor-pointer"
                              >
                                <span>Lihat Detail</span>
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Request Consultation Modal */}
      <RequestConsultationDialog
        open={Boolean(selectedDoctor)}
        doctor={selectedDoctor}
        onClose={() => setSelectedDoctor(null)}
      />

      {/* History Request Detail Modal (clinical notes protected by Smart Step-Up PIN) */}
      <ModalDialog
        open={Boolean(selectedHistoryDetail)}
        onClose={() => setSelectedHistoryDetail(null)}
        title="Detail Permintaan Konsultasi"
      >
        {selectedHistoryDetail ? (
          <PinStepUpGuard sectionLabel="Detail Riwayat Konsultasi">
            <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <StatusChip tone={getHistoryStatusMeta(selectedHistoryDetail.status).tone}>
                {getHistoryStatusMeta(selectedHistoryDetail.status).label}
              </StatusChip>
              <span className="text-[12px] text-text-secondary tabular-nums">
                {formatCardDate(selectedHistoryDetail.date)}
              </span>
            </div>

            {selectedHistoryDetail.rejectionCategory === 'emergency' ? (
              <AlertBanner tone="danger" title="Segera Menuju IGD Terdekat">
                <p>
                  Dokter menilai keluhan Anda memerlukan pemeriksaan gawat darurat secara langsung.
                </p>
                <a
                  href="tel:02744530303"
                  className="mt-2 inline-flex items-center gap-1.5 font-bold underline"
                >
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hubungi IGD RSA UGM: (0274)&nbsp;4530303</span>
                </a>
              </AlertBanner>
            ) : null}

            <dl className="space-y-2.5 rounded-2xl border border-border bg-surface-muted/40 p-4 text-[13px]">
              <div className="flex justify-between gap-4">
                <dt className="text-text-secondary">Dokter</dt>
                <dd className="text-right font-semibold text-text-primary">
                  {selectedHistoryDetail.doctorName}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-text-secondary">Pasien</dt>
                <dd className="text-right font-semibold text-text-primary">
                  {selectedHistoryDetail.patientName}
                </dd>
              </div>
              {selectedHistoryDetail.rejectionCategory ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-text-secondary">Alasan</dt>
                  <dd className="text-right font-semibold text-text-primary">
                    {getRejectionCategoryLabel(selectedHistoryDetail.rejectionCategory)}
                  </dd>
                </div>
              ) : null}
              {selectedHistoryDetail.doctorNotes ? (
                <div className="border-t border-border pt-2">
                  <dt className="text-text-secondary">Catatan Dokter</dt>
                  <dd className="mt-1 leading-5 text-text-primary">
                    {selectedHistoryDetail.doctorNotes}
                  </dd>
                </div>
              ) : null}
              {selectedHistoryDetail.initialComplaint ? (
                <div className="border-t border-border pt-2">
                  <dt className="text-text-secondary">Keluhan Awal</dt>
                  <dd className="mt-1 leading-5 text-text-primary">
                    {selectedHistoryDetail.initialComplaint}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
          </PinStepUpGuard>
        ) : null}
      </ModalDialog>
    </div>
  );
}
