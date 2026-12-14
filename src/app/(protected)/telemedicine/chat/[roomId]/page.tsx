'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import 'dayjs/locale/id';
import clsx from 'clsx';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Download,
  FileText,
  Paperclip,
  SendHorizontal,
  Stethoscope,
  WifiOff,
} from 'lucide-react';
import { PinStepUpGuard } from '@/components/security/PinStepUpGuard';
import {
  AppButton,
  Card,
  InlineError,
  Skeleton,
  StatusChip,
} from '@/components/ui/Primitives';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useToast } from '@/components/providers/Providers';
import { getBffUrl } from '@/lib/api/client';
import {
  fetchTelemedicineRoomMessages,
  useTelemedicineRequests,
  useTelemedicineRoomDetail,
  useTelemedicineRooms,
} from '@/lib/hooks/useTelemedicine';
import { useTelemedicineSocket } from '@/lib/hooks/useTelemedicineSocket';
import type { TelemedicineRoomMessage } from '@/lib/types/telemedicine';
import {
  compressImageForChat,
  formatMmSs,
  MAX_DOCUMENT_BYTES,
  readDocumentForChat,
} from '@/lib/utils/telemedicine';

dayjs.locale('id');

const MESSAGE_SEND_TIMEOUT_MS = 15_000;
const FILE_SEND_TIMEOUT_MS = 60_000;

interface SendPayload {
  content: string;
  fileBuffer?: string;
  fileName?: string;
}

interface PendingUpload {
  kind: 'image' | 'document';
  base64: string;
  fileName: string;
  mimeType: string;
  size: number;
  previewUrl?: string;
}

interface RoomStatusChangedEvent {
  status?: string;
  reason?: string;
  consultExpiresAt?: string;
}

function mergeMessagesChronological(
  current: TelemedicineRoomMessage[],
  incoming: TelemedicineRoomMessage[],
): TelemedicineRoomMessage[] {
  const knownIds = new Set(current.map((m) => m._id).filter(Boolean));
  const fresh = incoming.filter((m) => !m._id || !knownIds.has(m._id));
  if (fresh.length === 0) return current;
  return [...current, ...fresh].sort(
    (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime(),
  );
}

function isImageAttachment(msg: TelemedicineRoomMessage): boolean {
  if (msg.contentType?.startsWith('image/')) return true;
  const name = (msg.fileName || '').toLowerCase();
  return /\.(jpg|jpeg|png|webp|gif)$/.test(name);
}

function getFileProxyUrl(roomId: string, fileId: string): string {
  return getBffUrl(
    `/telemedicine/rooms/${encodeURIComponent(roomId)}/files/${encodeURIComponent(fileId)}`,
  );
}

function TelemedicineChatContent() {
  const params = useParams();
  const roomId = decodeURIComponent(String(params.roomId || ''));
  const { showToast } = useToast();
  const qc = useQueryClient();

  const roomDetailQuery = useTelemedicineRoomDetail(roomId, Boolean(roomId));
  const roomsQuery = useTelemedicineRooms();
  const requestsQuery = useTelemedicineRequests();

  const matchedRoom = useMemo(
    () => (roomsQuery.data ?? []).find((r) => r.roomId === roomId),
    [roomsQuery.data, roomId],
  );
  const matchedRequest = useMemo(
    () => (requestsQuery.data ?? []).find((r) => r.room_id === roomId),
    [requestsQuery.data, roomId],
  );

  const patientId =
    roomDetailQuery.data?.patient_id ??
    matchedRoom?.patientId ??
    matchedRequest?.patient_id ??
    null;
  const patientName =
    roomDetailQuery.data?.patient_name ??
    matchedRoom?.patientName ??
    matchedRequest?.patient_name ??
    'Pasien';

  const doctorName =
    roomDetailQuery.data?.doctor?.name ??
    matchedRoom?.doctorName ??
    matchedRequest?.doctor?.name ??
    'Dokter RSA UGM';
  const doctorSpeciality =
    roomDetailQuery.data?.doctor?.profession ??
    matchedRoom?.doctorSpeciality ??
    matchedRequest?.doctor?.profession ??
    '';

  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [liveExpiresAt, setLiveExpiresAt] = useState<string | null>(null);
  const [sessionNotices, setSessionNotices] = useState<Array<{ key: string; label: string }>>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const effectiveStatus = liveStatus ?? roomDetailQuery.data?.status ?? matchedRoom?.status ?? 'active';
  const effectiveExpiresAt =
    liveExpiresAt ?? roomDetailQuery.data?.consult_expires_at ?? matchedRoom?.consultExpiresAt ?? null;

  const remainingMs = useMemo(() => {
    if (!effectiveExpiresAt) return null;
    const end = new Date(effectiveExpiresAt).getTime();
    if (!Number.isFinite(end)) return null;
    return Math.max(0, end - nowMs);
  }, [effectiveExpiresAt, nowMs]);

  const isExpired = remainingMs !== null && remainingMs <= 0;
  const isClosed = effectiveStatus === 'closed' || effectiveStatus === 'expired' || isExpired;

  // 1-second timer tick while session countdown is active
  useEffect(() => {
    if (!effectiveExpiresAt || isClosed) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [effectiveExpiresAt, isClosed]);

  // Socket connection (only when session is active)
  const { socket, isConnected, isConnecting, errorMessage: socketError, reconnect } =
    useTelemedicineSocket(patientId, roomId, Boolean(roomId && patientId && !isClosed));

  // Messages state & pagination
  const [messages, setMessages] = useState<TelemedicineRoomMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [draftText, setDraftText] = useState('');
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null);
  const [uploadCaption, setUploadCaption] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingPayloadsRef = useRef(new Map<string, SendPayload>());
  const pendingTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const expiresAtRef = useRef<string | null>(effectiveExpiresAt);
  useEffect(() => {
    expiresAtRef.current = effectiveExpiresAt;
  }, [effectiveExpiresAt]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    requestAnimationFrame(() => {
      scrollEndRef.current?.scrollIntoView({ behavior, block: 'end' });
    });
  }, []);

  const loadLatestMessages = useCallback(async () => {
    if (!roomId) return;
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const page = await fetchTelemedicineRoomMessages(roomId);
      setMessages((prev) => mergeMessagesChronological(prev, page.messages));
      setHasMore(page.has_more);
      scrollToBottom('auto');
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Gagal memuat riwayat percakapan.');
    } finally {
      setLoadingHistory(false);
    }
  }, [roomId, scrollToBottom]);

  const loadOlderMessages = async () => {
    if (loadingOlder || !hasMore || messages.length === 0) return;
    const oldest = messages.find((m) => m._id);
    if (!oldest?._id) return;
    setLoadingOlder(true);
    try {
      const page = await fetchTelemedicineRoomMessages(roomId, oldest._id);
      setMessages((prev) => mergeMessagesChronological(prev, page.messages));
      setHasMore(page.has_more);
    } catch {
      showToast('Gagal memuat pesan sebelumnya.', 'danger');
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    fetchTelemedicineRoomMessages(roomId)
      .then((page) => {
        if (!active) return;
        setMessages((prev) => mergeMessagesChronological(prev, page.messages));
        setHasMore(page.has_more);
        setHistoryError(null);
        scrollToBottom('auto');
      })
      .catch((err) => {
        if (!active) return;
        setHistoryError(err instanceof Error ? err.message : 'Gagal memuat riwayat percakapan.');
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [roomId, scrollToBottom]);

  // Cleanup pending message timeouts on unmount
  useEffect(() => {
    const timers = pendingTimersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  // Re-sync messages on reconnect
  const hasConnectedOnceRef = useRef(false);
  useEffect(() => {
    if (!isConnected) return;
    if (hasConnectedOnceRef.current) {
      void loadLatestMessages();
      void roomDetailQuery.refetch();
    }
    hasConnectedOnceRef.current = true;
  }, [isConnected, loadLatestMessages, roomDetailQuery]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg: TelemedicineRoomMessage) => {
      setMessages((prev) => {
        if (msg._id && prev.some((m) => m._id === msg._id)) return prev;

        // Replace matching optimistic patient bubble on server echo
        if (msg.userType === 'patient' && patientId && Number(msg.userId) === patientId) {
          const matchIdx = prev.findIndex(
            (m) => m.status && m.status !== 'sent' && m.id && m.content === msg.content,
          );
          if (matchIdx >= 0) {
            const pending = prev[matchIdx];
            if (pending.id) {
              clearTimeout(pendingTimersRef.current.get(pending.id));
              pendingTimersRef.current.delete(pending.id);
              pendingPayloadsRef.current.delete(pending.id);
            }
            const next = [...prev];
            next[matchIdx] = {
              ...msg,
              fileName: msg.fileName ?? pending.fileName,
              fileSize: msg.fileSize ?? pending.fileSize,
              contentType: msg.contentType ?? pending.contentType,
              status: 'sent',
            };
            return next;
          }
        }

        return mergeMessagesChronological(prev, [msg]);
      });
      scrollToBottom('smooth');
    };

    const handleRoomStatusChanged = (data: RoomStatusChangedEvent) => {
      const previousEnd = expiresAtRef.current ? new Date(expiresAtRef.current).getTime() : null;
      if (data.status) setLiveStatus(data.status);
      if (data.consultExpiresAt) setLiveExpiresAt(String(data.consultExpiresAt));

      if (data.reason === 'extended_by_doctor' && data.consultExpiresAt) {
        const newEnd = new Date(data.consultExpiresAt).getTime();
        const endLabel = `berakhir pukul ${dayjs(newEnd).format('HH.mm')} WIB`;
        const wasRunning = previousEnd !== null && previousEnd > Date.now();
        const addedMin = wasRunning ? Math.round((newEnd - previousEnd) / 60_000) : 0;
        const label =
          wasRunning && addedMin > 0
            ? `Dokter memperpanjang sesi ${addedMin} menit · ${endLabel}`
            : `Dokter membuka kembali sesi · ${endLabel}`;
        setSessionNotices((prev) => [...prev, { key: `ev-${Date.now()}`, label }]);
        showToast(label, 'info');
        qc.invalidateQueries({ queryKey: ['telemedicine'] });
      } else if (data.reason === 'ended_by_doctor') {
        const label = 'Dokter mengakhiri sesi konsultasi.';
        setSessionNotices((prev) => [...prev, { key: `ev-${Date.now()}`, label }]);
        showToast(label, 'info');
        qc.invalidateQueries({ queryKey: ['telemedicine'] });
      }
    };

    const handleServerError = (data: { message?: string }) => {
      showToast(data?.message || 'Terjadi kesalahan pada ruang konsultasi.', 'danger');
    };

    socket.on('newMessage', handleNewMessage);
    socket.on('roomStatusChanged', handleRoomStatusChanged);
    socket.on('error', handleServerError);

    return () => {
      socket.off('newMessage', handleNewMessage);
      socket.off('roomStatusChanged', handleRoomStatusChanged);
      socket.off('error', handleServerError);
    };
  }, [socket, patientId, qc, scrollToBottom, showToast]);

  const markTempStatus = useCallback((tempId: string, status: 'sending' | 'sent' | 'error') => {
    setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, status } : m)));
  }, []);

  const emitPending = useCallback(
    (tempId: string, payload: SendPayload) => {
      if (!socket || !isConnected) {
        markTempStatus(tempId, 'error');
        return;
      }
      pendingPayloadsRef.current.set(tempId, payload);
      clearTimeout(pendingTimersRef.current.get(tempId));
      pendingTimersRef.current.set(
        tempId,
        setTimeout(() => {
          pendingTimersRef.current.delete(tempId);
          markTempStatus(tempId, 'error');
        }, payload.fileBuffer ? FILE_SEND_TIMEOUT_MS : MESSAGE_SEND_TIMEOUT_MS),
      );
      socket.emit('sendMessage', payload);
    },
    [socket, isConnected, markTempStatus],
  );

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftText.trim();
    if (!text || isClosed || !patientId) return;
    if (!isConnected) {
      showToast('Koneksi terputus. Pesan belum terkirim.', 'danger');
      return;
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload: SendPayload = { content: text };
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        userId: patientId,
        userType: 'patient',
        name: patientName,
        content: text,
        time: new Date().toISOString(),
        status: 'sending',
      },
    ]);
    setDraftText('');
    emitPending(tempId, payload);
    scrollToBottom('smooth');
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      if (file.type.startsWith('image/')) {
        const prepared = await compressImageForChat(file);
        if (!prepared) {
          showToast('Ukuran foto terlalu besar. Silakan pilih foto lain.', 'danger');
          return;
        }
        setPendingUpload({ kind: 'image', ...prepared });
        setUploadCaption('');
        return;
      }

      const maxKb = Math.floor(MAX_DOCUMENT_BYTES / 1024);
      const preparedDoc = await readDocumentForChat(file);
      if (!preparedDoc) {
        showToast(`Ukuran dokumen melebihi batas maksimal ${maxKb} KB.`, 'danger');
        return;
      }
      setPendingUpload({ kind: 'document', ...preparedDoc });
      setUploadCaption('');
    } catch {
      showToast(
        'Format berkas tidak dapat diproses oleh browser (mis. HEIC). Gunakan JPG, PNG, atau PDF.',
        'danger',
      );
    }
  };

  const handleConfirmSendAttachment = () => {
    if (!pendingUpload || !patientId || isClosed) return;
    if (!isConnected) {
      showToast('Koneksi terputus. Lampiran belum terkirim.', 'danger');
      return;
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const content = uploadCaption.trim() || pendingUpload.fileName;
    const payload: SendPayload = {
      content,
      fileBuffer: pendingUpload.base64,
      fileName: pendingUpload.fileName,
    };

    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        userId: patientId,
        userType: 'patient',
        name: patientName,
        content,
        fileName: pendingUpload.fileName,
        fileSize: pendingUpload.size,
        contentType: pendingUpload.mimeType,
        localPreviewUrl: pendingUpload.previewUrl,
        time: new Date().toISOString(),
        status: 'sending',
      },
    ]);

    setPendingUpload(null);
    setUploadCaption('');
    emitPending(tempId, payload);
    scrollToBottom('smooth');
  };

  const handleRetryMessage = (tempId: string) => {
    const payload = pendingPayloadsRef.current.get(tempId);
    if (!payload) return;
    if (!isConnected) {
      showToast('Koneksi terputus. Sambungkan kembali terlebih dahulu.', 'danger');
      return;
    }
    markTempStatus(tempId, 'sending');
    emitPending(tempId, payload);
  };

  const isEndingSoon = !isClosed && remainingMs !== null && remainingMs <= 5 * 60 * 1000;
  const isResolvingIdentity =
    roomDetailQuery.isLoading || roomsQuery.isLoading || requestsQuery.isLoading;
  const missingPatientIdentity = !isClosed && !isResolvingIdentity && !patientId;

  return (
    <div className="mx-auto flex h-[calc(100dvh-7.5rem)] max-w-4xl flex-col gap-3">
      {/* Top Chat Header */}
      <Card className="flex shrink-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/telemedicine"
            aria-label="Kembali ke Telemedicine"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border text-text-primary hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-bold text-text-primary">{doctorName}</h1>
            <p className="truncate text-[12px] text-text-secondary">
              {doctorSpeciality ? `${doctorSpeciality} · ` : ''}Untuk {patientName}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {isClosed ? (
            <StatusChip tone="neutral">Sesi Berakhir</StatusChip>
          ) : effectiveExpiresAt && remainingMs !== null ? (
            <StatusChip
              tone={isEndingSoon ? 'warning' : 'success'}
              icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {formatMmSs(Math.ceil(remainingMs / 1000))}
            </StatusChip>
          ) : (
            <StatusChip tone="info" icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}>
              Menunggu Dokter
            </StatusChip>
          )}
        </div>
      </Card>

      {/* Connection / Session Status Banner */}
      {missingPatientIdentity ? (
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-danger-outline bg-danger-bg px-4 py-2.5 text-[13px] text-danger-text">
          <span>Data pasien untuk ruang konsultasi ini tidak ditemukan.</span>
          <AppButton
            variant="secondary"
            size="md"
            onClick={() => {
              void roomDetailQuery.refetch();
              void roomsQuery.refetch();
              void requestsQuery.refetch();
            }}
          >
            Muat Ulang
          </AppButton>
        </div>
      ) : !isClosed && !isConnected ? (
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-warning-outline bg-warning-bg px-4 py-2.5 text-[13px] text-warning-text">
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isConnecting
                ? 'Menyambungkan ke ruang konsultasi...'
                : socketError || 'Koneksi chat terputus.'}
            </span>
          </div>
          {!isConnecting ? (
            <AppButton variant="secondary" size="md" onClick={reconnect}>
              Sambungkan
            </AppButton>
          ) : null}
        </div>
      ) : !isClosed && !effectiveExpiresAt ? (
        <div className="shrink-0 rounded-2xl border border-info-outline bg-info-bg px-4 py-2 text-[12px] text-info-text">
          Durasi konsultasi 30 menit dimulai otomatis setelah balasan pertama dari dokter.
        </div>
      ) : isEndingSoon ? (
        <div className="shrink-0 rounded-2xl border border-warning-outline bg-warning-bg px-4 py-2 text-[12px] font-medium text-warning-text">
          Waktu konsultasi tersisa kurang dari 5 menit.
        </div>
      ) : null}

      {/* Messages Container */}
      <Card
        noPadding
        className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-muted/30"
      >
        <div
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
        >
          {hasMore ? (
            <div className="flex justify-center pb-2">
              <AppButton
                variant="secondary"
                size="md"
                loading={loadingOlder}
                onClick={loadOlderMessages}
              >
                Muat pesan sebelumnya
              </AppButton>
            </div>
          ) : null}

          {loadingHistory && messages.length === 0 ? (
            <div className="space-y-3 py-6">
              <Skeleton className="h-14 w-2/3 rounded-2xl" />
              <Skeleton className="ml-auto h-14 w-1/2 rounded-2xl" />
              <Skeleton className="h-16 w-3/4 rounded-2xl" />
            </div>
          ) : historyError && messages.length === 0 ? (
            <InlineError description={historyError} onRetry={() => void loadLatestMessages()} />
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-[14px] font-semibold text-text-primary">
                Ruang konsultasi dengan {doctorName} telah siap
              </p>
              <p className="mt-1 max-w-sm text-[13px] text-text-secondary">
                Silakan sampaikan keluhan atau lampirkan foto/hasil pemeriksaan penunjang jika
                diperlukan.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const prev = idx > 0 ? messages[idx - 1] : null;
              const dateKey = dayjs(msg.time).format('YYYY-MM-DD');
              const prevDateKey = prev ? dayjs(prev.time).format('YYYY-MM-DD') : null;
              const showDateDivider = dateKey !== prevDateKey;
              const isMine = msg.userType === 'patient';
              const isSystem = msg.userType === 'system';
              const proxyUrl = msg.fileId ? getFileProxyUrl(roomId, msg.fileId) : null;
              const imageUrl = msg.localPreviewUrl || (isImageAttachment(msg) ? proxyUrl : null);

              return (
                <React.Fragment key={msg._id || msg.id || `${msg.time}-${idx}`}>
                  {showDateDivider ? (
                    <div className="flex justify-center py-2">
                      <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-semibold text-text-secondary shadow-xs">
                        {dayjs(msg.time).format('dddd, D MMMM YYYY')}
                      </span>
                    </div>
                  ) : null}

                  {isSystem ? (
                    <div className="flex justify-center py-1">
                      <span className="rounded-xl bg-surface-muted px-3 py-1 text-[12px] text-text-secondary">
                        {msg.content}
                      </span>
                    </div>
                  ) : (
                    <div className={clsx('flex', isMine ? 'justify-end' : 'justify-start')}>
                      <div
                        className={clsx(
                          'max-w-[82%] space-y-1.5 rounded-2xl px-3.5 py-2.5 text-[14px] leading-6 shadow-xs sm:max-w-[70%]',
                          isMine
                            ? 'rounded-br-md bg-primary-container text-on-primary-container'
                            : 'rounded-bl-md border border-border bg-surface text-text-primary',
                        )}
                      >
                        {imageUrl ? (
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(imageUrl)}
                            className="block overflow-hidden rounded-xl border border-border/60 cursor-pointer"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imageUrl}
                              alt={msg.fileName || 'Lampiran gambar'}
                              className="max-h-60 w-auto object-cover"
                            />
                          </button>
                        ) : proxyUrl ? (
                          <a
                            href={proxyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2 text-[13px] font-semibold text-primary hover:underline"
                          >
                            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">{msg.fileName || 'Dokumen lampiran'}</span>
                            <Download className="ml-auto h-4 w-4 shrink-0" aria-hidden="true" />
                          </a>
                        ) : null}

                        {msg.content && msg.content !== msg.fileName ? (
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        ) : !imageUrl && !proxyUrl ? (
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        ) : null}

                        <div className="flex items-center justify-end gap-1.5 text-[11px] opacity-75 tabular-nums">
                          <span>{dayjs(msg.time).format('HH.mm')}</span>
                          {isMine ? (
                            msg.status === 'sending' ? (
                              <span>Mengirim...</span>
                            ) : msg.status === 'error' && msg.id ? (
                              <button
                                type="button"
                                onClick={() => handleRetryMessage(msg.id!)}
                                className="inline-flex items-center gap-1 font-semibold text-danger-text underline cursor-pointer"
                              >
                                <AlertCircle className="h-3 w-3" aria-hidden="true" />
                                <span>Kirim ulang</span>
                              </button>
                            ) : (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          ) : null}
                        </div>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })
          )}

          {sessionNotices.map((notice) => (
            <div key={notice.key} className="flex justify-center py-1">
              <span className="rounded-xl bg-info-bg px-3 py-1 text-[12px] font-medium text-info-text">
                {notice.label}
              </span>
            </div>
          ))}

          <div ref={scrollEndRef} />
        </div>

        {/* Composer or Closed Read-only Notice */}
        {isClosed ? (
          <div className="border-t border-border bg-surface px-4 py-3 text-center text-[13px] text-text-secondary">
            Sesi konsultasi telah berakhir. Anda tetap dapat membaca arsip percakapan ini kapan saja.
          </div>
        ) : (
          <form
            onSubmit={handleSendText}
            className="flex items-end gap-2 border-t border-border bg-surface p-3"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.doc,.docx"
              onChange={handleFilePicked}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Lampirkan foto atau dokumen"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border text-text-secondary hover:bg-surface-muted hover:text-text-primary cursor-pointer"
            >
              <Paperclip className="h-5 w-5" aria-hidden="true" />
            </button>

            <textarea
              rows={1}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                const isDesktopPointer =
                  typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;
                if (isDesktopPointer && e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendText(e);
                }
              }}
              placeholder="Tulis pesan untuk dokter..."
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-[14px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
            />

            <button
              type="submit"
              disabled={!draftText.trim() || !isConnected}
              aria-label="Kirim pesan"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary transition-colors hover:bg-primary-pressed disabled:opacity-50 cursor-pointer"
            >
              <SendHorizontal className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>
        )}
      </Card>

      {/* Attachment Preview Modal */}
      <ModalDialog
        open={Boolean(pendingUpload)}
        onClose={() => setPendingUpload(null)}
        title="Kirim Lampiran"
        footer={
          <>
            <AppButton variant="secondary" onClick={() => setPendingUpload(null)}>
              Batal
            </AppButton>
            <AppButton onClick={handleConfirmSendAttachment}>Kirim Lampiran</AppButton>
          </>
        }
      >
        {pendingUpload ? (
          <div className="space-y-4">
            {pendingUpload.kind === 'image' && pendingUpload.previewUrl ? (
              <div className="overflow-hidden rounded-2xl border border-border bg-surface-muted/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingUpload.previewUrl}
                  alt={pendingUpload.fileName}
                  className="mx-auto max-h-64 object-contain"
                />
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface-muted/50 p-4">
                <FileText className="h-7 w-7 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-text-primary">
                    {pendingUpload.fileName}
                  </p>
                  <p className="text-[12px] text-text-secondary">
                    {Math.max(1, Math.round(pendingUpload.size / 1024))} KB
                  </p>
                </div>
              </div>
            )}

            <input
              type="text"
              value={uploadCaption}
              onChange={(e) => setUploadCaption(e.target.value)}
              placeholder="Tambahkan keterangan (opsional)..."
              className="h-11 w-full rounded-xl border border-border-strong bg-surface px-3.5 text-[14px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
            />
          </div>
        ) : null}
      </ModalDialog>

      {/* Image Lightbox Modal */}
      <ModalDialog
        open={Boolean(lightboxUrl)}
        onClose={() => setLightboxUrl(null)}
        title="Pratinjau Gambar"
        maxWidthClass="md:max-w-3xl"
      >
        {lightboxUrl ? (
          <div className="space-y-3 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="Lampiran konsultasi"
              className="mx-auto max-h-[70vh] rounded-xl object-contain"
            />
            <div className="flex justify-center">
              <a
                href={lightboxUrl}
                download
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Unduh Gambar</span>
              </a>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}

export default function TelemedicineChatPage() {
  return (
    <PinStepUpGuard sectionLabel="Ruang Konsultasi Telemedicine">
      <TelemedicineChatContent />
    </PinStepUpGuard>
  );
}
