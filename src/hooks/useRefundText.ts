'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import { type RefundText } from '@/lib/booking-refund/refund-text';
import { useAppLocale } from '@/hooks/useAppLocale';

/** Card #703: the language of the refund screens' plain-text helpers. */
export function useRefundText(): RefundText {
  const translate = useTranslations('bookings.refund');
  const locale = useAppLocale();
  return useMemo(() => ({ translate, locale }), [translate, locale]);
}
