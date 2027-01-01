import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import RoomListChooseStep from '@/components/organizer/exports/RoomListChooseStep';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { ExportAccommodation } from '@/lib/exports/export-rows';

// Card #854: the rooming list covers a stay from its first hotel night, like the file does.

const wrapper = await intlWrapper('nl');

const medina: ExportAccommodation = {
  id: 'acc-medina',
  hotel_name: 'Anwar',
  city: 'Medina',
  check_in_date: '2027-01-11',
  check_out_date: '2027-01-14',
  hasRoomAssignment: true,
};

function renderStep(accommodation: ExportAccommodation) {
  render(
    <RoomListChooseStep
      accommodations={[accommodation]}
      selectedIds={[accommodation.id]}
      onToggle={vi.fn()}
      onContinue={vi.fn()}
    />,
    { wrapper },
  );
}

describe('the dates of a stay in the rooming list', () => {
  it('start on the first hotel night', () => {
    renderStep({ ...medina, first_night_date: '2027-01-10' });

    expect(screen.getByText(/10-01-2027.+14-01-2027/)).toBeInTheDocument();
  });

  it('start on the check-in date without an own first night', () => {
    renderStep({ ...medina, first_night_date: null });

    expect(screen.getByText(/11-01-2027.+14-01-2027/)).toBeInTheDocument();
  });
});
