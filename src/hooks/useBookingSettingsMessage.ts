'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { translateBookingSettingsMessage } from '@/lib/booking-settings/category-messages';

/** Card #703: shows a booking-settings validation or save message in the active language. */
export function useBookingSettingsMessage(): (message: string) => string {
  const categories = useTranslations('trips.categories.messages');
  const backend = useTranslations('trips.categories.backend');
  const personType = useTranslations('trips.personTypeMessages');
  return useCallback(
    (message: string) =>
      translateBookingSettingsMessage(message, { categories, backend, personType }),
    [categories, backend, personType],
  );
}
