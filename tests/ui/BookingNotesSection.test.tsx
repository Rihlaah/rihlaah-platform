import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import BookingNotesSection from '@/components/ui/BookingNotesSection';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;

vi.mock('@/hooks/queries/useBookings', () => {
  const mutation = { mutateAsync: vi.fn() };
  return {
    useCreateBookingNote: () => mutation,
    useUpdateBookingNote: () => mutation,
    useDeleteBookingNote: () => mutation,
  };
});

const NOTE = {
  id: 'note-1',
  note_text: 'Pelgrim belt terug',
  attachments: [],
  author_name: 'Anass',
  author_id: null,
  // 14 dec 02:30 in Riyadh; 13 dec 15:30 in Los Angeles.
  created_at: '2026-12-13T23:30:00Z',
  updated_at: '2026-12-13T23:30:00Z',
};

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('BookingNotesSection moments', () => {
  it('shows the note moment in the viewer zone without a zone label', async () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<BookingNotesSection bookingId="booking-1" notes={[NOTE]} />, { wrapper });

    await waitFor(() => expect(screen.getByText(/14-12-2026 02:30/)).toBeInTheDocument());
    expect(screen.getByText(/Anass/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });

  it('follows the zone of another viewer', async () => {
    process.env.TZ = 'America/Los_Angeles';
    render(<BookingNotesSection bookingId="booking-1" notes={[NOTE]} />, { wrapper });

    await waitFor(() => expect(screen.getByText(/13-12-2026 15:30/)).toBeInTheDocument());
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });
});
