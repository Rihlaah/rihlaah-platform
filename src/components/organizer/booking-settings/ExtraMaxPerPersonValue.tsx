'use client';

import { useTranslations } from 'next-intl';

import {
  type ExtraLimitFields,
  resolveMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';

/** Read-only "Maximaal per persoon" of an extra (card #795). */
export default function ExtraMaxPerPersonValue({ extra }: { extra: ExtraLimitFields }) {
  const translate = useTranslations('trips.categories.ui');
  return <>{resolveMaxPerPerson(extra) ?? translate('unlimited')}</>;
}
