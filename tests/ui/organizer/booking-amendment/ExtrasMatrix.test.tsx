import { useState } from 'react';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { MAX_EXTRA_QUANTITY } from '@/lib/booking-amendment/extras-matrix';
import ExtrasMatrix from '@/components/organizer/booking-amendment-extras/ExtrasMatrix';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #650 round 3: step 4 "Extra's" of the amendment wizard as a matrix
// (extras as rows, pilgrims as columns, a +/- stepper per cell).

const PERSONS = [
  { key: 'nadia', name: 'Nadia El Idrissi' },
  { key: 'yassin', name: 'Yassin Bakkali' },
  { key: 'omar', name: 'Omar Benali' },
];
const EXTRAS = [
  { code: 'DINER', name: 'Diner' },
  { code: 'BAGGAGE', name: 'Extra bagage' },
];

type Quantities = Record<string, number>;

function Harness({ initial = {} }: { initial?: Quantities }) {
  const [quantities, setQuantities] = useState<Quantities>(initial);
  return (
    <ExtrasMatrix
      persons={PERSONS}
      extras={EXTRAS}
      quantityOf={(ownerKey, code) => quantities[`${ownerKey}:${code}`] ?? 0}
      onChange={(ownerKey, code, quantity) =>
        setQuantities((current) => ({ ...current, [`${ownerKey}:${code}`]: quantity }))
      }
    />
  );
}

async function renderMatrix(initial: Quantities = {}, locale: 'nl' | 'en' | 'ar' = 'nl') {
  const wrapper = await intlWrapper(locale);
  const user = userEvent.setup();
  render(<Harness initial={initial} />, { wrapper });
  return user;
}

const valueOf = (extra: string, person: string) =>
  screen.getByRole('status', { name: `${extra} — ${person}` });

describe('ExtrasMatrix — layout', () => {
  it('shows the heading, the hint and the number of pilgrims', async () => {
    await renderMatrix();
    expect(screen.getByRole('heading', { name: "Extra's per pelgrim" })).toBeInTheDocument();
    expect(screen.getByText('Pas de aantallen per pelgrim aan.')).toBeInTheDocument();
    expect(screen.getByText('3 pelgrims')).toBeInTheDocument();
  });

  it('puts the extras in the rows and the pilgrims in the columns', async () => {
    await renderMatrix();
    const table = screen.getByRole('table', { name: "Extra's per pelgrim" });
    const columns = within(table).getAllByRole('columnheader');
    expect(columns.map((column) => column.textContent)).toEqual([
      'Extra',
      'N\u200cINadia El Idrissi',
      'Y\u200cBYassin Bakkali',
      'O\u200cBOmar Benali',
    ]);
    expect(within(table).getByRole('rowheader', { name: 'Diner' })).toHaveAttribute('scope', 'row');
    expect(within(table).getByRole('rowheader', { name: 'Extra bagage' })).toBeInTheDocument();
    expect(columns[1]).toHaveAttribute('scope', 'col');
  });

  it('says "1 pelgrim" for a single pilgrim', async () => {
    render(
      <ExtrasMatrix
        persons={PERSONS.slice(0, 1)}
        extras={EXTRAS}
        quantityOf={() => 0}
        onChange={() => undefined}
      />,
      { wrapper: await intlWrapper('nl') },
    );
    expect(screen.getByText('1 pelgrim')).toBeInTheDocument();
  });

  it('keeps the first column and the header row in view while scrolling', async () => {
    await renderMatrix();
    const rowHeader = screen.getByRole('rowheader', { name: 'Diner' });
    expect(rowHeader).toHaveClass('sticky', 'start-0');
    const columnHeader = screen.getAllByRole('columnheader')[1];
    expect(columnHeader).toHaveClass('sticky', 'top-0');
    expect(screen.getByTestId('extras-matrix-scroll')).toHaveClass('overflow-auto');
  });

  it('names the scroll area after the heading', async () => {
    await renderMatrix();
    const scroller = screen.getByTestId('extras-matrix-scroll');
    expect(scroller).toHaveAttribute('role', 'region');
    expect(screen.getByRole('region', { name: "Extra's per pelgrim" })).toBe(scroller);
  });
});

describe('ExtrasMatrix — steppers', () => {
  it('raises and lowers a quantity with labelled buttons', async () => {
    const user = await renderMatrix();
    await user.click(screen.getByRole('button', { name: 'Diner voor Omar Benali verhogen' }));
    await user.click(screen.getByRole('button', { name: 'Diner voor Omar Benali verhogen' }));
    expect(valueOf('Diner', 'Omar Benali')).toHaveTextContent('2');
    await user.click(screen.getByRole('button', { name: 'Diner voor Omar Benali verlagen' }));
    expect(valueOf('Diner', 'Omar Benali')).toHaveTextContent('1');
  });

  it('disables "−" at zero and "+" at the maximum', async () => {
    await renderMatrix({ [`nadia:BAGGAGE`]: MAX_EXTRA_QUANTITY });
    expect(
      screen.getByRole('button', { name: 'Diner voor Nadia El Idrissi verlagen' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Diner voor Nadia El Idrissi verhogen' }),
    ).toBeEnabled();
    const maxed = 'Extra bagage voor Nadia El Idrissi';
    expect(screen.getByRole('button', { name: `${maxed} verhogen` })).toBeDisabled();
    expect(screen.getByRole('button', { name: `${maxed} verlagen` })).toBeEnabled();
  });

  it('announces the value politely', async () => {
    await renderMatrix();
    expect(valueOf('Diner', 'Nadia El Idrissi')).toHaveAttribute('aria-live', 'polite');
  });

  it('colours a cell light yellow only while it holds something', async () => {
    const user = await renderMatrix({ 'yassin:BAGGAGE': 1 });
    expect(screen.getByTestId('extras-cell-yassin-BAGGAGE')).toHaveClass('bg-yellow-50');
    expect(screen.getByTestId('extras-cell-nadia-DINER')).not.toHaveClass('bg-yellow-50');
    await user.click(screen.getByRole('button', { name: 'Diner voor Nadia El Idrissi verhogen' }));
    expect(screen.getByTestId('extras-cell-nadia-DINER')).toHaveClass('bg-yellow-50');
    await user.click(screen.getByRole('button', { name: 'Diner voor Nadia El Idrissi verlagen' }));
    expect(screen.getByTestId('extras-cell-nadia-DINER')).not.toHaveClass('bg-yellow-50');
  });
});

describe('ExtrasMatrix — totals', () => {
  it('totals per pilgrim and for the booking, and follows every click', async () => {
    const user = await renderMatrix({ 'nadia:DINER': 1, 'omar:DINER': 1, 'omar:BAGGAGE': 2 });
    const totals = screen.getByRole('row', { name: /Totaal extra's/ });
    expect(
      within(totals)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['1', '0', '3']);
    expect(screen.getByText("Totaal boeking: 4 extra's")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Diner voor Yassin Bakkali verhogen' }));
    expect(within(totals).getAllByRole('cell')[1]).toHaveTextContent('1');
    expect(screen.getByText("Totaal boeking: 5 extra's")).toBeInTheDocument();
  });
});

describe('ExtrasMatrix — Arabic and English', () => {
  it('renders right to left with the sticky column on the start side', async () => {
    const wrapper = await intlWrapper('ar');
    const { container } = render(
      <div dir="rtl">
        <Harness />
      </div>,
      { wrapper },
    );
    expect(screen.getByRole('heading', { name: 'الإضافات لكل مسافر' })).toBeInTheDocument();
    expect(screen.getByText('3 مسافرين')).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Diner' })).toHaveClass('sticky', 'start-0');
    expect(container.querySelector('[dir="rtl"]')).not.toBeNull();
    expect(container.innerHTML).not.toMatch(/(?:^|[\s"'])-?(?:left|right|ml|mr|pl|pr)-/);
    expect(screen.getByRole('button', { name: 'زيادة Diner لـ Omar Benali' })).toBeInTheDocument();
  });

  it('keeps Western digits in Arabic', async () => {
    const user = userEvent.setup();
    render(<Harness />, { wrapper: await intlWrapper('ar') });
    await user.click(screen.getByRole('button', { name: 'زيادة Diner لـ Omar Benali' }));
    expect(screen.getByRole('status', { name: 'Diner — Omar Benali' })).toHaveTextContent('1');
  });

  it('is available in English', async () => {
    const user = await renderMatrix({}, 'en');
    expect(screen.getByRole('heading', { name: 'Extras per pilgrim' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Increase Diner for Omar Benali' }));
    expect(screen.getByText('Booking total: 1 extras')).toBeInTheDocument();
  });
});

describe('ExtrasMatrix — maximum per person (card #795)', () => {
  it('stops at 1 for an extra with a maximum of 1', async () => {
    const wrapper = await intlWrapper('nl');
    render(
      <ExtrasMatrix
        persons={PERSONS.slice(0, 1)}
        extras={[{ code: 'DINER', name: 'Diner', maxPerPerson: 1 }]}
        quantityOf={() => 1}
        onChange={() => undefined}
      />,
      { wrapper },
    );
    const cell = screen.getByTestId('extras-cell-nadia-DINER');

    expect(within(cell).getAllByRole('button')[1]).toBeDisabled();
  });
});
