/**
 * Card #752: a baby does not speak yet, so nobody is asked which languages it speaks. The category is
 * the one frozen on the booked person, the same one the database checks.
 */
export function isAskedForLanguages(person: { person_type_category?: unknown }): boolean {
  return person.person_type_category !== 'infant';
}
