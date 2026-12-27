'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { formatDateNumeric } from '@/lib/utils/date-time';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { HajjPilgrimRegistration } from '@/lib/repositories/hajj-pilgrim-repository';

const CELL = 'px-6 py-4 whitespace-nowrap text-gray-900';

/** Card #764: a Hajj registration among the bookings of a pilgrim. It was paid through Nusuk. */
export default function HajjPilgrimRegistrationRow({
  registration,
}: {
  registration: HajjPilgrimRegistration;
}) {
  const translate = useTranslations('pilgrims.detail');
  const locale = useAppLocale();
  const { id, registrationNumber, createdAt, trip } = registration;
  return (
    <tr className="hover:bg-gray-50">
      <td className={CELL}>{formatDateNumeric(createdAt, undefined, locale)}</td>
      <td className={CELL}>
        <Link href={hajjRegistrationDashboardPath(id)} className="underline">
          <bdi>{registrationNumber}</bdi>
        </Link>
      </td>
      <td className={CELL}>
        {trip ? (
          <Link href={`/dashboard/organisator/reizen/${trip.id}`} className="underline">
            {trip.name}
          </Link>
        ) : (
          translate('values.unknown')
        )}
      </td>
      <td className={CELL}>{translate('bookings.hajjAssigned')}</td>
      <td className={CELL}>{translate('bookings.hajjPayment')}</td>
      <td className={CELL} />
    </tr>
  );
}
