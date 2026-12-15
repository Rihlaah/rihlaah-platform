import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import ExtraCategorySelect from '@/components/organizer/booking-settings/ExtraCategorySelect';
import PersonTypeEditRow from '@/components/organizer/person-type/PersonTypeEditRow';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { PersonTypeConfigInput } from '@/lib/types/person-type';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderInDutch(ui: React.ReactElement) {
  return render(ui, { wrapper });
}

function Harness({ initial }: { initial: PersonTypeConfigInput }) {
  const [person, setPerson] = useState<PersonTypeConfigInput>(initial);
  return (
    <table>
      <tbody>
        <PersonTypeEditRow
          person={person}
          index={0}
          onChange={(patch) => setPerson((current) => ({ ...current, ...patch }))}
          onRemove={() => undefined}
        />
      </tbody>
    </table>
  );
}

const baseType: PersonTypeConfigInput = { name: 'Kinderen', room_places: 1 };

describe('PersonTypeEditRow category and ages', () => {
  it('prefills 2-11 when Kind is chosen and shows no warning', () => {
    renderInDutch(<Harness initial={baseType} />);
    fireEvent.change(screen.getByLabelText('Categorie'), { target: { value: 'child' } });

    expect(screen.getByLabelText('Minimumleeftijd')).toHaveValue(2);
    expect(screen.getByLabelText('Maximumleeftijd')).toHaveValue(11);
    expect(screen.queryByTestId('iata-deviation-warning')).not.toBeInTheDocument();
  });

  it('leaves the maximum empty for Volwassene', () => {
    renderInDutch(<Harness initial={baseType} />);
    fireEvent.change(screen.getByLabelText('Categorie'), { target: { value: 'adult' } });

    expect(screen.getByLabelText('Minimumleeftijd')).toHaveValue(12);
    expect(screen.getByLabelText('Maximumleeftijd')).toHaveValue(null);
  });

  it('shows the non-blocking warning when the maximum is changed to 17', () => {
    renderInDutch(<Harness initial={baseType} />);
    fireEvent.change(screen.getByLabelText('Categorie'), { target: { value: 'child' } });
    fireEvent.change(screen.getByLabelText('Maximumleeftijd'), { target: { value: '17' } });

    expect(screen.getByTestId('iata-deviation-warning')).toHaveTextContent(
      'Luchtvaartmaatschappijen hanteren: baby 0–1, kind 2–11, volwassene vanaf 12 jaar.',
    );
  });

  it('does not overwrite filled bounds when the category changes', () => {
    renderInDutch(
      <Harness initial={{ ...baseType, category: 'child', min_age: 2, max_age: 17 }} />,
    );
    fireEvent.change(screen.getByLabelText('Categorie'), { target: { value: 'infant' } });

    expect(screen.getByLabelText('Minimumleeftijd')).toHaveValue(2);
    expect(screen.getByLabelText('Maximumleeftijd')).toHaveValue(17);
  });

  it('shows the category dropdown empty with a message for a legacy item', () => {
    renderInDutch(<Harness initial={baseType} />);

    expect(screen.getByLabelText('Categorie')).toHaveValue('');
    expect(screen.getByText(/Kies een categorie voor dit persoonstype\./)).toBeInTheDocument();
  });

  it('shows the max-below-min message', () => {
    renderInDutch(<Harness initial={{ ...baseType, category: 'child', min_age: 5, max_age: 3 }} />);

    expect(
      screen.getByText(/Maximumleeftijd mag niet lager zijn dan de minimumleeftijd\./),
    ).toBeInTheDocument();
  });
});

describe('ExtraCategorySelect', () => {
  it('lists the 11 categories and shows a message while empty', () => {
    renderInDutch(<ExtraCategorySelect value={undefined} onChange={() => undefined} />);

    expect(screen.getAllByRole('option')).toHaveLength(12);
    expect(screen.getByRole('alert')).toHaveTextContent('Kies een categorie voor deze extra.');
  });

  it('reports the backend code of the chosen label', () => {
    const chosen: unknown[] = [];
    renderInDutch(<ExtraCategorySelect value="dinner" onChange={(value) => chosen.push(value)} />);
    fireEvent.change(screen.getByLabelText('Categorie'), { target: { value: 'baby_cot' } });

    expect(chosen).toEqual(['baby_cot']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
