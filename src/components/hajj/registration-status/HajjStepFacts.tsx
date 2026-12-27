'use client';

import { useTranslations } from 'next-intl';

import { HAJJ_ROOM_TYPES } from '@/lib/validations/hajj-package.schema';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { ReactNode } from 'react';

const EMPTY = '-';

interface FactLine {
  key: 'package' | 'trip' | 'roomType' | 'reportedCount' | 'reportedAt' | 'details';
  value: ReactNode;
}

function useRoomTypeText({ roomType, persons }: HajjRegistrationDetail): string {
  const translate = useTranslations('hajjSeasons.packages.roomTypes');
  const chosen = persons.map((person) => person.roomType ?? roomType);
  return HAJJ_ROOM_TYPES.filter((type) => type === roomType || chosen.includes(type))
    .map((type) => translate(type))
    .join(', ');
}

/** Card #764: the package and the details at a glance; once complete also the trip and the room. */
export default function HajjStepFacts({ registration }: { registration: HajjRegistrationDetail }) {
  const translate = useTranslations('hajj.dashboard');
  const roomType = useRoomTypeText(registration);
  const { packageName, packageTripName, detailsState, packageReportedAt } = registration;
  if (!packageName) {
    return null;
  }
  const middle: FactLine[] =
    detailsState === 'complete'
      ? [
          { key: 'trip', value: packageTripName ?? translate('next.fact.noTrip') },
          { key: 'roomType', value: roomType || EMPTY },
        ]
      : [
          {
            key: 'reportedCount',
            value: translate('next.fact.travellers', { count: registration.travellerCount }),
          },
          {
            key: 'reportedAt',
            value: packageReportedAt ? (
              <LocalDateTime value={packageReportedAt} format="date" />
            ) : (
              EMPTY
            ),
          },
        ];
  const facts: FactLine[] = [
    { key: 'package', value: packageName },
    ...middle,
    { key: 'details', value: detailsState ? translate(`steps.state.${detailsState}`) : EMPTY },
  ];
  return (
    <dl className="grid grid-cols-2 gap-4 rounded-xl bg-gray-50 p-5 sm:grid-cols-4">
      {facts.map(({ key, value }) => (
        <div key={key} className="min-w-0">
          <dt className="text-sm text-gray-600">{translate(`next.fact.${key}`)}</dt>
          <dd className="font-semibold break-words text-gray-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
