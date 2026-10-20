import type { DiscountCodeWithTrips } from '@/lib/types';

export interface DiscountStatusBadge {
  label: string;
  color: string;
}

export function normalizeToStartOfDay(date: Date): Date {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
}

export function buildDiscountStatusBadge(
  code: DiscountCodeWithTrips,
  now: Date,
): DiscountStatusBadge {
  const startsAt = code.starts_at ? normalizeToStartOfDay(new Date(code.starts_at)) : null;
  const expiresAt = code.expires_at ? normalizeToStartOfDay(new Date(code.expires_at)) : null;

  if (code.is_active === false) {
    return { label: 'Gedeactiveerd', color: 'bg-gray-200 text-gray-700' };
  }
  if (expiresAt && now > expiresAt) {
    return { label: 'Verlopen', color: 'bg-gray-100 text-gray-800' };
  }
  if (code.max_uses !== null && code.used_count >= code.max_uses) {
    return { label: 'Limiet bereikt', color: 'bg-red-100 text-red-800' };
  }
  if (startsAt && now < startsAt) {
    return { label: 'Ingepland', color: 'bg-blue-100 text-blue-800' };
  }
  return { label: 'Actief', color: 'bg-green-100 text-green-800' };
}

/** `dd-mm-yyyy`, or `-` when the code has no date. */
export function formatDiscountCodeDate(dateString: string | null): string {
  if (!dateString) {
    return '-';
  }
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
