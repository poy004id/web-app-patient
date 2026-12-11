/**
 * UU PDP compliant masking utilities — 1:1 parity with RSA-Online utils/maskUtils.ts
 */

export const maskName = (name?: string | null): string => {
  if (!name) return '-';
  return name
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 2) return word[0] ? word[0] + '*' : '*';
      return word.slice(0, 2) + '*'.repeat(Math.max(1, word.length - 2));
    })
    .join(' ');
};

export const maskCardNumber = (num?: string | null): string => {
  if (!num || num.length < 8) return num || '-';
  const first = num.slice(0, 4);
  const last = num.slice(-4);
  const middleLen = Math.max(2, num.length - 8);
  return `${first}${'*'.repeat(middleLen)}${last}`;
};

export const maskNik = (nik?: string | null): string => {
  if (!nik || nik.length < 10) return nik || '-';
  const first = nik.slice(0, 6);
  const last = nik.slice(-4);
  const middleLen = Math.max(2, nik.length - 10);
  return `${first}${'*'.repeat(middleLen)}${last}`;
};

export const maskPhone = (phone?: string | null): string => {
  if (!phone) return '-';
  const clean = phone.replace(/[-\s]/g, '');
  if (clean.length < 8) return '****' + clean.slice(-2);

  if (clean.startsWith('+62')) {
    const rest = clean.slice(3);
    return `+62 ${rest.slice(0, 3)}-****-${rest.slice(-4)}`;
  }

  if (clean.startsWith('62')) {
    const rest = clean.slice(2);
    return `+62 ${rest.slice(0, 3)}-****-${rest.slice(-4)}`;
  }

  return `${clean.slice(0, 4)}-****-${clean.slice(-4)}`;
};

export const maskRm = (rm?: string | null): string => {
  if (!rm) return '-';
  const clean = rm.trim();
  if (!/\d/.test(clean)) return clean;
  return `••••${clean.slice(-4)}`;
};

export const maskEmail = (email?: string | null): string => {
  if (!email) return '-';
  const clean = email.trim();
  const at = clean.lastIndexOf('@');
  if (at < 1) return '•••';
  const local = clean.slice(0, at);
  const keep = local.length > 2 ? 2 : 1;
  return `${local.slice(0, keep)}•••${clean.slice(at)}`;
};

/**
 * Normalizes Indonesian phone input to E.164 (+62812...) matching RSA-Online auth endpoints.
 */
export const normalizeIndonesianPhone = (rawInput: string, dialCode = '+62'): string => {
  const digits = rawInput.replace(/\D/g, '');
  if (!digits) return '';
  if (dialCode === '+62') {
    if (digits.startsWith('62')) return `+${digits}`;
    if (digits.startsWith('0')) return `+62${digits.slice(1)}`;
    return `+62${digits}`;
  }
  return `${dialCode}${digits.replace(/^0+/, '')}`;
};
