/**
 * Shared API DTOs — 1:1 parity with RSA-Online redux/services/* & services/apiDrSchedule.ts
 */

export interface Organization {
  org_id: number;
  org_nm: string;
}

export interface ScheduleDay {
  day: string;
  sortDay: string;
  date: string;
  dateDesc: string;
  dayTo: string;
}

export interface ScheduleRangeResponse {
  week: number;
  schedule: ScheduleDay[];
  next: boolean;
  previous: boolean;
}

export interface AvailabilityStatus {
  type: 'available' | 'warning' | 'full';
  label: string;
  show_count: boolean;
}

export interface ClinicSchedule {
  schedule_id: string;
  location_id: string;
  clinic_nm: string;
  org_nm?: string;
  org_id?: number;
  dr_nm: string;
  dr_user_id?: number;
  profession_nm: string | null;
  is_available: boolean;
  availability_status?: AvailabilityStatus;
  quota_remaining?: number;
  quota_available?: number;
  quota_used?: number;
  start_time: string | null;
  stop_time: string | null;
  label: string;
  schedule_date?: string;
  bpjs_kode_subspesialis?: string | null;
  is_bpjs?: boolean;
}

export interface DoctorMenu {
  dr_user_id: number;
  dr_nm: string;
  employee_id: number;
  image_id: number | null;
  image_nm: string | null;
  image_url?: string | null;
  profession_nm: string;
  polyclinics?: string;
  clinic_categories?: string;
}

export interface DoctorScheduleDetail {
  dr_user_id: number;
  employee_id: number;
  image_id: number | null;
  image_nm: string | null;
  dr_nm: string;
  schedule_date: string;
  start_time: string;
  stop_time: string;
  profession_nm: string;
  location_nm: string;
  schedule_id?: string;
  org_id?: number;
  is_available?: boolean;
}

export interface BpjsClinicItem {
  kdpoli: string;
  nmpoli: string;
  kdpoli_parent?: string | null;
}

export interface BedClassSummary {
  class_code: string;
  class_name: string;
  available_beds: number;
  occupied_beds: number;
  total_beds: number;
  has_facilities: boolean;
  availability_ratio: number;
  availability_status: 'success' | 'warning' | 'error';
  badge_text: string;
}

export interface BedWardItem {
  org_nm: string;
  description: string;
  available_beds: number;
  occupied_beds: number;
  total_beds: number;
  availability_status: 'success' | 'warning' | 'error';
}

export interface BedFacilitiesInfo {
  className: string;
  description: string;
  imageUrl: string;
  facilities: { name: string; icon: string }[];
}

export interface UserProfile {
  id: string;
  name: string;
  phone: string | null;
  email?: string | null;
  hasPin?: boolean;
  hasLinkedPatient?: boolean;
}

export interface LinkedPatient {
  id: string | number;
  patientId?: number | null;
  patient_id?: number | null;
  registrationId?: number | null;
  name?: string;
  person_nm?: string;
  rm_number?: string | null;
  mrn?: string | null;
  no_rm?: string | null;
  nik?: string | null;
  NIK?: string | null;
  bpjs_number?: string | null;
  phone?: string | null;
  birth_date?: string | null;
  sex?: string | null;
  isSelf?: boolean;
  is_self?: boolean;
  isPending?: boolean;
  registrationStatus?: string | null;
  status?: string | null;
  civitasLabel?: string | null;
}

export interface BillingGate {
  blocked: boolean;
  unpaid_count: number;
  unpaid_amount: number;
  limit: number;
  title: string | null;
  message: string | null;
  action: { label: string; route: string } | null;
}

export interface BpjsRujukanItem {
  no_kunjungan: string;
  tgl_kunjungan: string;
  berlaku_sampai: string;
  is_expired: boolean;
  nama_perujuk: string;
  kode_faskes_perujuk: string;
  poli_rujukan: {
    kode: string;
    nama: string;
  };
  diagnosa: {
    kode: string;
    nama: string;
  };
  pelayanan?: {
    kode: string;
    nama: string;
  };
  tipe_rujukan?: 'Faskes 1' | 'Faskes 2 (RS)';
}

export interface PatientBpjsProfile {
  is_active: boolean;
  status_peserta: string;
  no_kartu: string | null;
  nik: string;
  nama: string;
  payplan_parent_id: number;
  payplan_id: number;
  faskes_1?: { kode: string; nama: string };
  hak_kelas?: { kode: string; keterangan: string };
  rujukan_list: BpjsRujukanItem[];
}

export interface SystemConfig {
  features?: {
    private_insurance?: boolean;
    reschedule_appointment?: boolean;
    cancel_appointment?: boolean;
  };
}

export interface ActiveAppointment {
  id?: string | number;
  queue_id?: string | number;
  admission_id?: string | number;
  booking_code?: string;
  queue_number?: string | number;
  doctor_name?: string;
  dr_user_id?: number;
  unit_name?: string;
  org_id?: number;
  clinic_building?: string;
  date_str?: string;
  queue_date?: string;
  admission_dt?: string;
  practice_hours?: string;
  time?: string;
  patient_id?: number | null;
  registration_id?: number | null;
  patient_name?: string;
  patient_rm?: string | null;
  payplan_label?: string;
  payplan_parent_id?: number;
  is_bpjs?: boolean;
  is_pending?: boolean;
  status?: string;
  checkin_instructions?: string;
  checkin_instruction_title?: string;
  schedule_id?: string;
  rujukan_expire_dt?: string | null;
}

/* ── Phase 2: Billing (QRIS & Virtual Account) ───────────────────────────── */

export interface BillingSummary {
  unpaid_amount: number;
  unpaid_count: number;
  paid_count?: number;
}

export interface BillingListItem {
  uuid: string;
  /** Service category (e.g. 'rajal', 'ranap') or legacy payment method ('qris' | 'va') */
  type?: 'qris' | 'va' | string;
  payment_method?: 'qris' | 'va';
  billing_id: string;
  billing_category?: string;
  billing_info?: string;
  billing_amount: number;
  status: 'paid' | 'unpaid' | 'normal' | 'pending' | 'expired' | string;
  patient_id?: number;
  patient_name?: string;
  created_at?: string;
  due_date?: string | null;
  paid_at?: string | null;
  bic?: string | null;
  bank_name?: string | null;
  va_number?: string | null;
}

export interface BillingListResponse {
  summary: BillingSummary;
  pagination: {
    total_items: number;
    page: number;
    limit: number;
    total_pages: number;
    has_more: boolean;
  };
  items: BillingListItem[];
}

export interface BillingDetailItemLine {
  item_name?: string;
  name?: string;
  description?: string;
  qty?: number;
  quantity?: number;
  price?: number;
  subtotal?: number;
  amount?: number;
}

export interface BillingDetail extends BillingListItem {
  qr_string?: string | null;
  admission_date?: string | null;
  items?: BillingDetailItemLine[];
}

export interface PaymentInstructionGroup {
  title: string;
  channels: { name: string; steps: string[] }[];
}

/* ── Phase 2: Medical Record (EHR) & Diagnostic Results ──────────────────── */

export interface MedicalRecordListItem {
  admission_id: number | string;
  patient_id: number | string;
  patient_name?: string;
  visit_type?: 'outpatient' | 'inpatient' | 'igd' | string;
  visit_type_label?: string;
  clinic_name?: string;
  ward_name?: string;
  org_nm?: string;
  doctor_name?: string;
  admission_date?: string;
  discharge_date?: string | null;
  stay_days?: number | null;
  payplan_name?: string;
  diagnosis_code?: string | null;
  diagnosis_name?: string | null;
  primary_diagnosis?: { code?: string; name?: string } | null;
}

export interface MedicalRecordListResponse {
  summary?: {
    all: number;
    outpatient: number;
    inpatient: number;
    lab?: number;
    radiology?: number;
  };
  items: MedicalRecordListItem[];
  pagination?: {
    page: number;
    limit: number;
    total_items: number;
    total_pages: number;
  };
}

export interface DiagnosticListItem {
  order_id: string; // MUST stay string to preserve leading zeros (medical-record-ehr SKILL.md)
  type: 'lab' | 'radiology' | string;
  type_label?: string;
  title?: string;
  exam_name?: string;
  patient_id?: number | string;
  patient_name?: string;
  exam_date?: string;
  registered_dttm?: string;
  ordered_dttm?: string;
  status?: string;
}

export interface DiagnosticListResponse {
  summary?: {
    all: number;
    lab: number;
    radiology: number;
  };
  items: DiagnosticListItem[];
  pagination?: {
    page: number;
    limit: number;
    total_items: number;
    total_pages: number;
  };
}
