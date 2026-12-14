/**
 * Validates post-login redirect paths to prevent open-redirect vulnerabilities.
 * Only permits relative internal paths starting with a single `/` (never `//` or external URLs).
 */
export function sanitizeNextPath(raw?: string | null, fallback = '/'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}
