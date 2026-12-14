'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bffFetch } from '@/lib/api/client';
import type {
  TelemedicineConsultationRequest,
  TelemedicineOnlineDoctor,
  TelemedicineOrderStatus,
  TelemedicinePaymentOrder,
  TelemedicineRoomDetail,
  TelemedicineRoomItem,
  TelemedicineRoomMessagesPage,
  TelemedicineSocketToken,
  TelemedicineSpeciality,
} from '@/lib/types/telemedicine';

export const TELEMEDICINE_KEYS = {
  specialities: ['telemedicine', 'specialities'] as const,
  doctors: (professionId?: number) => ['telemedicine', 'doctors', professionId ?? 'all'] as const,
  requests: (patientId?: number) => ['telemedicine', 'requests', patientId ?? 'all'] as const,
  rooms: (patientId?: number) => ['telemedicine', 'rooms', patientId ?? 'all'] as const,
  requestStatus: (requestId: number) => ['telemedicine', 'request', requestId] as const,
  orderStatus: (orderId: string) => ['telemedicine', 'order', orderId] as const,
  roomDetail: (roomId: string) => ['telemedicine', 'room', roomId] as const,
  guide: ['telemedicine', 'guide'] as const,
};

function toArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (val && typeof val === 'object' && Array.isArray((val as { data?: unknown }).data)) {
    return (val as { data: T[] }).data;
  }
  return [];
}

export function useTelemedicineSpecialities() {
  return useQuery({
    queryKey: TELEMEDICINE_KEYS.specialities,
    queryFn: async () => toArray<TelemedicineSpeciality>(await bffFetch('/telemedicine/specialities')),
    staleTime: 30_000,
  });
}

export function useTelemedicineOnlineDoctors(professionId?: number) {
  return useQuery({
    queryKey: TELEMEDICINE_KEYS.doctors(professionId),
    queryFn: async () =>
      toArray<TelemedicineOnlineDoctor>(
        await bffFetch('/telemedicine/doctors', {
          params: professionId ? { profession_id: professionId } : undefined,
        }),
      ),
    staleTime: 0,
    gcTime: 30_000,
  });
}

export function useTelemedicineRequests(options?: {
  enabled?: boolean;
  refetchInterval?: number | false;
}) {
  return useQuery({
    queryKey: TELEMEDICINE_KEYS.requests(),
    queryFn: async () =>
      toArray<TelemedicineConsultationRequest>(await bffFetch('/telemedicine/requests')),
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refetchInterval ?? false,
    staleTime: 5_000,
  });
}

export function useTelemedicineRooms(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: TELEMEDICINE_KEYS.rooms(),
    queryFn: async () => toArray<TelemedicineRoomItem>(await bffFetch('/telemedicine/rooms')),
    enabled: options?.enabled ?? true,
    staleTime: 10_000,
  });
}

export function useTelemedicineRequestStatus(
  requestId: number,
  options?: { enabled?: boolean; refetchInterval?: number | false },
) {
  return useQuery({
    queryKey: TELEMEDICINE_KEYS.requestStatus(requestId),
    queryFn: () =>
      bffFetch<TelemedicineConsultationRequest>(`/telemedicine/request/${requestId}/status`),
    enabled: (options?.enabled ?? true) && Number.isFinite(requestId) && requestId > 0,
    refetchInterval: options?.refetchInterval ?? false,
    staleTime: 0,
  });
}

export function useTelemedicineOrderStatus(
  orderId: string,
  options?: { enabled?: boolean; refetchInterval?: number | false },
) {
  return useQuery({
    queryKey: TELEMEDICINE_KEYS.orderStatus(orderId),
    queryFn: () =>
      bffFetch<TelemedicineOrderStatus>(
        `/telemedicine/order/${encodeURIComponent(orderId)}/status`,
      ),
    enabled: (options?.enabled ?? true) && Boolean(orderId),
    refetchInterval: options?.refetchInterval ?? false,
    staleTime: 0,
  });
}

export function useTelemedicineRoomDetail(roomId: string, enabled = true) {
  return useQuery({
    queryKey: TELEMEDICINE_KEYS.roomDetail(roomId),
    queryFn: () =>
      bffFetch<TelemedicineRoomDetail>(`/telemedicine/rooms/${encodeURIComponent(roomId)}`),
    enabled: enabled && Boolean(roomId),
    staleTime: 0,
    gcTime: 0,
  });
}

export async function fetchTelemedicineRoomMessages(
  roomId: string,
  before?: string,
): Promise<TelemedicineRoomMessagesPage> {
  const res = await bffFetch<TelemedicineRoomMessagesPage>(
    `/telemedicine/rooms/${encodeURIComponent(roomId)}/messages`,
    { params: before ? { before } : undefined },
  );
  return {
    messages: Array.isArray(res?.messages) ? res.messages : [],
    has_more: Boolean(res?.has_more),
  };
}

export async function requestTelemedicineSocketToken(
  patientId: number,
  roomId: string,
): Promise<TelemedicineSocketToken> {
  return bffFetch<TelemedicineSocketToken>('/telemedicine/socket/token', {
    method: 'POST',
    body: { patient_id: patientId, room_id: roomId },
  });
}

export function useCreateConsultationRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      patient_id: number;
      doctor_emp_id: number;
      initial_complaint: string;
    }) =>
      bffFetch<TelemedicineConsultationRequest>('/telemedicine/request', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['telemedicine'] });
    },
  });
}

export function usePayConsultationRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      requestId: number;
      payment_method: 'va' | 'qris';
      bic?: string;
    }) =>
      bffFetch<TelemedicinePaymentOrder>(`/telemedicine/request/${payload.requestId}/pay`, {
        method: 'POST',
        body: {
          payment_method: payload.payment_method,
          ...(payload.bic ? { bic: payload.bic } : {}),
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['telemedicine'] });
    },
  });
}

export function useCancelConsultationRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: number) =>
      bffFetch<{ id: number; status: string; message: string }>(
        `/telemedicine/request/${requestId}/cancel`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['telemedicine'] });
    },
  });
}
