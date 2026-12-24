import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { PersonTypeConfig } from '@/lib/types/person-type';

import ExtrasSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/ExtrasSection';
import PersonsSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/PersonsSection';
import RoomSelectionSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/RoomSelectionSection';

// Card #703: the three counter sections of the default booking page in
// English and Arabic. Names typed by the organisation (person types, rooms,
// extras) are shown as typed; Dutch is covered by the existing tests.

const personTypes: PersonTypeConfig[] = [
  { name: 'Volwassen', active: true, sortOrder: 1, price_rule: { kind: 'none' }, room_places: 1 },
  {
    name: 'Kind met bed',
    active: true,
    sortOrder: 2,
    price_rule: { kind: 'discount', amount: 125 },
    room_places: 1,
  },
];

const roomtypes = [
  { id: 'rt-1', room_type: 'Tweepersoonskamer', price_per_person: 1500, is_bookable: true },
];

const extras = [
  {
    id: 'ex-1',
    code: 'visa',
    name: 'Visumservice',
    price_per_person: 90,
    price_type: 'per_person',
  },
  {
    id: 'ex-2',
    code: 'lunch',
    name: 'Lunchpakket',
    unit_price: 45,
    price_type: 'per_booking',
  },
] as const;

describe('persons section', () => {
  it('words the title, the counters and the price rule in English', async () => {
    render(<PersonsSection personTypes={personTypes} travelers={{}} updateTraveler={vi.fn()} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByRole('heading', { name: '1. Number of people' })).toBeInTheDocument();
    expect(screen.getByLabelText('Increase the number of Volwassen')).toBeInTheDocument();
    expect(screen.getByLabelText('Decrease the number of Kind met bed')).toBeInTheDocument();
    expect(screen.getByText('€125 discount')).toBeInTheDocument();
  });

  it('words the section in Arabic and shows the price rule with the euro after it', async () => {
    render(<PersonsSection personTypes={personTypes} travelers={{}} updateTraveler={vi.fn()} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByRole('heading', { name: '1. عدد الأشخاص' })).toBeInTheDocument();
    expect(screen.getByLabelText('زيادة عدد Volwassen')).toBeInTheDocument();
    expect(screen.getByText(/خصم/)).toHaveTextContent('125');
  });
});

describe('room selection section', () => {
  it('words the title and the price line in English', async () => {
    render(<RoomSelectionSection roomtypes={roomtypes} selectedRooms={{}} updateRoom={vi.fn()} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByRole('heading', { name: '2. Room selection' })).toBeInTheDocument();
    expect(screen.getByText('Per person')).toBeInTheDocument();
    expect(screen.getByText('Tweepersoonskamer')).toBeInTheDocument();
    expect(screen.getByLabelText('Increase the number of Tweepersoonskamer')).toBeInTheDocument();
  });

  it('words the section in Arabic', async () => {
    render(<RoomSelectionSection roomtypes={roomtypes} selectedRooms={{}} updateRoom={vi.fn()} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByRole('heading', { name: '2. اختيار الغرفة' })).toBeInTheDocument();
    expect(screen.getByText('للشخص الواحد')).toBeInTheDocument();
    expect(screen.getByLabelText('زيادة عدد Tweepersoonskamer')).toBeInTheDocument();
  });
});

describe('extras section', () => {
  it('words the title and both price kinds in English', async () => {
    render(
      <ExtrasSection
        extras={[...extras]}
        selectedExtras={{}}
        updateExtra={vi.fn()}
        persons={{ all: 2, withBed: 2 }}
      />,
      {
        wrapper: await intlWrapper('en'),
      },
    );

    expect(screen.getByRole('heading', { name: '3. Extras' })).toBeInTheDocument();
    expect(screen.getByText('Per person')).toBeInTheDocument();
    expect(screen.getByText('Per booking')).toBeInTheDocument();
    expect(screen.getByText('Visumservice')).toBeInTheDocument();
  });

  it('words the section in Arabic', async () => {
    render(
      <ExtrasSection
        extras={[...extras]}
        selectedExtras={{}}
        updateExtra={vi.fn()}
        persons={{ all: 2, withBed: 2 }}
      />,
      {
        wrapper: await intlWrapper('ar'),
      },
    );

    expect(screen.getByRole('heading', { name: '3. الإضافات' })).toBeInTheDocument();
    expect(screen.getByText('للشخص الواحد')).toBeInTheDocument();
    expect(screen.getByText('للحجز الواحد')).toBeInTheDocument();
  });
});
