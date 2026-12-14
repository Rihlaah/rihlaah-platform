import { useState } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import PersonTypeEditRow, {
  applyPriceRuleKindChange,
} from '@/components/organizer/person-type/PersonTypeEditRow';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

import type { PersonTypeConfigInput } from '@/lib/types/person-type';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderInDutch(ui: React.ReactElement) {
  return render(ui, { wrapper });
}

// Card #240 slice P6: shared person-type row editor (org settings + trip
// override pages). Rendered inside a <table><tbody> — PersonTypeEditRow
// returns <tr> fragments, which are only valid table descendants.

function renderRow(
  person: PersonTypeConfigInput,
  extraProps: Partial<React.ComponentProps<typeof PersonTypeEditRow>> = {},
) {
  const onChange = vi.fn();
  const onRemove = vi.fn();
  renderInDutch(
    <table>
      <tbody>
        <PersonTypeEditRow
          person={person}
          index={0}
          onChange={onChange}
          onRemove={onRemove}
          {...extraProps}
        />
      </tbody>
    </table>,
  );
  return { onChange, onRemove };
}

/** Stateful harness so a kind change is reflected back into the row, like the real pages do. */
function StatefulHarness({ initial }: { initial: PersonTypeConfigInput }) {
  const [person, setPerson] = useState(initial);
  return (
    <table>
      <tbody>
        <PersonTypeEditRow
          person={person}
          index={0}
          onChange={(patch) => setPerson((prev) => ({ ...prev, ...patch }))}
          onRemove={() => {}}
        />
      </tbody>
    </table>
  );
}

describe('applyPriceRuleKindChange', () => {
  it('switching to "fixed" sets room_places to 0', () => {
    const patch = applyPriceRuleKindChange({ name: 'Kind', room_places: 1 }, 'fixed');
    expect(patch).toEqual({ price_rule: { kind: 'fixed', amount: 0 }, room_places: 0 });
  });

  it('switching to "discount" sets room_places to 1 when it was 0', () => {
    const patch = applyPriceRuleKindChange({ name: 'Kind', room_places: 0 }, 'discount');
    expect(patch.room_places).toBe(1);
  });

  it('switching to "discount" keeps an existing positive room_places', () => {
    const patch = applyPriceRuleKindChange({ name: 'Kind', room_places: 2 }, 'discount');
    expect(patch.room_places).toBe(2);
  });

  it('switching to "none" drops the amount', () => {
    const patch = applyPriceRuleKindChange(
      { name: 'Kind', price_rule: { kind: 'fixed', amount: 100 } },
      'none',
    );
    expect(patch).toEqual({ price_rule: { kind: 'none' } });
  });
});

describe('PersonTypeEditRow', () => {
  it('hides the amount input for the "Kamerprijs" (none) kind', () => {
    renderRow({ name: 'Volwassenen', price_rule: { kind: 'none' }, room_places: 1 });
    // Volgorde, Min, Max and Plaatsen are number inputs — no Bedrag input for 'none'.
    expect(document.body.querySelectorAll('input[type="number"]')).toHaveLength(4);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows the amount input for "Vaste prijs" and accumulates the typed amount', async () => {
    // Uses the stateful harness (not the static onChange spy) because a
    // controlled <input> resets to its prop value between keystrokes when
    // nothing re-renders it with the new value in between.
    renderInDutch(
      <StatefulHarness
        initial={{
          name: 'Kinderen zonder bed',
          price_rule: { kind: 'fixed', amount: 0 },
          room_places: 0,
        }}
      />,
    );
    const numberInputs = document.body.querySelectorAll('input[type="number"]');
    // Volgorde, Bedrag, Plaatsen for a kind that requiresAmount.
    expect(numberInputs).toHaveLength(5);
    const amountInput = numberInputs[3] as HTMLInputElement;
    // clear() empties the field, the row coerces '' to 0 and React re-renders
    // "0"; newer user-event then types after that "0". Select it so typing
    // replaces it, as a user would.
    await userEvent.clear(amountInput);
    await userEvent.type(amountInput, '1375', {
      initialSelectionStart: 0,
      initialSelectionEnd: amountInput.value.length,
    });
    expect(amountInput.value).toBe('1375');
  });

  it('selecting "Vaste prijs" auto-sets Plaatsen to 0 and reveals the amount field', async () => {
    renderInDutch(
      <StatefulHarness initial={{ name: 'Kind', price_rule: { kind: 'none' }, room_places: 1 }} />,
    );

    expect(document.body.querySelectorAll('input[type="number"]')).toHaveLength(4); // no amount yet

    await userEvent.selectOptions(screen.getByLabelText('Prijsregel'), 'fixed');

    expect(document.body.querySelectorAll('input[type="number"]')).toHaveLength(5); // amount appeared
    const placesInput = document.body.querySelectorAll(
      'input[type="number"]',
    )[4] as HTMLInputElement;
    expect(placesInput.value).toBe('0');
  });

  it('selecting "Korting op kamerprijs" from 0 places auto-sets Plaatsen to 1', async () => {
    renderInDutch(
      <StatefulHarness initial={{ name: 'Baby', price_rule: { kind: 'none' }, room_places: 0 }} />,
    );

    await userEvent.selectOptions(screen.getByLabelText('Prijsregel'), 'discount');

    const placesInput = document.body.querySelectorAll(
      'input[type="number"]',
    )[4] as HTMLInputElement;
    expect(placesInput.value).toBe('1');
  });

  it('shows the Dutch validation message for an invalid kind/places combination', () => {
    renderRow({
      name: 'Kind',
      category: 'child',
      min_age: 2,
      max_age: 11,
      price_rule: { kind: 'fixed', amount: 100 },
      room_places: 2, // fixed requires 0 places
    });
    expect(
      screen.getByText('Een vaste prijs mag geen kamerplek innemen (plekken moet 0 zijn).'),
    ).toBeInTheDocument();
  });

  it('renders no error row when the person type is valid', () => {
    renderRow({
      name: 'Volwassenen',
      category: 'adult',
      min_age: 12,
      max_age: null,
      price_rule: { kind: 'none' },
      room_places: 1,
    });
    expect(screen.queryByText(/Naam is verplicht/)).not.toBeInTheDocument();
    expect(screen.queryByText(/vaste prijs/)).not.toBeInTheDocument();
  });

  it('calls onRemove when the delete button is clicked', async () => {
    const { onRemove } = renderRow({
      name: 'Volwassenen',
      price_rule: { kind: 'none' },
      room_places: 1,
    });
    await userEvent.click(screen.getByTitle('Verwijderen'));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('renders the Actief toggle only when showActiveColumn is true', () => {
    renderRow(
      { name: 'Volwassenen', price_rule: { kind: 'none' }, room_places: 1, active: true },
      { showActiveColumn: true },
    );
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
  });

  it('does not render an Actief toggle when showActiveColumn is false', () => {
    renderRow({ name: 'Volwassenen', price_rule: { kind: 'none' }, room_places: 1, active: true });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
