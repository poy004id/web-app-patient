import dayjs from 'dayjs';
import type { ActiveAppointment } from '@/lib/api/types';
import { toIsoDateOnly } from './format';

export function isBpjsAppointment(appt?: ActiveAppointment | null): boolean {
  if (!appt) return false;
  if (appt.is_bpjs === true) return true;
  if (appt.payplan_parent_id === 57 || appt.payplan_parent_id === 70) return true;
  if (appt.payplan_label && appt.payplan_label.toLowerCase().includes('bpjs')) return true;
  return false;
}

export function isPendingAppointment(appt?: ActiveAppointment | null): boolean {
  if (!appt) return false;
  return Boolean(
    appt.is_pending ||
      appt.status === 'Menunggu Verifikasi Admisi' ||
      (appt.registration_id && !appt.patient_id),
  );
}

/**
 * Hospital SOP (bpjs-appointment SKILL.md §5.D):
 * - BPJS patients MUST NOT self-cancel (button hidden completely).
 * - Non-BPJS patients may cancel up to H-1 (visit date strictly after today).
 */
export function canSelfCancelAppointment(
  appt?: ActiveAppointment | null,
  featureEnabled = true,
  todayIso = dayjs().format('YYYY-MM-DD'),
): boolean {
  if (!appt || !featureEnabled) return false;
  if (isBpjsAppointment(appt)) return false;
  if (isPendingAppointment(appt)) return false;
  const visitIso = toIsoDateOnly(appt.queue_date || appt.admission_dt || appt.date_str);
  if (!visitIso) return false;
  return visitIso > todayIso;
}

/**
 * Hospital SOP (bpjs-appointment SKILL.md §5.B):
 * - Reschedule allowed up to H-1 (visit date strictly after today).
 */
export function canRescheduleAppointment(
  appt?: ActiveAppointment | null,
  featureEnabled = true,
  todayIso = dayjs().format('YYYY-MM-DD'),
): boolean {
  if (!appt || !featureEnabled) return false;
  if (isPendingAppointment(appt)) return false;
  const visitIso = toIsoDateOnly(appt.queue_date || appt.admission_dt || appt.date_str);
  if (!visitIso) return false;
  return visitIso > todayIso;
}

/**
 * Computes valid date bounds for rescheduling:
 * - BPJS Directional Lock: ONLY backward (minDate = currentVisitDate + 1 day, maxDate = referral expiry if present).
 * - Non-BPJS: minDate = today + 1 day (H+1).
 */
export function getRescheduleDateBounds(
  appt?: ActiveAppointment | null,
  todayIso = dayjs().format('YYYY-MM-DD'),
): { minDate: string; maxDate: string | null; isBpjsDirectionalLock: boolean } {
  const isBpjs = isBpjsAppointment(appt);
  const currentVisit = toIsoDateOnly(appt?.queue_date || appt?.admission_dt || appt?.date_str);
  const tomorrow = dayjs(todayIso).add(1, 'day').format('YYYY-MM-DD');

  if (isBpjs && currentVisit) {
    const nextAfterVisit = dayjs(currentVisit).add(1, 'day').format('YYYY-MM-DD');
    const minDate = nextAfterVisit > tomorrow ? nextAfterVisit : tomorrow;
    const maxDate = toIsoDateOnly(appt?.rujukan_expire_dt) || null;
    return { minDate, maxDate, isBpjsDirectionalLock: true };
  }

  return {
    minDate: tomorrow,
    maxDate: null,
    isBpjsDirectionalLock: false,
  };
}
