'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import { type VisaText } from '@/lib/visa/visa-text';
import { useAppLocale } from '@/hooks/useAppLocale';

/** Card #703: the language of the visa board's plain-text helpers. */
export function useVisaText(): VisaText {
  const translate = useTranslations('bookings.visa');
  const locale = useAppLocale();
  return useMemo(() => ({ translate, locale }), [translate, locale]);
}
