import React from 'react';

import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import PilgrimsCard, { type BookingPilgrimRow } from '@/components/organizer/PilgrimsCard';

import { intlWrapper } from '../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #636: the organiser sees the booked room type per pilgrim.

function makePilgrim(overrides: Partial<BookingPilgrimRow>): BookingPilgrimRow {
  return {
    id: 'bp-1',
    pilgrim_id: 'p-1',
    first_name: 'Yassin',
    last_name: 'Amrani',
    email: 'yassin@example.com',
    type: 'main',
    person_type_label: 'Volwassene',
    preferred_roomtype: '2-persoons',
    room_places: 1,
    pilgrim: null,
    ...overrides,
  };
}

describe('PilgrimsCard Kamertype column', () => {
  it('shows the booked room type per pilgrim', () => {
    render(<PilgrimsCard pilgrims={[makePilgrim({})]} onPilgrimClick={() => undefined} />, {
      wrapper,
    });

    expect(screen.getByRole('columnheader', { name: 'Kamertype' })).toBeInTheDocument();
    expect(screen.getByText('2-persoons')).toBeInTheDocument();
  });

  it('shows "Geen kamerplaats" when the person type has no room place', () => {
    const baby = makePilgrim({ id: 'bp-2', person_type_label: 'Baby', room_places: 0 });
    render(<PilgrimsCard pilgrims={[baby]} onPilgrimClick={() => undefined} />, { wrapper });

    expect(screen.getByText('Geen kamerplaats')).toBeInTheDocument();
    expect(screen.queryByText('2-persoons')).not.toBeInTheDocument();
  });

  it('derives the room place from the person types when the backend omits it', () => {
    const baby = makePilgrim({ person_type_label: 'Baby', room_places: undefined });
    render(
      <PilgrimsCard
        pilgrims={[baby]}
        personTypes={[{ name: "Baby's", label_singular: 'Baby', room_places: 0 }]}
        onPilgrimClick={() => undefined}
      />,
      { wrapper },
    );

    expect(screen.getByText('Geen kamerplaats')).toBeInTheDocument();
  });

  it('shows the room type as-is when no room place information is available', () => {
    const unknown = makePilgrim({ room_places: undefined });
    render(<PilgrimsCard pilgrims={[unknown]} onPilgrimClick={() => undefined} />, { wrapper });

    expect(screen.getByText('2-persoons')).toBeInTheDocument();
  });
});
