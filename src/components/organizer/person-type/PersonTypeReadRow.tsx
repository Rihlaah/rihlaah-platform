import { PERSON_TYPE_CATEGORY_OPTIONS } from '@/lib/booking-settings/booking-categories';

import type { PersonTypeConfigInput, PriceRule } from '@/lib/types/person-type';

function formatWholeOrCentsEuro(amount: number): string {
  const hasCents = Math.round(amount * 100) % 100 !== 0;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Dutch, human-readable summary of a price rule for the read-only Personen table. */
export function formatPriceRule(rule: PriceRule | undefined): string {
  if (!rule || rule.kind === 'none') {
    return 'Kamerprijs';
  }
  const amountLabel = formatWholeOrCentsEuro(rule.amount);
  return rule.kind === 'fixed' ? `Vaste prijs ${amountLabel}` : `Korting ${amountLabel}`;
}

function ReadOnlyToggle({ active }: { active: boolean }) {
  return (
    <div className={`h-6 w-11 rounded-full ${active ? 'bg-yellow-400' : 'bg-gray-200'}`}>
      <div
        className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${active ? 'translate-x-5' : ''}`}
      />
    </div>
  );
}

function formatCategory(person: PersonTypeConfigInput): string {
  return (
    PERSON_TYPE_CATEGORY_OPTIONS.find((option) => option.value === person.category)?.label ?? '-'
  );
}

function formatAgeRange(person: PersonTypeConfigInput): string {
  if (person.min_age === undefined || person.min_age === null) {
    return '-';
  }
  return person.max_age === undefined || person.max_age === null
    ? `vanaf ${person.min_age} jaar`
    : `${person.min_age} t/m ${person.max_age} jaar`;
}

export interface PersonTypeReadRowProps {
  person: PersonTypeConfigInput;
  index: number;
  /** Matches PersonTypeEditRow: org settings shows Actief, trip override does not. */
  showActiveColumn?: boolean;
}

/** One read-only `<tr>` for a person type: Volgorde | Naam | Omschrijving | Categorie | Leeftijd | Prijsregel | Bezetting [| Actief]. */
export default function PersonTypeReadRow({
  person,
  index,
  showActiveColumn = false,
}: PersonTypeReadRowProps) {
  return (
    <tr className="border-b border-gray-100">
      <td className="px-4 py-2 text-gray-600">{person.sortOrder ?? person.order ?? index + 1}</td>
      <td className="px-4 py-2 text-gray-600">{person.name || '-'}</td>
      <td className="px-4 py-2 text-gray-600">{person.description || '-'}</td>
      <td className="px-4 py-2 text-gray-600">{formatCategory(person)}</td>
      <td className="px-4 py-2 text-gray-600">{formatAgeRange(person)}</td>
      <td className="px-4 py-2 text-gray-600">{formatPriceRule(person.price_rule)}</td>
      <td className="px-4 py-2 text-gray-600">{person.room_places ?? 1}</td>
      {showActiveColumn && (
        <td className="px-4 py-2 text-gray-600">
          <ReadOnlyToggle active={person.active !== false} />
        </td>
      )}
    </tr>
  );
}
