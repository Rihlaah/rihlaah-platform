import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TemplateVariableToolbar from '@/components/booking/TemplateVariableToolbar';
import { GuideListReadValue, GuideListToggle } from '@/components/dashboard/GuideListToggle';
import ExtraCategorySelect from '@/components/organizer/booking-settings/ExtraCategorySelect';
import PersonTypeEditRow from '@/components/organizer/person-type/PersonTypeEditRow';
import PersonTypeReadRow from '@/components/organizer/person-type/PersonTypeReadRow';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the components shared by the trip booking settings, in the three
// languages. Stored values (category codes, price-rule kinds) and the
// {{token}} variables never change; only what the reader sees does.

const EDIT_PERSON = {
  name: 'Volwassenen',
  category: 'child' as const,
  min_age: 5,
  max_age: 3,
  price_rule: { kind: 'fixed' as const, amount: 100 },
  room_places: 1,
};

function renderRow(wrapper: Awaited<ReturnType<typeof intlWrapper>>) {
  return render(
    <table>
      <tbody>
        <PersonTypeEditRow person={EDIT_PERSON} index={0} onChange={vi.fn()} onRemove={vi.fn()} />
      </tbody>
    </table>,
    { wrapper },
  );
}

describe('booking settings components in Dutch', () => {
  it('keeps the Dutch copy and the stored category value', async () => {
    const wrapper = await intlWrapper('nl');
    render(<ExtraCategorySelect value={undefined} onChange={vi.fn()} />, { wrapper });
    expect(screen.getByRole('option', { name: 'Excursie/Ziyarat' })).toHaveValue('excursion');
    expect(screen.getByRole('alert')).toHaveTextContent('Kies een categorie voor deze extra.');
  });
});

describe('booking settings components in English', () => {
  it('translates the extra category select and its message', async () => {
    const wrapper = await intlWrapper('en');
    render(<ExtraCategorySelect value={undefined} onChange={vi.fn()} />, { wrapper });
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Baby cot' })).toHaveValue('baby_cot');
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a category for this extra.');
  });

  it('translates the person type row and its validation messages', async () => {
    renderRow(await intlWrapper('en'));
    expect(screen.getByRole('combobox', { name: 'Price rule' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Fixed price' })).toHaveValue('fixed');
    expect(
      screen.getByText(/The maximum age cannot be lower than the minimum age\./),
    ).toBeInTheDocument();
    expect(screen.getByText(/A fixed price cannot take a room place/)).toBeInTheDocument();
  });

  it('writes the read-only price rule and age range in English', async () => {
    const wrapper = await intlWrapper('en');
    render(
      <table>
        <tbody>
          <PersonTypeReadRow
            person={{
              name: 'A',
              category: 'child',
              min_age: 2,
              max_age: 11,
              price_rule: { kind: 'discount', amount: 125 },
            }}
            index={0}
          />
        </tbody>
      </table>,
      { wrapper },
    );
    expect(screen.getByText('Child')).toBeInTheDocument();
    expect(screen.getByText('2 to 11 years')).toBeInTheDocument();
    expect(screen.getByText(/^Discount €125$/)).toBeInTheDocument();
  });

  it('labels the guide-list toggle and value', async () => {
    const wrapper = await intlWrapper('en');
    render(
      <>
        <GuideListToggle extraName="Dinner" checked={false} onChange={vi.fn()} />
        <GuideListReadValue value />
      </>,
      { wrapper },
    );
    expect(
      screen.getByRole('checkbox', { name: "Show in the guide's pilgrim list: Dinner" }),
    ).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
  });

  it('inserts the untranslated token while the button is translated', async () => {
    const onInsert = vi.fn();
    render(<TemplateVariableToolbar onInsert={onInsert} />, { wrapper: await intlWrapper('en') });
    await userEvent.click(screen.getByRole('button', { name: 'Trip name' }));
    expect(onInsert).toHaveBeenCalledWith('{{reisnaam}}');
  });
});

describe('booking settings components in Arabic', () => {
  it('translates the person type row', async () => {
    renderRow(await intlWrapper('ar'));
    expect(screen.getByRole('combobox', { name: 'قاعدة السعر' })).toBeInTheDocument();
    expect(
      screen.getByText(/لا يمكن أن يكون الحد الأقصى للعمر أقل من الحد الأدنى\./),
    ).toBeInTheDocument();
  });

  it('inserts the untranslated token while the button is Arabic', async () => {
    const onInsert = vi.fn();
    render(<TemplateVariableToolbar onInsert={onInsert} />, { wrapper: await intlWrapper('ar') });
    await userEvent.click(screen.getByRole('button', { name: 'اسم الرحلة' }));
    expect(onInsert).toHaveBeenCalledWith('{{reisnaam}}');
  });
});
