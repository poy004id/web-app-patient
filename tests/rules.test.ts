import { describe, expect, it, vi } from 'vitest';
import {
  canRescheduleAppointment,
  canSelfCancelAppointment,
  getRescheduleDateBounds,
} from '@/lib/utils/appointmentRules';
import { getConsentTemplateCode } from '@/lib/utils/booking';
import { maskEmail, maskNik, maskPhone, maskRm, normalizeIndonesianPhone } from '@/lib/utils/mask';
import { sanitizeNextPath } from '@/lib/utils/navigation';
import {
  clearPinVerification,
  isPinVerified,
  markPinVerified,
  PIN_STEPUP_TTL_MS,
} from '@/lib/utils/pinStepUp';
import {
  deriveActiveConsultations,
  deriveConsultationHistory,
  formatMmSs,
} from '@/lib/utils/telemedicine';

describe('Hospital BPJS & Appointment SOP Rules', () => {
  const today = '2026-12-11';

  it('strictly hides self-cancel for BPJS appointments even before Day-H', () => {
    expect(
      canSelfCancelAppointment(
        { is_bpjs: true, queue_date: '2026-12-15', payplan_label: 'BPJS Kesehatan' },
        true,
        today,
      ),
    ).toBe(false);

    expect(
      canSelfCancelAppointment(
        { payplan_parent_id: 57, queue_date: '2026-12-15' },
        true,
        today,
      ),
    ).toBe(false);
  });

  it('allows self-cancel for Umum up to H-1 and locks on Day-H', () => {
    expect(
      canSelfCancelAppointment(
        { is_bpjs: false, payplan_parent_id: 1, queue_date: '2026-12-12' },
        true,
        today,
      ),
    ).toBe(true);

    expect(
      canSelfCancelAppointment(
        { is_bpjs: false, payplan_parent_id: 1, queue_date: '2026-12-11' },
        true,
        today,
      ),
    ).toBe(false);
  });

  it('enforces BPJS Directional Lock (reschedule backward only >= visitDate + 1)', () => {
    const bounds = getRescheduleDateBounds(
      {
        is_bpjs: true,
        queue_date: '2026-12-15',
        rujukan_expire_dt: '2027-01-20',
      },
      today,
    );
    expect(bounds.isBpjsDirectionalLock).toBe(true);
    expect(bounds.minDate).toBe('2026-12-16');
    expect(bounds.maxDate).toBe('2027-01-20');

    expect(canRescheduleAppointment({ is_bpjs: true, queue_date: '2026-12-15' }, true, today)).toBe(true);
    expect(canRescheduleAppointment({ is_bpjs: true, queue_date: '2026-12-11' }, true, today)).toBe(false);
  });

  it('maps payplan IDs to official SIMRS Informed Consent template codes', () => {
    expect(getConsentTemplateCode(1, 96)).toBe('mobile-general-consent');
    expect(getConsentTemplateCode(57, 102)).toBe('mobile-bpjs-consent');
    expect(getConsentTemplateCode(57, 176)).toBe('mobile-executive-consent');
  });
});

describe('UU PDP Masking & Indonesian Phone Normalization', () => {
  it('masks NIK, RM, phone, and email consistently with RSA-Online', () => {
    expect(maskNik('3401051304930002')).toBe('340105******0002');
    expect(maskRm('01234521')).toBe('••••4521');
    expect(maskPhone('+6281234567890')).toBe('+62 812-****-7890');
    expect(maskEmail('budi.santoso@ugm.ac.id')).toBe('bu•••@ugm.ac.id');
  });

  it('normalizes local 08xx / 8xx / 628xx numbers to E.164 +62', () => {
    expect(normalizeIndonesianPhone('0812-3456-7890')).toBe('+6281234567890');
    expect(normalizeIndonesianPhone('81234567890')).toBe('+6281234567890');
    expect(normalizeIndonesianPhone('+62 812 3456 7890')).toBe('+6281234567890');
  });

  it('prevents open redirects via sanitizeNextPath', () => {
    expect(sanitizeNextPath('/daftar-periksa?preset=true')).toBe('/daftar-periksa?preset=true');
    expect(sanitizeNextPath('https://evil.example.com')).toBe('/');
    expect(sanitizeNextPath('//evil.example.com/phish')).toBe('/');
    expect(sanitizeNextPath('/\\evil.example.com')).toBe('/');
    expect(sanitizeNextPath(null)).toBe('/');
  });
});

describe('Smart Step-Up PIN Verification Window', () => {
  it('stays valid for 15 minutes, expires automatically, and clears on logout', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    vi.stubGlobal('window', {});
    vi.stubGlobal('sessionStorage', mockStorage);

    try {
      const t0 = 1_700_000_000_000;
      expect(isPinVerified(t0)).toBe(false);

      markPinVerified(t0);
      expect(isPinVerified(t0 + 1_000)).toBe(true);
      expect(isPinVerified(t0 + PIN_STEPUP_TTL_MS - 1)).toBe(true);
      expect(isPinVerified(t0 + PIN_STEPUP_TTL_MS)).toBe(false);

      markPinVerified(t0);
      clearPinVerification();
      expect(isPinVerified(t0 + 1_000)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Telemedicine Consultation Lifecycle Rules', () => {
  const now = new Date('2026-12-14T10:00:00.000Z').getTime();

  it('orders active consultations (payment > chat > waiting) and ignores expired/legacy rooms', () => {
    const active = deriveActiveConsultations(
      [
        {
          id: 1,
          patient_id: 10,
          doctor_emp_id: 100,
          status: 'pending_doctor',
          is_free: false,
          price: 150000,
          created_at: '2026-12-14T09:58:00.000Z',
          expires_at: '2026-12-14T10:05:00.000Z',
        },
        {
          id: 2,
          patient_id: 10,
          doctor_emp_id: 101,
          status: 'accepted_waiting_payment',
          is_free: false,
          price: 175000,
          created_at: '2026-12-14T09:50:00.000Z',
          expires_at: '2026-12-14T10:10:00.000Z',
        },
        {
          id: 3,
          patient_id: 10,
          doctor_emp_id: 102,
          status: 'active',
          is_free: false,
          room_id: 'room-3',
          created_at: '2026-12-14T09:40:00.000Z',
          expires_at: '2026-12-14T09:55:00.000Z',
        },
      ],
      [
        {
          roomId: 'room-3',
          roomName: 'dr. Budi',
          status: 'active',
          patientId: 10,
          patientName: 'Pasien A',
          doctorName: 'dr. Budi',
          consultExpiresAt: '2026-12-14T10:25:00.000Z',
        },
        {
          roomId: 'legacy-room-uuid',
          roomName: 'dr. Lama',
          status: 'active',
          patientId: 10,
          patientName: 'Pasien A',
          doctorName: 'dr. Lama',
          lastMessageTime: '2026-01-01T00:00:00.000Z',
        },
      ],
      now,
    );

    expect(active.map((a) => a.kind)).toEqual(['payment', 'chat', 'waiting']);
  });

  it('classifies unpaid expired requests and archives legacy rooms in history', () => {
    const history = deriveConsultationHistory(
      [
        {
          id: 10,
          patient_id: 1,
          doctor_emp_id: 200,
          status: 'expired',
          is_free: false,
          responded_at: '2026-12-14T09:00:00.000Z',
          created_at: '2026-12-14T08:55:00.000Z',
          expires_at: '2026-12-14T09:15:00.000Z',
        },
      ],
      [
        {
          roomId: 'legacy-1',
          roomName: 'dr. Arsip',
          status: 'closed',
          patientId: 1,
          patientName: 'Pasien A',
          doctorName: 'dr. Arsip',
          lastMessageTime: '2026-11-01T10:00:00.000Z',
        },
      ],
      now,
    );

    expect(history.map((h) => h.status)).toEqual(['unpaid', 'archived']);
    expect(formatMmSs(125)).toBe('02:05');
  });
});
