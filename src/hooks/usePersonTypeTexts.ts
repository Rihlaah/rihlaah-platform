import { useTranslations } from 'next-intl';

import {
  type PersonTypeSource,
  type PersonTypeTexts,
  personTypeTexts,
} from '@/lib/booking-settings/person-type-display';

// Card #703: no 'use client' here on purpose, like useMoney: next-intl's
// useTranslations works in a server component and in a client component.

/** `texts(person)` gives the name, description and singular label to show. */
export function usePersonTypeTexts(): (person: PersonTypeSource) => PersonTypeTexts {
  const translate = useTranslations('public.booking.personTypes');
  return (person) => personTypeTexts(person, translate);
}
