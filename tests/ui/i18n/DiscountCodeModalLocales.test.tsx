import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import DiscountCodeModal from '@/components/booking/DiscountCodeModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { DiscountCodeWithTrips } from '@/lib/types';

// Card #703: the organizer's discount code form in nl, en and ar.

vi.mock('@/lib/actions/organizer/discount-codes', () => ({
  getBookingsByDiscountCode: vi.fn().mockResolvedValue({ success: true, data: [] }),
}));

const EDITING_CODE = {
  id: 'code-1',
  organization_id: 'org-1',
  code: 'ZOMER2026',
  value: 75,
  discount_type: 'fixed',
  discount_scope: 'per_pax',
  applies_to_all_trips: true,
  min_booking_amount: null,
  max_uses: null,
  used_count: 3,
  is_active: true,
  starts_at: null,
  expires_at: null,
  trips: [],
} as unknown as DiscountCodeWithTrips;

function renderModal(editingCode: DiscountCodeWithTrips | null, wrapper: never) {
  return render(
    <DiscountCodeModal
      isOpen
      onClose={vi.fn()}
      onSave={vi.fn()}
      onDelete={vi.fn()}
      editingCode={editingCode}
      trips={[]}
      saving={false}
      organizationId="org-1"
    />,
    { wrapper },
  );
}

describe('discount code modal', () => {
  it.each([
    ['nl', 'Kortingscode bewerken', 'Instellingen', 'Boekingen (3)', 'Bijwerken'],
    ['en', 'Edit discount code', 'Settings', 'Bookings (3)', 'Update'],
    ['ar', 'تعديل كود الخصم', 'الإعدادات', 'الحجوزات (3)', 'تحديث'],
  ] as const)('shows the %s edit form', async (locale, title, settings, bookings, submit) => {
    renderModal(EDITING_CODE, (await intlWrapper(locale)) as never);

    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: settings })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: bookings })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: submit })).toBeInTheDocument();
  });

  it('translates the validation messages', async () => {
    const { baseElement } = renderModal(null, (await intlWrapper('en')) as never);

    fireEvent.submit(baseElement.querySelector('#discount-code-form') as HTMLFormElement);

    expect(screen.getByText('Code is required')).toBeInTheDocument();
    expect(screen.getByText('Value must be greater than 0')).toBeInTheDocument();
  });

  it('keeps the code, number and date inputs left to right in Arabic', async () => {
    const { container } = renderModal(EDITING_CODE, (await intlWrapper('ar')) as never);

    expect(screen.getByDisplayValue('ZOMER2026')).toHaveAttribute('dir', 'ltr');
    expect(container.ownerDocument.body.querySelector('input[type="date"]')).toHaveAttribute(
      'dir',
      'ltr',
    );
  });
});
