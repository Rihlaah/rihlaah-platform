'use client';

import { useTranslations } from 'next-intl';

import { ArrowRight, CircleAlert } from 'lucide-react';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { formatDateNumeric } from '@/lib/utils/date-time';
import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';

import HajjPersonLine from './HajjPersonLine';

import type {
  HajjConversionPreview,
  HajjConversionTrip,
  HajjPreviewPerson,
} from '@/lib/services/hajj-conversion/conversion-types';

const RELATIONSHIPS = ['partner', 'child', 'parent', 'sibling'] as const;
const SEPARATOR = ' · ';

function TripBox({ trip, packageName }: { trip: HajjConversionTrip; packageName: string | null }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const dates =
    trip.startDate &&
    trip.endDate &&
    `${formatDateNumeric(trip.startDate)} – ${formatDateNumeric(trip.endDate)}`;
  const facts = [dates, packageName && translate('packageName', { name: packageName })];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-gray-50 px-4 py-3">
      <div>
        <p className="text-sm text-gray-600">{translate('placedOn')}</p>
        <p className="text-lg font-bold text-gray-900">{trip.name}</p>
      </div>
      <p className="text-gray-700">{facts.filter(Boolean).join(SEPARATOR)}</p>
    </div>
  );
}

function useDescription(preview: HajjConversionPreview) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const main = preview.persons.find((person) => person.isMainApplicant);
  const roleOf = (person: HajjPreviewPerson) =>
    translate(`person.${RELATIONSHIPS.find((known) => known === person.relationship) ?? 'other'}`);
  const accountOf = (person: HajjPreviewPerson) =>
    person.account === 'own'
      ? translate('person.ownAccount')
      : translate('person.linked', { name: main?.firstName ?? '' });
  return (person: HajjPreviewPerson) => {
    const facts = person.isMainApplicant
      ? [translate('person.main'), person.email]
      : [roleOf(person), accountOf(person)];
    // One room type for everyone stands above the list.
    const room = preview.roomType ? null : person.roomType;
    return [...facts, room && translate(`room.${room}`)].filter(Boolean).join(SEPARATOR);
  };
}

function MatchWarnings({ person }: { person: HajjPreviewPerson }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const { match, alreadyOnTrip } = person;
  return (
    <>
      {match && (
        <p className="text-sm text-gray-700">
          {translate('existingPilgrim', { name: match.name, how: translate(`how.${match.by}`) })}
        </p>
      )}
      {match?.nameDiffers && (
        <p className="text-sm font-medium text-amber-800">{translate('nameDiffers')}</p>
      )}
      {alreadyOnTrip && <p className="text-sm font-medium">{translate('alreadyOnTrip')}</p>}
    </>
  );
}

function Travellers({ preview }: { preview: HajjConversionPreview }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const describe = useDescription(preview);
  const { persons, roomType } = preview;
  const room = roomType && translate(`room.${roomType}`);
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-gray-700">
        {[translate('travellers', { count: persons.length }), room].filter(Boolean).join(SEPARATOR)}
      </h3>
      <ul
        className="divide-y divide-gray-200 rounded-lg border border-gray-200"
        {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}
      >
        {persons.map((person) => (
          <HajjPersonLine
            key={person.personId}
            name={person.name}
            description={describe(person)}
            badge={translate(person.match ? 'existing' : 'newPilgrim')}
            tone={person.match ? 'yellow' : 'blue'}
          >
            <MatchWarnings person={person} />
          </HajjPersonLine>
        ))}
      </ul>
    </section>
  );
}

interface HajjConversionCheckProps {
  preview: HajjConversionPreview;
  converting: boolean;
  error: string | null;
  onConvert: () => void;
  onClose: () => void;
}

/** Cards #772 and #764: what converting would do, before it is done. */
export default function HajjConversionCheck(props: HajjConversionCheckProps) {
  const { preview, converting, error, onConvert, onClose } = props;
  const translate = useTranslations('hajj.dashboard.conversion');
  const { registrationNumber, name, trip, packageName } = preview;
  return (
    <HajjDialog
      icon={ArrowRight}
      title={translate('title')}
      subtitle={translate('subject', { number: registrationNumber, name })}
      onClose={onClose}
      isBusy={converting}
      footer={
        <>
          <button type="button" className={DIALOG_CANCEL} disabled={converting} onClick={onClose}>
            {translate('cancel')}
          </button>
          <button
            type="button"
            className={DIALOG_CONFIRM}
            disabled={converting}
            onClick={onConvert}
          >
            {translate(converting ? 'converting' : 'title')}
          </button>
        </>
      }
    >
      {trip && <TripBox trip={trip} packageName={packageName} />}
      <Travellers preview={preview} />
      <p className="flex gap-3 rounded-lg bg-gray-50 px-4 py-3 text-gray-700">
        <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        {translate('explanation')}
      </p>
      {error && (
        <p role="alert" className="font-medium text-red-700">
          {error}
        </p>
      )}
    </HajjDialog>
  );
}
