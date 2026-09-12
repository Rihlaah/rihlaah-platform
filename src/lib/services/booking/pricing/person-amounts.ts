import { priceRuleFor } from './person-type-lookup';

import type { PersonTypeConfig } from '@/lib/types/person-type';

function sumByRuleKind(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
  kind: 'fixed' | 'discount',
): number {
  return Object.entries(travelers).reduce((total, [name, count]) => {
    const rule = priceRuleFor(personTypes, name);
    return rule.kind === kind ? total + count * rule.amount : total;
  }, 0);
}

/** Σ count × amount for every traveler whose person type has a `fixed` price rule. */
export function computePersonsAmount(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): number {
  return sumByRuleKind(travelers, personTypes, 'fixed');
}

/** Σ count × amount for every traveler whose person type has a `discount` price rule. */
export function computePersonsDiscount(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): number {
  return sumByRuleKind(travelers, personTypes, 'discount');
}
