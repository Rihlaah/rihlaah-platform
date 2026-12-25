'use client';

import { useTranslations } from 'next-intl';

import { formatCalendarDateRange } from '@/lib/i18n/format';
import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { useAppLocale } from '@/hooks/useAppLocale';

import HajjConversionMissing from './HajjConversionMissing';

import type {
  HajjConversionPreview,
  HajjConversionTrip,
  HajjPreviewPerson,
} from '@/lib/services/hajj-conversion/conversion-types';

function TripLines({ trip }: { trip: HajjConversionTrip }) {
  const locale = useAppLocale();
  return (
    <div>
      <p className="font-semibold text-gray-900">{trip.name}</p>
      {trip.startDate && trip.endDate && (
        <p className="text-sm text-gray-700">
          {formatCalendarDateRange(trip.startDate, trip.endDate, locale)}
        </p>
      )}
    </div>
  );
}

function MatchLines({ match }: { match: HajjPreviewPerson['match'] }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  if (!match) {
    return <p>{translate('newPilgrim')}</p>;
  }
  return (
    <>
      <p>{translate('existingPilgrim', { name: match.name, how: translate(`how.${match.by}`) })}</p>
      {match.nameDiffers && (
        <p className="font-medium text-amber-800">{translate('nameDiffers')}</p>
      )}
    </>
  );
}

function PersonLines({ person }: { person: HajjPreviewPerson }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const rooms = useTranslations('hajjSeasons.packages.roomTypes');
  const { name, isMainApplicant, roomType } = person;
  return (
    <li className="rounded-lg border border-gray-200 p-3 text-sm text-gray-700">
      <p className="font-medium text-gray-900">
        {isMainApplicant ? translate('mainApplicant', { name }) : name}
      </p>
      <p>
        {roomType ? translate('roomType', { roomType: rooms(roomType) }) : translate('noRoomType')}
      </p>
      <MatchLines match={person.match} />
      <p>{translate(person.account === 'own' ? 'ownAccount' : 'linkedAccount')}</p>
      {person.alreadyOnTrip && <p className="font-medium">{translate('alreadyOnTrip')}</p>}
    </li>
  );
}

interface HajjConversionCheckProps {
  preview: HajjConversionPreview;
  converting: boolean;
  error: string | null;
  onConvert: () => void;
}

/** Card #772: what converting would do; it cannot start while something is missing. */
export default function HajjConversionCheck(props: HajjConversionCheckProps) {
  const { preview, converting, error, onConvert } = props;
  const translate = useTranslations('hajj.dashboard.conversion');
  return (
    <div className="flex flex-col gap-4 text-start" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
      <p className="text-gray-700">{translate('lead')}</p>
      {preview.trip && <TripLines trip={preview.trip} />}
      <ul className="flex flex-col gap-2">
        {preview.persons.map((person) => (
          <PersonLines key={person.personId} person={person} />
        ))}
      </ul>
      {preview.missing.length > 0 && <HajjConversionMissing missing={preview.missing} />}
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {converting && <p role="status">{translate('converting')}</p>}
      <button
        type="button"
        onClick={onConvert}
        disabled={converting || preview.missing.length > 0}
        className="self-start rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate('confirm')}
      </button>
    </div>
  );
}
