import type { ClinicSchedule, LinkedPatient } from '@/lib/api/types';

export type PayerType = 'umum' | 'bpjs';

export type ConsentTemplateCode =
  | 'mobile-general-consent'
  | 'mobile-executive-consent'
  | 'mobile-bpjs-consent'
  | 'mobile-private-insurance';

export function getConsentTemplateCode(
  payplanParentId?: string | number | null,
  payplanId?: string | number | null,
): ConsentTemplateCode {
  const parentStr = String(payplanParentId ?? '');
  const idStr = String(payplanId ?? '');

  if (parentStr === '1' || idStr === '1' || idStr === '96' || idStr === '167') {
    return 'mobile-general-consent';
  }
  if (idStr === '176') {
    return 'mobile-executive-consent';
  }
  if (parentStr === '57' || parentStr === '70' || idStr === '102' || idStr === '103') {
    return 'mobile-bpjs-consent';
  }
  return 'mobile-private-insurance';
}

export function isPendingPatientKey(id?: string | number | null): boolean {
  return typeof id === 'string' && id.startsWith('tmp-');
}

export function extractRegistrationId(p?: LinkedPatient | null): number | null {
  if (!p) return null;
  if (typeof p.registrationId === 'number' && p.registrationId > 0) return p.registrationId;
  if (typeof p.id === 'string' && p.id.startsWith('tmp-')) {
    const n = Number(p.id.slice(4));
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

export function extractNumericPatientId(p?: LinkedPatient | null): number | null {
  if (!p) return null;
  const candidate = p.patientId ?? p.patient_id ?? (!isPendingPatientKey(p.id) ? p.id : null);
  const n = Number(candidate);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function isRejectedPatient(p: LinkedPatient): boolean {
  const st = (p.registrationStatus || p.status || '').toLowerCase();
  return st.includes('reject') || st.includes('tolak');
}

export interface BpjsReferralSelection {
  insRefNumber: string;
  bpjsCardNo: string;
  poliKode: string;
  poliNama: string;
  faskesPerujuk: string;
  diagnosa: string;
  berlakuSampai: string;
  isOfflineUpload: boolean;
  payplanParentId?: number;
  payplanId?: number;
  kartubpjsDataUri?: string;
  suratrujukanDataUri?: string;
}

export interface BookingDraft {
  patient: LinkedPatient;
  payer: PayerType;
  schedule: ClinicSchedule;
  selectedDate: string; // YYYY-MM-DD
  referral: BpjsReferralSelection | null;
  selectedOrgId?: string | null;
  scheduleMode?: 'poli' | 'dokter';
}

export interface BookingSuccessResult {
  admissionId?: string;
  bookingCode: string;
  noAntrean: string;
  doctorName: string;
  clinicName: string;
  dateStr: string;
  jamPraktik: string;
  patientName: string;
  patientRm: string;
  payplanLabel: string;
  isBpjs: boolean;
  isPending: boolean;
  message?: string;
}

const DRAFT_KEY = 'rsa_booking_draft_v1';
const RESULT_KEY = 'rsa_booking_result_v1';

export function saveBookingDraft(draft: BookingDraft): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

export function loadBookingDraft(): BookingDraft | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BookingDraft;
  } catch {
    return null;
  }
}

export function clearBookingDraft(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(DRAFT_KEY);
}

export function saveBookingResult(result: BookingSuccessResult): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(RESULT_KEY, JSON.stringify(result));
}

export function loadBookingResult(): BookingSuccessResult | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(RESULT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BookingSuccessResult;
  } catch {
    return null;
  }
}

/**
 * Compresses an uploaded image in the browser to <= 1280px JPEG Data URI
 * so offline BPJS document uploads never trigger HTTP 413 Payload Too Large.
 */
export function compressImageToDataUri(file: File, maxDimension = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal menyiapkan kanvas kompresi gambar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
