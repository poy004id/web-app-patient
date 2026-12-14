export interface TelemedicineSpeciality {
  profession_id: number;
  profession_name: string;
  total_online: number;
}

export interface TelemedicineOnlineDoctor {
  doctor_id: number;
  doctor_name: string;
  profession_id: number;
  profession_name: string;
  gender?: string;
  avatar?: string | null;
  price: number;
  admin_fee?: number;
  total_price: number;
}

export interface TelemedicinePaymentMethodOption {
  type: 'va' | 'qris';
  label: string;
  bic?: string;
}

export type TelemedicineRejectionCategory =
  | 'emergency'
  | 'offline_clinic_needed'
  | 'wrong_speciality'
  | 'busy'
  | 'other';

export type TelemedicineRequestStatus =
  | 'pending_doctor'
  | 'accepted_waiting_payment'
  | 'active'
  | 'completed'
  | 'rejected'
  | 'expired'
  | 'canceled';

export interface TelemedicineConsultationRequest {
  id: number;
  patient_id: number;
  doctor_emp_id: number;
  doctor?: {
    name: string;
    profession: string;
    avatar?: string | null;
  } | null;
  status: TelemedicineRequestStatus;
  is_free: boolean;
  price?: number;
  payment_methods?: TelemedicinePaymentMethodOption[];
  active_payment_method?: 'va' | 'qris' | null;
  patient_name?: string | null;
  initial_complaint?: string | null;
  complaint?: string | null;
  rejection_category?: TelemedicineRejectionCategory | null;
  doctor_notes?: string | null;
  billing_id?: string | null;
  room_id?: string | null;
  created_at: string;
  responded_at?: string | null;
  expires_at: string;
  expires_in_seconds?: number;
  message?: string;
}

export interface TelemedicineRoomItem {
  roomId: string;
  roomName: string;
  status: 'active' | 'finished' | 'closed' | 'expired';
  patientId: number;
  patientName: string;
  patientMrn?: string;
  patientAge?: number;
  patientGender?: string;
  doctorName: string;
  doctorSpeciality?: string;
  avatar?: string | null;
  lastMessage?: string | null;
  lastMessageTime?: string | null;
  lastMessageUserType?: 'patient' | 'doctor' | 'system';
  unreadCount?: number;
  consultStartedAt?: string | null;
  consultExpiresAt?: string | null;
}

export interface TelemedicinePaymentOrder {
  order_id: string;
  patient_id: number;
  patient_name: string;
  doctor_id: number;
  doctor_name?: string;
  initial_complaint?: string;
  payment: {
    type: 'va' | 'qris';
    uuid: string;
    billing_id: string;
    bic?: string;
    label?: string;
    bank_name?: string;
    va_number?: string;
    qr_string?: string;
    amount: number;
    status?: string;
    created_at: string;
    due_date: string;
    instructions?: Array<{ title?: string; steps?: string[] }>;
  };
}

export interface TelemedicineOrderStatus {
  billing_id: string;
  status: string;
  is_paid: boolean;
  room_id?: string | null;
}

export interface TelemedicineRoomDetail {
  room_id: string;
  status: 'pending' | 'active' | 'expired' | 'closed' | string;
  consult_started_at: string | null;
  consult_expires_at: string | null;
  patient_id?: number;
  patient_name?: string;
  doctor: {
    name: string;
    profession: string | null;
    avatar: string | null;
  } | null;
}

export interface TelemedicineRoomMessage {
  _id?: string;
  id?: string;
  userId: number;
  userType: 'patient' | 'doctor' | 'system';
  name?: string;
  content: string;
  fileId?: string | null;
  fileUri?: string;
  fileName?: string;
  fileSize?: number;
  contentType?: string;
  preview?: {
    thumbnail: string;
    width: number;
    height: number;
  };
  time: string;
  status?: 'sending' | 'sent' | 'error';
  localPreviewUrl?: string;
}

export interface TelemedicineRoomMessagesPage {
  messages: TelemedicineRoomMessage[];
  has_more: boolean;
}

export interface TelemedicineSocketToken {
  accessToken: string;
  expiresIn: number;
  socketUrl: string;
}

export interface ActiveConsultationItem {
  key: string;
  kind: 'waiting' | 'payment' | 'chat';
  patientId: number;
  patientName: string;
  doctorName: string;
  doctorSpeciality: string | null;
  doctorAvatar: string | null;
  price: number;
  deadline: string | null;
  roomId: string | null;
  request: TelemedicineConsultationRequest;
}

export type ConsultationHistoryStatus =
  | 'completed'
  | 'rejected'
  | 'expired'
  | 'unpaid'
  | 'canceled'
  | 'archived';

export interface ConsultationHistoryItem {
  key: string;
  status: ConsultationHistoryStatus;
  date: string;
  doctorName: string;
  doctorSpeciality: string | null;
  doctorAvatar: string | null;
  patientId: number;
  patientName: string;
  roomId: string | null;
  requestId: number | null;
  rejectionCategory: TelemedicineRejectionCategory | null;
  doctorNotes: string | null;
  initialComplaint: string | null;
  createdAt: string | null;
  price: number;
}
