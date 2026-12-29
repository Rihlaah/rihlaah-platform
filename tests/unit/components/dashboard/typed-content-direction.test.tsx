import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { NoteTextArea } from '@/components/modals/NoteFormFields';
import BookingNotesSection from '@/components/ui/BookingNotesSection';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #703: text an organiser types (a note) can be Arabic or Dutch whatever the
// language of the screen is, so each element that holds it follows its own text.

vi.mock('@/hooks/queries/useBookings', () => ({
  useCreateBookingNote: () => ({ mutateAsync: vi.fn() }),
  useUpdateBookingNote: () => ({ mutateAsync: vi.fn() }),
  useDeleteBookingNote: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/components/modals/BookingNoteCreateModal', () => ({ default: () => null }));
vi.mock('@/components/modals/BookingNoteEditModal', () => ({ default: () => null }));

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('en');
});

const NOTE = {
  id: 'note-1',
  note_text: 'ملاحظة عن الحجز',
  attachments: [],
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  author_name: 'Ali',
  author_id: null,
};

describe('typed content follows its own direction', () => {
  it('lets the note text area pick its direction from what is typed', () => {
    render(<NoteTextArea value="" onChange={vi.fn()} />, { wrapper });

    expect(screen.getByRole('textbox')).toHaveAttribute('dir', 'auto');
  });

  it('lets a shown booking note pick its direction from its text', () => {
    render(<BookingNotesSection bookingId="booking-1" notes={[NOTE]} />, { wrapper });

    expect(screen.getByText('ملاحظة عن الحجز')).toHaveAttribute('dir', 'auto');
  });
});
