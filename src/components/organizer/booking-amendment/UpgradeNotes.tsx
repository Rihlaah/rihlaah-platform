'use client';

import {
  quantityAfterChange,
  remainingPersons,
  type WizardContext,
} from '@/lib/booking-amendment/amendment-wizard-persons';
import { releasedRooms, upgradeOffersOf } from '@/lib/booking-amendment/upgrade-rules';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { WizardNotice } from './WizardControls';

import type { WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { ExtraOffer } from '@/lib/services/booking/amendment/amendment-types';

/** Card #804: under the upgrade checkboxes, who cannot get an upgrade and which room is released. */

interface NotesProps {
  state: WizardState;
  context: WizardContext;
  extras: ExtraOffer[];
}

function RoomlessNotes({ state, context, extras }: NotesProps) {
  const { translate } = useAmendmentText();
  const persons = remainingPersons(state, context);
  const roomless = persons.filter((person) => person.roomPlaces <= 0);
  const mainKey = context.base.persons.find((person) => person.type === 'main')?.booking_pilgrim_id;
  const main = persons.find((person) => person.key === mainKey) ?? persons[0];
  if (roomless.length === 0) {
    return null;
  }
  const held = upgradeOffersOf(extras).find(
    (extra) => quantityAfterChange(state, context, { ownerKey: main.key, code: extra.code }) > 0,
  );
  const hotel = held?.upgrade.hotel_name || 'none';
  return (
    <WizardNotice tone="error" testId="amendment-upgrade-roomless">
      {roomless.map((person) => (
        <span key={person.key} className="block" data-ph-mask>
          {translate('upgrade.roomless', { name: person.name, main: main.name, hotel })}
        </span>
      ))}
    </WizardNotice>
  );
}

function ReleaseNotes({ state, context, extras }: NotesProps) {
  const { translate } = useAmendmentText();
  if (state.tripId) {
    return null;
  }
  const persons = remainingPersons(state, context).map((person) => ({
    key: person.key,
    name: person.name,
    assignedHotelIds: context.base.persons.find((item) => item.booking_pilgrim_id === person.key)
      ?.assigned_hotel_ids,
  }));
  const released = releasedRooms({
    persons,
    offers: extras,
    before: (ownerKey, code) =>
      context.base.extras_held.some(
        (item) => item.booking_pilgrim_id === ownerKey && item.extra_code === code,
      )
        ? 1
        : 0,
    after: (ownerKey, code) => quantityAfterChange(state, context, { ownerKey, code }),
  });
  if (released.length === 0) {
    return null;
  }
  return (
    <WizardNotice tone="warning" testId="amendment-upgrade-release">
      {released.map(({ name, city }) => (
        <span key={`${name}-${city}`} className="block" data-ph-mask>
          {translate('warnings.roomReleased', { person: name, city })}
        </span>
      ))}
    </WizardNotice>
  );
}

export default function UpgradeNotes(props: NotesProps) {
  if (upgradeOffersOf(props.extras).length === 0) {
    return null;
  }
  return (
    <>
      <RoomlessNotes {...props} />
      <ReleaseNotes {...props} />
    </>
  );
}
