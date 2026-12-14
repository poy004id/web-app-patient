import type {
  ActiveConsultationItem,
  ConsultationHistoryItem,
  ConsultationHistoryStatus,
  TelemedicineConsultationRequest,
  TelemedicineRejectionCategory,
  TelemedicineRoomItem,
} from '@/lib/types/telemedicine';

/** Matches livechat server default maxHttpBufferSize (1 MB) with JSON envelope headroom. */
export const SOCKET_MAX_BASE64_CHARS = 950_000;
export const MAX_DOCUMENT_BYTES = Math.floor((SOCKET_MAX_BASE64_CHARS * 3) / 4);

const ACTIVE_ORDER: Record<ActiveConsultationItem['kind'], number> = {
  payment: 0,
  chat: 1,
  waiting: 2,
};

function isPastTimestamp(iso?: string | null, now = Date.now()): boolean {
  if (!iso) return false;
  const ts = new Date(iso).getTime();
  return Number.isFinite(ts) && ts <= now;
}

function getRoomEndedAt(room: TelemedicineRoomItem, now = Date.now()): string | null {
  if (room.status === 'closed' || room.status === 'expired') {
    return room.lastMessageTime || room.consultExpiresAt || null;
  }
  if (room.consultExpiresAt && isPastTimestamp(room.consultExpiresAt, now)) {
    return room.consultExpiresAt;
  }
  return null;
}

/**
 * Derives currently actionable consultations (payment needed, active chat, waiting for doctor).
 * Mirrors `RSA-Online/useActiveConsultations.ts`: only request-backed consultations count so
 * legacy livechat rooms never appear perpetually running.
 */
export function deriveActiveConsultations(
  requests: TelemedicineConsultationRequest[],
  rooms: TelemedicineRoomItem[],
  now = Date.now(),
): ActiveConsultationItem[] {
  const roomsById = new Map(rooms.map((r) => [r.roomId, r]));
  const active: ActiveConsultationItem[] = [];

  for (const request of requests) {
    const base = {
      key: `request-${request.id}`,
      patientId: request.patient_id,
      patientName: request.patient_name || 'Pasien',
      doctorName: request.doctor?.name || 'Dokter',
      doctorSpeciality: request.doctor?.profession ?? null,
      doctorAvatar: request.doctor?.avatar ?? null,
      price: Number(request.price || 0),
      request,
    };

    if (request.status === 'pending_doctor' && !isPastTimestamp(request.expires_at, now)) {
      active.push({ ...base, kind: 'waiting', deadline: request.expires_at || null, roomId: null });
    } else if (
      request.status === 'accepted_waiting_payment' &&
      !isPastTimestamp(request.expires_at, now)
    ) {
      active.push({ ...base, kind: 'payment', deadline: request.expires_at || null, roomId: null });
    } else if ((request.status === 'active' || request.status === 'completed') && request.room_id) {
      const room = roomsById.get(request.room_id);
      const isEnded =
        !room ||
        room.status === 'closed' ||
        room.status === 'expired' ||
        isPastTimestamp(room.consultExpiresAt, now) ||
        (request.status === 'completed' && !room.consultExpiresAt);
      if (!isEnded) {
        active.push({
          ...base,
          kind: 'chat',
          deadline: room.consultExpiresAt ?? null,
          roomId: request.room_id,
        });
      }
    }
  }

  return active.sort((a, b) => ACTIVE_ORDER[a.kind] - ACTIVE_ORDER[b.kind]);
}

/**
 * Derives finished consultations (completed, rejected, expired, unpaid, canceled) + legacy archived rooms.
 */
export function deriveConsultationHistory(
  requests: TelemedicineConsultationRequest[],
  rooms: TelemedicineRoomItem[],
  now = Date.now(),
): ConsultationHistoryItem[] {
  const items: ConsultationHistoryItem[] = [];
  const roomsById = new Map(rooms.map((r) => [r.roomId, r]));
  const requestRoomIds = new Set<string>();

  for (const request of requests) {
    if (request.room_id) requestRoomIds.add(request.room_id);

    const status: ConsultationHistoryStatus | null =
      request.status === 'completed'
        ? 'completed'
        : request.status === 'rejected'
          ? 'rejected'
          : request.status === 'expired'
            ? request.responded_at
              ? 'unpaid'
              : 'expired'
            : request.status === 'canceled'
              ? 'canceled'
              : null;

    if (!status) continue;

    const room = request.room_id ? roomsById.get(request.room_id) : undefined;
    if (
      status === 'completed' &&
      room &&
      room.status === 'active' &&
      room.consultExpiresAt &&
      !isPastTimestamp(room.consultExpiresAt, now)
    ) {
      continue;
    }

    items.push({
      key: `request-${request.id}`,
      status,
      date: (status === 'completed' && room ? getRoomEndedAt(room, now) : null) || request.created_at,
      doctorName: request.doctor?.name || 'Dokter',
      doctorSpeciality: request.doctor?.profession ?? null,
      doctorAvatar: request.doctor?.avatar ?? null,
      patientId: request.patient_id,
      patientName: request.patient_name || 'Pasien',
      roomId: request.room_id ?? null,
      requestId: request.id,
      rejectionCategory: request.rejection_category ?? null,
      doctorNotes: request.doctor_notes ?? null,
      initialComplaint: request.initial_complaint ?? null,
      createdAt: request.created_at,
      price: Number(request.price || 0),
    });
  }

  for (const room of rooms) {
    if (requestRoomIds.has(room.roomId)) continue;
    const endedAt = getRoomEndedAt(room, now) || room.lastMessageTime;
    if (!endedAt) continue;

    items.push({
      key: `room-${room.roomId}`,
      status: 'archived',
      date: endedAt,
      doctorName: room.doctorName || room.roomName || 'Dokter',
      doctorSpeciality: room.doctorSpeciality ?? null,
      doctorAvatar: room.avatar ?? null,
      patientId: room.patientId,
      patientName: room.patientName || 'Pasien',
      roomId: room.roomId,
      requestId: null,
      rejectionCategory: null,
      doctorNotes: null,
      initialComplaint: null,
      createdAt: room.consultStartedAt ?? null,
      price: 0,
    });
  }

  return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getHistoryStatusMeta(status: ConsultationHistoryStatus): {
  label: string;
  tone: 'success' | 'danger' | 'warning' | 'neutral';
} {
  switch (status) {
    case 'completed':
      return { label: 'Selesai', tone: 'success' };
    case 'rejected':
      return { label: 'Ditolak Dokter', tone: 'danger' };
    case 'unpaid':
      return { label: 'Pembayaran Kedaluwarsa', tone: 'warning' };
    case 'expired':
      return { label: 'Tidak Direspons', tone: 'neutral' };
    case 'canceled':
      return { label: 'Dibatalkan', tone: 'neutral' };
    case 'archived':
      return { label: 'Selesai (Arsip)', tone: 'neutral' };
  }
}

export function getRejectionCategoryLabel(category?: TelemedicineRejectionCategory | null): string {
  switch (category) {
    case 'emergency':
      return 'Memerlukan Penanganan Gawat Darurat (IGD)';
    case 'offline_clinic_needed':
      return 'Memerlukan Pemeriksaan Langsung di Poliklinik';
    case 'wrong_speciality':
      return 'Perlu Konsultasi dengan Spesialis Lain';
    case 'busy':
      return 'Dokter Sedang Melayani Pasien Lain';
    case 'other':
    default:
      return 'Pertimbangan Medis Dokter';
  }
}

/**
 * Compresses a browser image File via Canvas (max 1280px, JPEG) so the base64 fits livechat's 1 MB socket limit.
 */
export async function compressImageForChat(
  file: File,
): Promise<{ base64: string; fileName: string; mimeType: string; size: number; previewUrl: string } | null> {
  const bitmap = await createImageBitmap(file);
  const steps = [
    { maxWidth: 1280, quality: 0.65 },
    { maxWidth: 960, quality: 0.45 },
    { maxWidth: 720, quality: 0.35 },
  ];

  const baseName = file.name.replace(/\.\w+$/, '') || 'foto_konsultasi';

  try {
    for (const step of steps) {
      const scale = bitmap.width > step.maxWidth ? step.maxWidth / bitmap.width : 1;
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(bitmap, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', step.quality);
      const base64 = dataUrl.split(',')[1] || '';
      if (base64.length > 0 && base64.length <= SOCKET_MAX_BASE64_CHARS) {
        return {
          base64,
          fileName: `${baseName}.jpg`,
          mimeType: 'image/jpeg',
          size: Math.floor((base64.length * 3) / 4),
          previewUrl: dataUrl,
        };
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}

export async function readDocumentForChat(
  file: File,
): Promise<{ base64: string; fileName: string; mimeType: string; size: number } | null> {
  if (file.size > MAX_DOCUMENT_BYTES) return null;
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);
  if (base64.length > SOCKET_MAX_BASE64_CHARS) return null;
  return {
    base64,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
  };
}
