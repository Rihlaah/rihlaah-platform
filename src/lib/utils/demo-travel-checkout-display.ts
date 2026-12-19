// Demo Travel checkout template: the display texts of the checkout, as the demotravel.nl site shows them
// for the same trip. Display only: prices and booking rules stay in the shared booking engine.

import type { ExtraItem } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import type { PersonTypeConfig } from '@/lib/types/person-type';

// "2 t/m 11 jaar", "Vanaf 12 jaar", "T/m 6 jaar", else the organization's own description.
export function personAgeLabel(
  person: Pick<PersonTypeConfig, 'min_age' | 'max_age' | 'description'>,
): string {
  const minAge = person.min_age ?? null;
  const maxAge = person.max_age ?? null;
  if (minAge !== null && maxAge !== null) {
    return `${minAge} t/m ${maxAge} jaar`;
  }
  if (minAge !== null) {
    return `Vanaf ${minAge} jaar`;
  }
  if (maxAge !== null) {
    return `T/m ${maxAge} jaar`;
  }
  return person.description ?? '';
}

// The site lists only the extra's own description, never the three text fields.
export function extraFeatures(extra: ExtraItem): string[] {
  const description = extra['description'];
  return typeof description === 'string' && description.length > 0 ? [description] : [];
}

// Why continuing is not possible yet; null when the rooms hold exactly the travellers.
export function placesHint(needed: number, selected: number): string | null {
  if (needed === 0) {
    return 'Selecteer eerst het aantal personen waarvoor u wilt boeken.';
  }
  if (needed === selected) {
    return null;
  }
  const difference = Math.abs(needed - selected);
  const persons = `${difference} ${difference === 1 ? 'persoon' : 'personen'}`;
  return selected < needed
    ? `Kies nog een kamertype voor ${persons}: het aantal personen in de kamers moet gelijk zijn aan het aantal reizigers.`
    : `Het aantal personen in de kamers is ${persons} te veel. Pas de kamerkeuze aan.`;
}

const WHOLE_EURO_FORMATTER = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 });

// "€ 1.900" (cents only when present).
export function formatEuroWhole(amount: number): string {
  return `€ ${WHOLE_EURO_FORMATTER.format(amount)}`;
}

export function roomQuantityLabel(quantity: number): string {
  return `${quantity} ${quantity === 1 ? 'persoon' : 'personen'}`;
}
