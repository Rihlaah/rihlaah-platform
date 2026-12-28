'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import {
  activeOffer,
  effectiveRoom,
  remainingPersons,
  roomPriceFor,
  roomTypesFor,
  type WizardContext,
  type WizardPerson,
} from '@/lib/booking-amendment/amendment-wizard-persons';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { FieldLabel, SelectInput, WizardNotice } from './WizardControls';

import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { Dispatch } from 'react';

interface StepProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
}

function RoomSelect({ state, context, dispatch, person }: StepProps & { person: WizardPerson }) {
  const { translate, locale } = useAmendmentText();
  const id = `amendment-room-${person.key}`;
  const roomTypes = roomTypesFor(state, context, person);
  return (
    <div>
      <FieldLabel htmlFor={id}>
        <bdi data-ph-mask>{person.name}</bdi>
      </FieldLabel>
      <SelectInput
        id={id}
        value={effectiveRoom(state, context, person) ?? ''}
        onChange={(event) =>
          dispatch({ type: 'setRoom', key: person.key, roomTypeCountId: event.target.value })
        }
      >
        <option value="" disabled>
          {translate('roomsStep.chooseRoomType')}
        </option>
        {roomTypes.map((roomType) => (
          <option key={roomType.id} value={roomType.id}>
            {translate('roomsStep.roomTypePrice', {
              roomType: roomType.room_type,
              price: formatEuro(roomPriceFor({ state, context, person }, roomType), locale),
            })}
          </option>
        ))}
      </SelectInput>
    </div>
  );
}

/**
 * Card #646 step 2 — Kamers: a room type per person with a room place. A person who
 * keeps their booked room type sees the booking-time price, other options the current one.
 */
export default function RoomsStep(props: StepProps) {
  const { translate } = useAmendmentText();
  const persons = remainingPersons(props.state, props.context);
  const hasRoomTypes = activeOffer(props.state, props.context).room_types.length > 0;
  const withoutPlace = persons.filter((person) => person.roomPlaces <= 0);
  return (
    <div className="space-y-4" data-testid="amendment-step-rooms">
      {!hasRoomTypes && (
        <WizardNotice tone="warning" testId="amendment-no-room-types">
          {translate('roomsStep.noRoomTypes')}
        </WizardNotice>
      )}
      {props.state.tripId && hasRoomTypes && (
        <p className="text-sm text-gray-600">{translate('roomsStep.suggestion')}</p>
      )}
      {persons
        .filter((person) => person.roomPlaces > 0)
        .map((person) => (
          <RoomSelect key={person.key} {...props} person={person} />
        ))}
      {withoutPlace.map((person) => (
        <p key={person.key} className="text-sm text-gray-600" data-ph-mask>
          {translate('roomsStep.noRoomPlace', { name: person.name })}
        </p>
      ))}
    </div>
  );
}
