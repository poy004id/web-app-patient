const STORAGE_KEY = 'rsa_pin_unlocked_until';

/** Step-up PIN verification remains valid per browser tab for 15 minutes. */
export const PIN_STEPUP_TTL_MS = 15 * 60 * 1000;

export function markPinVerified(now = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, String(now + PIN_STEPUP_TTL_MS));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function isPinVerified(now = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const expiresAt = Number(raw);
    if (!Number.isFinite(expiresAt) || expiresAt <= now) {
      sessionStorage.removeItem(STORAGE_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function clearPinVerification(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
