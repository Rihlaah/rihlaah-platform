// How stored values of a booking person are read back into the complete-profile form.

/** A name the organizer left open ("Mede-reiziger", "(nog invullen)") is an empty field. */
export function withoutPlaceholderName(name: string | null | undefined): string {
  if (!name) {
    return '';
  }
  const trimmedName = name.trim();
  if (
    trimmedName === 'Mede-reiziger' ||
    trimmedName === '(nog invullen)' ||
    trimmedName === '(Nog invullen)'
  ) {
    return '';
  }
  return trimmedName;
}

export function parseMedicalConditions(medisch: string | null): string[] {
  if (!medisch) {
    return [];
  }
  try {
    const parsed = JSON.parse(medisch);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}
