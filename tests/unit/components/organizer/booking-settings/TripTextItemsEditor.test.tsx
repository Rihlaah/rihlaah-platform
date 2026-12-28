import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MAX_TEXT_ITEMS } from '@/lib/booking-settings/trip-text-items';
import TripTextItemsEditor, {
  TEXT_LABELS_LIST_ID,
} from '@/components/organizer/booking-settings/TripTextItemsEditor';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #757: the labelled texts of a trip or of the organisation defaults, as a
// list the organiser edits row by row.

const ROWS = [
  { label: 'Periode', value: 'December' },
  { label: 'Hotel Mekka', value: 'Address' },
];

interface RenderOptions {
  items?: typeof ROWS;
  isEditing?: boolean;
  problem?: 'emptyLabel' | 'duplicateLabel' | 'tooMany' | null;
  viewItems?: { label: string; value: string; fromOrganization: boolean }[];
}

async function renderEditor(locale: EnabledLocale, options: RenderOptions = {}) {
  const onChange = vi.fn();
  render(
    <TripTextItemsEditor
      items={options.items ?? ROWS}
      viewItems={options.viewItems ?? []}
      isEditing={options.isEditing ?? true}
      suggestions={['Periode', 'Beoordeling']}
      problem={options.problem ?? null}
      onChange={onChange}
    />,
    { wrapper: await intlWrapper(locale) },
  );
  return onChange;
}

describe('TripTextItemsEditor while editing', () => {
  it('shows a label input and a text input per row and hands over an edit', async () => {
    const onChange = await renderEditor('en');

    expect(screen.getByRole('combobox', { name: 'Label of text 1' })).toHaveValue('Periode');
    expect(screen.getByRole('textbox', { name: 'Text 2' })).toHaveValue('Address');
    fireEvent.change(screen.getByRole('textbox', { name: 'Text 1' }), {
      target: { value: 'Januari' },
    });
    expect(onChange).toHaveBeenCalledWith([{ label: 'Periode', value: 'Januari' }, ROWS[1]]);
  });

  it('suggests the known labels through a datalist', async () => {
    await renderEditor('en');

    const input = screen.getByRole('combobox', { name: 'Label of text 1' });
    expect(input).toHaveAttribute('list', TEXT_LABELS_LIST_ID);
    const options = document.querySelectorAll(`datalist#${TEXT_LABELS_LIST_ID} option`);
    expect([...options].map((option) => option.getAttribute('value'))).toEqual([
      'Periode',
      'Beoordeling',
    ]);
  });

  it('adds an empty row, removes a row and moves a row', async () => {
    const onChange = await renderEditor('en');

    fireEvent.click(screen.getByRole('button', { name: 'Add text' }));
    expect(onChange).toHaveBeenLastCalledWith([...ROWS, { label: '', value: '' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove text 1' }));
    expect(onChange).toHaveBeenLastCalledWith([ROWS[1]]);
    fireEvent.click(screen.getByRole('button', { name: 'Move text 2 up' }));
    expect(onChange).toHaveBeenLastCalledWith([ROWS[1], ROWS[0]]);
  });

  it('cannot move the first row up or the last row down', async () => {
    await renderEditor('en');

    expect(screen.getByRole('button', { name: 'Move text 1 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move text 2 down' })).toBeDisabled();
  });

  it('blocks adding at the limit', async () => {
    const full = Array.from({ length: MAX_TEXT_ITEMS }, (_, index) => ({
      label: `L${index}`,
      value: '',
    }));
    await renderEditor('en', { items: full });

    expect(screen.getByRole('button', { name: 'Add text' })).toBeDisabled();
    expect(screen.getByText('The maximum of 40 texts is reached.')).toBeInTheDocument();
  });

  it('shows the reason a save was refused', async () => {
    await renderEditor('en', { problem: 'duplicateLabel' });

    expect(screen.getByRole('alert')).toHaveTextContent('Each label can be used only once.');
  });

  it('is translated in Dutch and Arabic', async () => {
    await renderEditor('nl');
    expect(screen.getByRole('button', { name: 'Tekst toevoegen' })).toBeInTheDocument();
  });

  it('is translated in Arabic', async () => {
    await renderEditor('ar');
    expect(screen.getByRole('button', { name: 'إضافة نص' })).toBeInTheDocument();
  });
});

describe('TripTextItemsEditor in view mode', () => {
  it('lists label and text, and marks the defaults of the organisation', async () => {
    await renderEditor('en', {
      isEditing: false,
      viewItems: [
        { label: 'Periode', value: 'December', fromOrganization: false },
        { label: 'Beoordeling', value: '700+', fromOrganization: true },
      ],
    });

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Periode')).toBeInTheDocument();
    expect(within(items[0]).getByText('December')).toBeInTheDocument();
    expect(within(items[0]).queryByText('from the organization settings')).toBeNull();
    expect(within(items[1]).getByText('from the organization settings')).toBeInTheDocument();
  });

  it('shows a dash when there are no texts', async () => {
    await renderEditor('en', { isEditing: false });

    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
