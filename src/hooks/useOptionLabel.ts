'use client';

import { useTranslations } from 'next-intl';

import { optionLabel, type OptionList } from '@/lib/i18n/option-labels';

/** Card #703: `label(list, storedValue)` gives the label of a stored option value in the active language. */
export function useOptionLabel(): (list: OptionList, storedValue: string) => string {
  const translate = useTranslations('options');
  return (list, storedValue) => optionLabel(list, storedValue, translate);
}
