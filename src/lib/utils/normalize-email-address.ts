/** Pilgrim e-mail addresses are stored trimmed and lower-cased. */
export function normalizeEmailAddress(email: string): string {
  return email.trim().toLowerCase();
}
