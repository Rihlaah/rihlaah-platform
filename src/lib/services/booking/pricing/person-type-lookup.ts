import type { PersonTypeConfig, PriceRule } from '@/lib/types/person-type';

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/** Exact match on the person-type name after trim + lowercase. */
export function personTypeByName(
  personTypes: PersonTypeConfig[],
  name: string,
): PersonTypeConfig | undefined {
  const target = normalizeName(name);
  return personTypes.find((personType) => normalizeName(personType.name) === target);
}

/** An unrecognized traveler name defaults to 1 room place (today's baseline). */
export function roomPlacesFor(personTypes: PersonTypeConfig[], name: string): number {
  return personTypeByName(personTypes, name)?.room_places ?? 1;
}

/** An unrecognized traveler name defaults to the `none` price rule. */
export function priceRuleFor(personTypes: PersonTypeConfig[], name: string): PriceRule {
  return personTypeByName(personTypes, name)?.price_rule ?? { kind: 'none' };
}
