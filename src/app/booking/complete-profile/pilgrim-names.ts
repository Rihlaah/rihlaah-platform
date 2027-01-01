import { withoutPlaceholderName } from '@/lib/services/booking/completion-person-values';

import type { BookingPilgrim, PilgrimFormData } from './CompleteProfilePilgrimCard';

type FormDataById = Record<string, PilgrimFormData>;

/** The name as typed in the form, else as stored, else `fallbackName`. */
export function resolvePilgrimDisplayName(
  pilgrim: BookingPilgrim,
  formData: FormDataById,
  fallbackName: string,
): string {
  const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);
  const liveName = `${pilgrimData.firstName || ''} ${pilgrimData.lastName || ''}`.trim();
  if (liveName) {
    return liveName;
  }
  const dbFirst = withoutPlaceholderName(pilgrim.first_name);
  const dbLast = withoutPlaceholderName(pilgrim.last_name);
  return `${dbFirst} ${dbLast}`.trim() || fallbackName;
}
