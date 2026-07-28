export type DependentPilgrimLabel = 'Baby' | 'Kind' | 'Afhankelijke';

/**
 * Maps a booking_pilgrims.person_type_label value to the short Dutch label
 * shown for a dependent pilgrim in the organizer dashboard (badge on the
 * overview list, label on the profile page). Matching is case-insensitive
 * and substring-based, e.g. "Baby (0-1 jaar)" -> "Baby".
 */
export function mapPersonTypeLabelToDependentLabel(
  personTypeLabel: string | null | undefined,
): DependentPilgrimLabel {
  const normalized = (personTypeLabel ?? '').toLowerCase();

  if (normalized.includes('baby')) {
    return 'Baby';
  }
  if (normalized.includes('kind')) {
    return 'Kind';
  }
  return 'Afhankelijke';
}
