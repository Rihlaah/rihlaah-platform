import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlRenderers } from '../../stubs/intl-render';

import type { PersonTypeConfig } from '@/lib/types/person-type';

import PersonsSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/PersonsSection';

const { render } = intlRenderers();

/**
 * Card #240: a person type priced by a rule has to say so in the counter
 * list — a flat charge ("Vaste prijs € 1.375") or a discount on the room
 * price ("€ 125 korting"). Types priced by their room place say nothing.
 */
const personTypes: PersonTypeConfig[] = [
  { name: 'Volwassen', active: true, sortOrder: 1, price_rule: { kind: 'none' }, room_places: 1 },
  {
    name: 'Kinderen zonder bed',
    description: '2 t/m 11 jaar',
    active: true,
    sortOrder: 2,
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  },
  {
    name: 'Kind met bed',
    active: true,
    sortOrder: 3,
    price_rule: { kind: 'discount', amount: 125 },
    room_places: 1,
  },
  {
    name: 'Inactief type',
    active: false,
    sortOrder: 4,
    price_rule: { kind: 'fixed', amount: 99 },
    room_places: 0,
  },
];

function renderSection() {
  return render(
    <PersonsSection
      personTypes={personTypes}
      travelers={{ Volwassen: 2 }}
      updateTraveler={vi.fn()}
    />,
  );
}

describe('PersonsSection price rules', () => {
  it('labels a fixed price with its amount', () => {
    renderSection();

    expect(screen.getByText('Vaste prijs € 1.375')).toBeInTheDocument();
  });

  it('labels a discount rule as a discount', () => {
    renderSection();

    expect(screen.getByText('€ 125 korting')).toBeInTheDocument();
  });

  it('says nothing for a person type priced by its room place', () => {
    renderSection();

    expect(screen.getByText('Volwassen')).toBeInTheDocument();
    expect(screen.queryByText(/Vaste prijs € 0/)).not.toBeInTheDocument();
  });

  it('leaves inactive person types out of the list', () => {
    renderSection();

    expect(screen.queryByText('Inactief type')).not.toBeInTheDocument();
  });
});

describe('PersonsSection counter accessibility', () => {
  it('gives every +/- counter an accessible Dutch name', () => {
    renderSection();

    expect(screen.getByRole('button', { name: 'Aantal Volwassen verhogen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aantal Volwassen verlagen' })).toBeInTheDocument();
  });
});
