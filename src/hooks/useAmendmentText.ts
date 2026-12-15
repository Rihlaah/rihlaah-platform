'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import { type AmendmentText } from '@/lib/booking-amendment/amendment-text';
import { useAppLocale } from '@/hooks/useAppLocale';

/** Card #703: the language of the booking-amendment wizard's plain-text helpers. */
export function useAmendmentText(): AmendmentText {
  const translate = useTranslations('bookings.amend');
  const locale = useAppLocale();
  return useMemo(() => ({ translate, locale }), [translate, locale]);
}
