import type { PersonTypeConfig } from '@/lib/types/person-type';

export interface PersonTypeLine {
  label: string;
  quantity: number;
  unitAmount: number;
  lineTotal: number;
  kind: 'fixed' | 'discount';
}

function travelerCountForName(travelers: Record<string, number>, name: string): number {
  const target = name.trim().toLowerCase();
  const match = Object.entries(travelers).find(([key]) => key.trim().toLowerCase() === target);
  return match?.[1] ?? 0;
}

function buildLine(personType: PersonTypeConfig, quantity: number): PersonTypeLine | null {
  const rule = personType.price_rule;
  if (quantity <= 0 || (rule.kind !== 'fixed' && rule.kind !== 'discount')) {
    return null;
  }
  const sign = rule.kind === 'discount' ? -1 : 1;
  return {
    label: personType.label_singular ?? personType.name,
    quantity,
    unitAmount: rule.amount,
    lineTotal: sign * quantity * rule.amount,
    kind: rule.kind,
  };
}

/**
 * One line per person type with a `fixed` or `discount` rule and a booked
 * count > 0. Fixed lines come first (config order), then discount lines
 * (config order) — mirrors how an invoice adds charges before discounts.
 */
export function buildPersonTypeLines(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): PersonTypeLine[] {
  const lines = personTypes
    .map((personType) => buildLine(personType, travelerCountForName(travelers, personType.name)))
    .filter((line): line is PersonTypeLine => line !== null);
  const fixedLines = lines.filter((line) => line.kind === 'fixed');
  const discountLines = lines.filter((line) => line.kind === 'discount');
  return [...fixedLines, ...discountLines];
}
