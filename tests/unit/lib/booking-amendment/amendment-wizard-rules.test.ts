/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  effectiveExtraQuantity,
  remainingPersons,
  roomPriceFor,
} from '@/lib/booking-amendment/amendment-wizard-persons';
import { buildAmendmentRequest } from '@/lib/booking-amendment/amendment-wizard-request';
import { stepProblem } from '@/lib/booking-amendment/amendment-wizard-validation';

import {
  adult,
  BAGGAGE,
  baggage,
  context,
  options,
  person,
  ROOMS,
  run,
  TRIP2,
} from './amendment-wizard-fixtures';

const omar = person(20, ['Omar', 'Haddou'], { type: 'main', email: 'wc01@x.nl' });
const leila = person(21, ['Leila', 'Haddou'], { email: 'wc03@x.nl' });
const sara = person(22, ['Sara', 'Haddou'], { room_places: 0, room_type_count_id: null });
const karim = {
  first_name: 'Karim',
  last_name: 'Ouazzani',
  gender: 'male' as const,
  date_of_birth: '1979-12-11',
  email: '',
};

describe('main booker rule', () => {
  const base = options({ persons: [omar, leila, sara] });

  it('needs no choice while the main booker stays', () => {
    const state = run({ type: 'removePerson', bookingPilgrimId: leila.booking_pilgrim_id });
    expect(stepProblem('persons', state, context(base))).toBeNull();
    expect(buildAmendmentRequest(state, context(base)).main_booker).toBeNull();
  });

  it('forces a new main booker when the main booker is removed', () => {
    const state = run({ type: 'removePerson', bookingPilgrimId: omar.booking_pilgrim_id });
    expect(stepProblem('persons', state, context(base))).toBe('Kies een nieuwe hoofdboeker.');
    const chosen = run(
      { type: 'removePerson', bookingPilgrimId: omar.booking_pilgrim_id },
      { type: 'setMainBooker', key: leila.booking_pilgrim_id },
    );
    expect(stepProblem('persons', chosen, context(base))).toBeNull();
    expect(buildAmendmentRequest(chosen, context(base)).main_booker).toBe(leila.booking_pilgrim_id);
  });

  it('refuses a new main booker without an email', () => {
    const state = run(
      { type: 'removePerson', bookingPilgrimId: omar.booking_pilgrim_id },
      { type: 'setMainBooker', key: sara.booking_pilgrim_id },
    );
    expect(stepProblem('persons', state, context(base))).toBe(
      'De nieuwe hoofdboeker (Sara Haddou) heeft een e-mailadres nodig.',
    );
  });

  it('asks the replacement of the main booker for an email (C2)', () => {
    const noEmail = run(
      { type: 'replacePerson', bookingPilgrimId: omar.booking_pilgrim_id, person: karim },
      { type: 'setMainBooker', key: omar.booking_pilgrim_id },
    );
    expect(stepProblem('persons', noEmail, context(base))).toContain('e-mailadres nodig');
    const withEmail = run(
      {
        type: 'replacePerson',
        bookingPilgrimId: omar.booking_pilgrim_id,
        person: { ...karim, email: 'wc02@x.nl' },
      },
      { type: 'setMainBooker', key: omar.booking_pilgrim_id },
    );
    expect(stepProblem('persons', withEmail, context(base))).toBeNull();
  });

  it('may pick a newly added person with an email as main booker', () => {
    const state = run(
      { type: 'removePerson', bookingPilgrimId: omar.booking_pilgrim_id },
      {
        type: 'addPerson',
        person: adult(['Karim', 'Ouazzani'], 'male', '1979-12-11', 'wc02@x.nl'),
      },
      { type: 'setMainBooker', key: 'nieuw-1' },
    );
    expect(stepProblem('persons', state, context(base))).toBeNull();
    expect(buildAmendmentRequest(state, context(base)).main_booker).toBe('nieuw-1');
  });

  it('clears the choice when the chosen added person is taken out again', () => {
    const state = run(
      { type: 'removePerson', bookingPilgrimId: omar.booking_pilgrim_id },
      { type: 'addPerson', person: adult(['Karim', 'Ouazzani'], 'male', '1979-12-11', 'a@b.nl') },
      { type: 'setMainBooker', key: 'nieuw-1' },
      { type: 'setRoom', key: 'nieuw-1', roomTypeCountId: ROOMS.t1.one },
      { type: 'removeAdded', clientRef: 'nieuw-1' },
    );
    expect(state.mainBooker).toBeNull();
    expect(state.rooms).toEqual({});
    expect(state.added).toEqual([]);
  });
});

describe('rooms step', () => {
  it('requires a room for an added adult and on a trip change without suggestion', () => {
    const base = options({ persons: [omar] });
    const added = run({ type: 'addPerson', person: adult(['Ilyas', 'B'], 'male', '2001-01-20') });
    expect(stepProblem('rooms', added, context(base))).toBe('Kies een kamertype voor Ilyas B.');
    const target = options({ persons: [omar], offerTrip: TRIP2 });
    const moved = run({ type: 'selectTrip', tripId: TRIP2 });
    expect(stepProblem('rooms', moved, context(base, target))).toContain('Omar Haddou');
  });

  it('never asks a room for a person without room places', () => {
    const base = options({ persons: [omar, sara] });
    expect(stepProblem('rooms', run(), context(base))).toBeNull();
  });

  it('drops room choices when another trip is chosen', () => {
    const state = run(
      { type: 'setRoom', key: omar.booking_pilgrim_id, roomTypeCountId: ROOMS.t1.one },
      { type: 'selectTrip', tripId: TRIP2 },
    );
    expect(state.rooms).toEqual({});
  });
});

describe('extras', () => {
  const base = options({
    persons: [omar, leila],
    extras: [baggage(omar.booking_pilgrim_id, 1), baggage(leila.booking_pilgrim_id, 2)],
  });

  it('reassigns a removed person’s extras onto another person (no quantity change sent)', () => {
    const state = run(
      { type: 'removePerson', bookingPilgrimId: leila.booking_pilgrim_id },
      {
        type: 'setRemovedExtras',
        bookingPilgrimId: leila.booking_pilgrim_id,
        choice: { extras: 'reassign', reassign_to: omar.booking_pilgrim_id },
      },
    );
    const owner = { ownerKey: omar.booking_pilgrim_id, code: BAGGAGE };
    expect(effectiveExtraQuantity(state, base, owner)).toBe(3);
    const body = buildAmendmentRequest(state, context(base));
    expect(body.remove).toEqual([
      {
        booking_pilgrim_id: leila.booking_pilgrim_id,
        extras: 'reassign',
        reassign_to: omar.booking_pilgrim_id,
      },
    ]);
    expect(body.extras_changes).toEqual([]);
  });

  it('sends the new total when the organizer changes a quantity', () => {
    const state = run({
      type: 'setExtra',
      ownerKey: omar.booking_pilgrim_id,
      code: BAGGAGE,
      quantity: 0,
    });
    expect(buildAmendmentRequest(state, context(base)).extras_changes).toEqual([
      { booking_pilgrim_id: omar.booking_pilgrim_id, extra_code: BAGGAGE, quantity: 0 },
    ]);
  });

  it('never sends extras of a removed person or a code the new trip lacks', () => {
    const target = { ...options({ persons: [omar, leila], offerTrip: TRIP2 }), extras: [] };
    const state = run(
      { type: 'setExtra', ownerKey: leila.booking_pilgrim_id, code: BAGGAGE, quantity: 4 },
      { type: 'removePerson', bookingPilgrimId: leila.booking_pilgrim_id },
      { type: 'setExtra', ownerKey: omar.booking_pilgrim_id, code: BAGGAGE, quantity: 2 },
      { type: 'selectTrip', tripId: TRIP2 },
    );
    expect(buildAmendmentRequest(state, context(base, target)).extras_changes).toEqual([]);
  });

  it('asks for a person when extras are linked to nobody', () => {
    const state = run(
      { type: 'removePerson', bookingPilgrimId: leila.booking_pilgrim_id },
      {
        type: 'setRemovedExtras',
        bookingPilgrimId: leila.booking_pilgrim_id,
        choice: { extras: 'reassign', reassign_to: null },
      },
    );
    expect(stepProblem('extras', state, context(base))).toBe(
      "Kies aan wie de extra's gekoppeld worden.",
    );
  });
});

describe('discount step', () => {
  it('needs a code to apply or replace', () => {
    const base = options({ persons: [omar] });
    const state = run({ type: 'setDiscount', action: 'apply', code: '  ' });
    expect(stepProblem('discount', state, context(base))).toBe('Vul een kortingscode in.');
  });
});

describe('isWizardDirty', () => {
  it('is clean at the start, after moving between steps and after credit defaults', async () => {
    const { isWizardDirty } = await import('@/lib/booking-amendment/amendment-wizard-state');
    expect(isWizardDirty(run())).toBe(false);
    expect(
      isWizardDirty(
        run(
          { type: 'goTo', step: 'overview' },
          { type: 'setCredit', credit: { type: 'full', online: '10', cash: '0' } },
          { type: 'setSendPaymentLink', value: false },
        ),
      ),
    ).toBe(false);
  });

  it('is dirty after any change the request carries', async () => {
    const { isWizardDirty } = await import('@/lib/booking-amendment/amendment-wizard-state');
    expect(isWizardDirty(run({ type: 'selectTrip', tripId: TRIP2 }))).toBe(true);
    expect(
      isWizardDirty(run({ type: 'removePerson', bookingPilgrimId: omar.booking_pilgrim_id })),
    ).toBe(true);
    expect(isWizardDirty(run({ type: 'setDiscount', action: 'remove', code: '' }))).toBe(true);
    expect(
      isWizardDirty(run({ type: 'setExtra', ownerKey: null, code: BAGGAGE, quantity: 1 })),
    ).toBe(true);
  });
});

describe('#650 room price shown in the Kamers step', () => {
  const samira = person(30, ['Samira', 'Bakkali'], { email: 'wa02@x.nl' });
  const base = options({ persons: [samira] });
  const twoRoom = { id: ROOMS.t1.two, price_per_person: 1600 };
  const oneRoom = { id: ROOMS.t1.one, price_per_person: 2000 };
  const nadia = { first_name: 'Nadia', last_name: 'El Idrissi', gender: 'female' as const };
  const replaced = run({
    type: 'replacePerson',
    bookingPilgrimId: samira.booking_pilgrim_id,
    person: { ...nadia, date_of_birth: '1990-01-01', email: '' },
  });

  function priceFor(state: ReturnType<typeof run>, roomType: typeof twoRoom) {
    const ctx = context(base);
    const [shown] = remainingPersons(state, ctx);
    return roomPriceFor({ state, context: ctx, person: shown }, roomType);
  }

  it('keeps the booking-time price of the booked room type for a replaced person', () => {
    expect(priceFor(replaced, twoRoom)).toBe(1500);
  });

  it('keeps the booking-time price when nothing changes', () => {
    expect(priceFor(run(), twoRoom)).toBe(1500);
  });

  it('shows the current price of another room type', () => {
    expect(priceFor(replaced, oneRoom)).toBe(2000);
  });

  it('shows the current price for an added person', () => {
    const state = run({
      type: 'addPerson',
      person: adult(['Ilyas', 'Bakkali'], 'male', '1995-03-03'),
    });
    const ctx = context(base);
    const added = remainingPersons(state, ctx).find((item) => item.isNew);
    expect(added && roomPriceFor({ state, context: ctx, person: added }, twoRoom)).toBe(1600);
  });
});
