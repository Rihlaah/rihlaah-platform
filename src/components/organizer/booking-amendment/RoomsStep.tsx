'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import {
  activeOffer,
  effectiveRoom,
  remainingPersons,
  type WizardContext,
  type WizardPerson,
} from '@/lib/booking-amendment/amendment-wizard-persons';

import { FieldLabel, SelectInput } from './WizardControls';

import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { Dispatch } from 'react';

interface StepProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
}

function RoomSelect({ state, context, dispatch, person }: StepProps & { person: WizardPerson }) {
  const id = `amendment-room-${person.key}`;
  const roomTypes = activeOffer(state, context).room_types;
  return (
    <div>
      <FieldLabel htmlFor={id}>{person.name}</FieldLabel>
      <SelectInput
        id={id}
        value={effectiveRoom(state, context, person) ?? ''}
        onChange={(event) =>
          dispatch({ type: 'setRoom', key: person.key, roomTypeCountId: event.target.value })
        }
      >
        <option value="" disabled>
          Kies een kamertype
        </option>
        {roomTypes.map((roomType) => (
          <option key={roomType.id} value={roomType.id}>
            {roomType.room_type} — {formatEuro(roomType.price_per_person)} p.p.
          </option>
        ))}
      </SelectInput>
    </div>
  );
}

/** Card #646 step 2 — Kamers: a room type per person with a room place (current prices shown). */
export default function RoomsStep(props: StepProps) {
  const persons = remainingPersons(props.state, props.context);
  const withoutPlace = persons.filter((person) => person.roomPlaces <= 0);
  return (
    <div className="space-y-4" data-testid="amendment-step-rooms">
      {props.state.tripId && (
        <p className="text-sm text-gray-600">
          De kamertypes van de nieuwe reis met dezelfde naam zijn alvast gekozen.
        </p>
      )}
      {persons
        .filter((person) => person.roomPlaces > 0)
        .map((person) => (
          <RoomSelect key={person.key} {...props} person={person} />
        ))}
      {withoutPlace.map((person) => (
        <p key={person.key} className="text-sm text-gray-600">
          {person.name}: geen kamerplaats
        </p>
      ))}
    </div>
  );
}
