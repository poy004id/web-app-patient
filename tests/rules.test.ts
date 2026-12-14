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
