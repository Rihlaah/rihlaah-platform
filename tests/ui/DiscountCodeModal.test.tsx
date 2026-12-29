import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import DiscountCodeModal from '@/components/booking/DiscountCodeModal';

import { intlWrapper } from '../stubs/intl-wrapper';

import type { DiscountCodeFormData, DiscountCodeWithTrips, Trip } from '@/lib/types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// The modal only loads bookings when the "Boekingen" tab is opened (out of
// scope for this fix), but the import is eager, so stub it to keep the test
// isolated from the real server action / Supabase admin client.
vi.mock('@/lib/actions/organizer/discount-codes', () => ({
  getBookingsByDiscountCode: vi.fn().mockResolvedValue({ success: true, data: [] }),
}));

function buildTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    organization_id: 'org-1',
    trip_name: 'Ramadan Umrah 2026',
    trip_code: 'RAM26',
    day_count: 10,
    status: 'planned',
    start_date: '2026-03-01',
    end_date: '2026-03-10',
    groups_count: 1,
    pilgrim_count: 20,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function buildDiscountCode(overrides: Partial<DiscountCodeWithTrips> = {}): DiscountCodeWithTrips {
  return {
    id: 'code-1',
    organization_id: 'org-1',
    code: 'ZOMER2026',
    value: 75,
    discount_type: 'fixed',
    discount_scope: 'per_pax',
    applies_to_all_trips: false,
    min_booking_amount: 500,
    max_uses: 20,
    used_count: 3,
    is_active: false,
    starts_at: '2026-06-01',
    expires_at: '2026-08-31',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    trips: [buildTrip()],
    ...overrides,
  };
}

interface RenderModalOverrides {
  isOpen: boolean;
  editingCode: DiscountCodeWithTrips | null;
  trips: Trip[];
  saving: boolean;
  organizationId: string;
}

function renderModal(overrides: Partial<RenderModalOverrides> = {}) {
  const props = {
    isOpen: true,
    onClose: vi.fn(),
    onSave: vi.fn().mockResolvedValue(undefined),
    onDelete: vi.fn().mockResolvedValue(undefined),
    editingCode: null,
    trips: [buildTrip()],
    saving: false,
    organizationId: 'org-1',
    ...overrides,
  };
  return { props, ...render(<DiscountCodeModal {...props} />, { wrapper }) };
}

function getSpinbuttons() {
  // DOM order: Waarde, Min. besteding, Maximaal aantal keer te gebruiken.
  return screen.getAllByRole('spinbutton') as HTMLInputElement[];
}

function getDateInputs(container: HTMLElement) {
  // DOM order: Startdatum, Einddatum.
  return Array.from(container.querySelectorAll<HTMLInputElement>('input[type="date"]'));
}

describe('DiscountCodeModal — edit prefill', () => {
  it('pre-fills every field from the existing code (Alle reizen)', () => {
    const code = buildDiscountCode({
      applies_to_all_trips: true,
      trips: [],
      is_active: false,
    });
    const { container } = renderModal({ editingCode: code });

    expect(screen.getByDisplayValue('ZOMER2026')).toBeInTheDocument();

    expect(screen.getByRole('radio', { name: 'Alle reizen' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Specifieke reizen' })).not.toBeChecked();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    const [waarde, minBesteding, maxUses] = getSpinbuttons();
    expect(waarde).toHaveValue(75);
    expect(minBesteding).toHaveValue(500);
    expect(maxUses).toHaveValue(20);

    const [startdatum, einddatum] = getDateInputs(container);
    expect(startdatum).toHaveValue('2026-06-01');
    expect(einddatum).toHaveValue('2026-08-31');

    expect(screen.getByRole('checkbox', { name: /Code activeren/ })).not.toBeChecked();
  });

  it('pre-fills the trip selection and marks the linked trips when Specifieke reizen', () => {
    const tripA = buildTrip({ id: 'trip-a', trip_name: 'Hajj Groep A' });
    const tripB = buildTrip({ id: 'trip-b', trip_name: 'Hajj Groep B' });
    const code = buildDiscountCode({
      applies_to_all_trips: false,
      trips: [tripA, tripB],
    });

    renderModal({ editingCode: code, trips: [tripA, tripB] });

    expect(screen.getByRole('radio', { name: 'Specifieke reizen' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Alle reizen' })).not.toBeChecked();

    const listbox = screen.getByRole('listbox') as HTMLSelectElement;
    const selectedIds = Array.from(listbox.selectedOptions).map((option) => option.value);
    expect(selectedIds).toEqual(['trip-a', 'trip-b']);
  });

  it('starts empty for a brand-new code (unaffected by the edit-prefill fix)', () => {
    renderModal({ editingCode: null });

    expect(screen.getByPlaceholderText('BIJVOORBEELD2026')).toHaveValue('');
    expect(screen.getByRole('radio', { name: 'Alle reizen' })).toBeChecked();
    const [waarde] = getSpinbuttons();
    expect(waarde).toHaveValue(null);
  });
});

describe('DiscountCodeModal — submitting an unchanged edit', () => {
  it('does not overwrite any field with empty/placeholder values', async () => {
    const code = buildDiscountCode();
    const { props } = renderModal({ editingCode: code });

    await userEvent.click(screen.getByRole('button', { name: 'Bijwerken' }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
    const submitted = props.onSave.mock.calls[0][0] as DiscountCodeFormData;
    expect(submitted).toEqual({
      code: code.code,
      value: code.value,
      discount_type: code.discount_type,
      discount_scope: code.discount_scope,
      applies_to_all_trips: code.applies_to_all_trips,
      is_active: code.is_active,
      min_booking_amount: code.min_booking_amount,
      max_uses: code.max_uses,
      starts_at: code.starts_at,
      expires_at: code.expires_at,
      trip_ids: code.trips!.map((trip) => trip.id),
    });
  });

  it('saves only the field that was actually changed', async () => {
    const code = buildDiscountCode();
    const { props } = renderModal({ editingCode: code });

    const [waarde] = getSpinbuttons();
    await userEvent.clear(waarde);
    await userEvent.type(waarde, '120');

    await userEvent.click(screen.getByRole('button', { name: 'Bijwerken' }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
    const submitted = props.onSave.mock.calls[0][0] as DiscountCodeFormData;
    expect(submitted.value).toBe(120);
    expect(submitted).toEqual({
      code: code.code,
      value: 120,
      discount_type: code.discount_type,
      discount_scope: code.discount_scope,
      applies_to_all_trips: code.applies_to_all_trips,
      is_active: code.is_active,
      min_booking_amount: code.min_booking_amount,
      max_uses: code.max_uses,
      starts_at: code.starts_at,
      expires_at: code.expires_at,
      trip_ids: code.trips!.map((trip) => trip.id),
    });
  });
});

describe('DiscountCodeModal — date range validation', () => {
  it('refuses an end date before the start date with a Dutch message', async () => {
    const { props, container } = renderModal({ editingCode: buildDiscountCode() });

    const [, endDateInput] = getDateInputs(container);
    fireEvent.change(endDateInput, { target: { value: '2026-05-01' } });
    await userEvent.click(screen.getByRole('button', { name: 'Bijwerken' }));

    expect(screen.getByText('Einddatum moet na de startdatum liggen')).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });
});

describe('DiscountCodeModal — end date in the past (card #401)', () => {
  async function fillNewCodeWithEndDate(container: HTMLElement, endDate: string) {
    await userEvent.type(screen.getByPlaceholderText('BIJVOORBEELD2026'), 'NIEUW');
    await userEvent.type(getSpinbuttons()[0], '10');
    const [, endDateInput] = getDateInputs(container);
    fireEvent.change(endDateInput, { target: { value: endDate } });
    await userEvent.click(screen.getByRole('button', { name: /Aanmaken|Opslaan|Toevoegen/ }));
  }

  it('refuses an end date before today when creating a code', async () => {
    const { props, container } = renderModal({ editingCode: null });

    await fillNewCodeWithEndDate(container, '2020-01-01');

    expect(screen.getByText('Einddatum mag niet in het verleden liggen')).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('accepts an end date of today or later when creating a code', async () => {
    const { props, container } = renderModal({ editingCode: null });

    await fillNewCodeWithEndDate(container, '2999-12-31');

    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it('does not block editing a code whose end date has already passed', async () => {
    const { props } = renderModal({
      editingCode: buildDiscountCode({ expires_at: '2020-01-01', starts_at: '2019-01-01' }),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Bijwerken' }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
  });
});

// Card #681, bug 10: the picked day is a Dutch calendar day, whatever zone the
// browser is in (fn_apply_discount_code compares Amsterdam days).
describe('DiscountCodeModal — Dutch days in other browser zones (card #681, bug 10)', () => {
  const originalTimeZone = process.env.TZ;

  afterEach(() => {
    vi.useRealTimers();
    if (originalTimeZone === undefined) {
      delete process.env.TZ;
      return;
    }
    process.env.TZ = originalTimeZone;
  });

  async function createCodeEndingOn(container: HTMLElement, endDate: string) {
    await userEvent.type(screen.getByPlaceholderText('BIJVOORBEELD2026'), 'NIEUW');
    await userEvent.type(getSpinbuttons()[0], '10');
    const [, endDateInput] = getDateInputs(container);
    fireEvent.change(endDateInput, { target: { value: endDate } });
    await userEvent.click(screen.getByRole('button', { name: /Aanmaken|Opslaan|Toevoegen/ }));
  }

  it('shows the start of an Amsterdam day on that day in the date input', () => {
    process.env.TZ = 'America/Los_Angeles';
    // 5 Jul 00:00 in Amsterdam is still 4 Jul in UTC.
    const code = buildDiscountCode({
      starts_at: '2026-07-04T22:00:00+00:00',
      expires_at: '2026-07-31T21:59:59+00:00',
    });
    const { container } = renderModal({ editingCode: code });

    const [startdatum, einddatum] = getDateInputs(container);
    expect(startdatum).toHaveValue('2026-07-05');
    expect(einddatum).toHaveValue('2026-07-31');
  });

  it('accepts an end date of today in Amsterdam for a browser that is already a day ahead', async () => {
    process.env.TZ = 'Pacific/Auckland';
    vi.useFakeTimers({ toFake: ['Date'] });
    // 5 Dec 21:00 in Amsterdam, 6 Dec 10:00 in Auckland.
    vi.setSystemTime(new Date('2026-12-05T20:00:00Z'));
    const { props, container } = renderModal({ editingCode: null });

    await createCodeEndingOn(container, '2026-12-05');

    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it('refuses an end date that is over in Amsterdam for a browser that is still a day behind', async () => {
    process.env.TZ = 'Pacific/Pago_Pago';
    vi.useFakeTimers({ toFake: ['Date'] });
    // 6 Dec 06:00 in Amsterdam, 5 Dec 18:00 in Pago Pago.
    vi.setSystemTime(new Date('2026-12-06T05:00:00Z'));
    const { props, container } = renderModal({ editingCode: null });

    await createCodeEndingOn(container, '2026-12-05');

    expect(screen.getByText('Einddatum mag niet in het verleden liggen')).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });
});
