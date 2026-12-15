'use client';

import { useTranslations } from 'next-intl';

import { personTypeCategoryLabel } from '@/lib/booking-settings/booking-categories';
import { dutchText } from '@/lib/i18n/dutch-text';
import { formatNumber } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { PersonTypeConfigInput, PriceRule } from '@/lib/types/person-type';

function formatWholeOrCentsEuro(amount: number, locale: EnabledLocale): string {
  const hasCents = Math.round(amount * 100) % 100 !== 0;
  return formatNumber(amount, locale, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

/**
 * Human-readable summary of a price rule for the read-only Personen table, in
 * Dutch unless a translator (namespace trips.categories) and locale are given.
 */
export function formatPriceRule(
  rule: PriceRule | undefined,
  translate: Translate = dutchText('trips.categories'),
  locale: EnabledLocale = 'nl',
): string {
  if (!rule || rule.kind === 'none') {
    return translate('priceKind.none');
  }
  const amount = formatWholeOrCentsEuro(rule.amount, locale);
  return translate(`priceRule.${rule.kind}`, { amount });
}

function ReadOnlyToggle({ active }: { active: boolean }) {
  return (
    <div className={`h-6 w-11 rounded-full ${active ? 'bg-yellow-400' : 'bg-gray-200'}`}>
      <div
        className={`ms-0.5 mt-0.5 h-5 w-5 rounded-full bg-white transition-transform ${active ? 'translate-x-5 rtl:-translate-x-5' : ''}`}
      />
    </div>
  );
}

function formatAgeRange(person: PersonTypeConfigInput, translate: Translate): string {
  if (person.min_age === undefined || person.min_age === null) {
    return '-';
  }
  return person.max_age === undefined || person.max_age === null
    ? translate('ui.ageFrom', { min: person.min_age })
    : translate('ui.ageRange', { min: person.min_age, max: person.max_age });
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
  const translate = useTranslations('trips.categories');
  const locale = useAppLocale();
  return (
    <tr className="border-b border-gray-100">
      <td className="px-4 py-2 text-gray-600">{person.sortOrder ?? person.order ?? index + 1}</td>
      <td className="px-4 py-2 text-gray-600">{person.name || '-'}</td>
      <td className="px-4 py-2 text-gray-600">{person.description || '-'}</td>
      <td className="px-4 py-2 text-gray-600">
        {personTypeCategoryLabel(person.category, translate)}
      </td>
      <td className="px-4 py-2 text-gray-600">{formatAgeRange(person, translate)}</td>
      <td className="px-4 py-2 text-gray-600">
        {formatPriceRule(person.price_rule, translate, locale)}
      </td>
      <td className="px-4 py-2 text-gray-600">{person.room_places ?? 1}</td>
      {showActiveColumn && (
        <td className="px-4 py-2 text-gray-600">
          <ReadOnlyToggle active={person.active !== false} />
        </td>
      )}
    </tr>
  );
}
