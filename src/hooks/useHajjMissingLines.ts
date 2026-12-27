'use client';

import { useTranslations } from 'next-intl';

import { missingKeyOf } from '@/lib/services/hajj-dashboard/missing-labels';
import { formatDateNumeric } from '@/lib/utils/date-time';

import type { HajjMissingDetail } from '@/lib/services/hajj-conversion/conversion-types';

export interface HajjMissingLine {
  id: string;
  name: string;
  /** Whose it is: a traveller, or the registration as a whole. */
  note: string;
}

/** Codes that need a sentence of their own instead of the name of a field. */
const EXPLAINED: Record<string, 'status' | 'duplicatePilgrim'> = {
  STATUS_NOT_PACKAGE_BOUGHT: 'status',
  DUPLICATE_PILGRIM: 'duplicatePilgrim',
};

/** Card #764: what stops a conversion, in words, with whose it is. */
export function useHajjMissingLines(): (missing: HajjMissingDetail[]) => HajjMissingLine[] {
  const field = useTranslations('hajj.dashboard.missing');
  const translate = useTranslations('hajj.dashboard.conversion');

  const labelOf = (item: HajjMissingDetail) => {
    const explained = EXPLAINED[item.code];
    if (explained) {
      return translate(explained);
    }
    return item.expiryDate
      ? field('passportValidityUntil', { date: formatDateNumeric(item.expiryDate) })
      : field(missingKeyOf(item));
  };
  const ownerOf = ({ personName, sortOrder }: HajjMissingDetail) => {
    if (personName) {
      return personName;
    }
    return sortOrder ? translate('companion', { number: sortOrder }) : translate('registration');
  };

  return (missing) => {
    const lines = missing.map((item) => {
      const line = { name: labelOf(item), note: ownerOf(item) };
      return { ...line, id: `${line.name}|${line.note}` };
    });
    return [...new Map(lines.map((line) => [line.id, line])).values()];
  };
}
