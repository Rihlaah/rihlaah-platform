// Card #683 finding 2026-12-11: season slugs lost their month (hadj-mei-2027 -> hadj-2027,
// backend migration 20261211040021). Links that were already shared still carry the month.

const MONTH_SLUG =
  /^(.+)-(?:januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)-(\d{4})(-\d+)?$/;

/** "hadj-mei-2027" -> "hadj-2027", "hadj-mei-2027-2" -> "hadj-2027-2"; null for any other slug. */
export function seasonSlugWithoutMonth(slug: string): string | null {
  const match = MONTH_SLUG.exec(slug);
  return match ? `${match[1]}-${match[2]}${match[3] ?? ''}` : null;
}
