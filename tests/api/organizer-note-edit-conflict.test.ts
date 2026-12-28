import { beforeEach, describe, expect, it, vi } from 'vitest';

// Chaos UC-CHAOS-042: the note PATCH answers 409 EDIT_CONFLICT with the Dutch notice.

const updateNoteMock = vi.fn();

vi.mock('@/lib/services/organizer/organizer-notes-service', () => ({
  updateNote: (...args: unknown[]) => updateNoteMock(...args),
  deleteNote: vi.fn(),
}));

const { PATCH } = await import('@/app/api/organizer/bookings/[bookingId]/notes/[noteId]/route');
const { OrganizerConflictError } =
  await import('@/lib/services/organizer/organizer-service-errors');

function patchRequest(body: unknown): Request {
  return new Request('http://localhost/api/organizer/bookings/b1/notes/n1', {
    method: 'PATCH',
    headers: { authorization: 'Bearer token' },
    body: JSON.stringify(body),
  });
}

const params = { params: Promise.resolve({ bookingId: 'b1', noteId: 'n1' }) };

beforeEach(() => {
  updateNoteMock.mockReset();
});

describe('PATCH /api/organizer/bookings/[bookingId]/notes/[noteId]', () => {
  it('passes the loaded updated_at on to the service', async () => {
    updateNoteMock.mockResolvedValue({ id: 'n1' });

    await PATCH(
      patchRequest({ note_text: 'x', expected_updated_at: '2026-12-14T10:00:00+00:00' }) as never,
      params,
    );

    expect(updateNoteMock).toHaveBeenCalledWith(
      expect.objectContaining({ expectedUpdatedAt: '2026-12-14T10:00:00+00:00' }),
    );
  });

  it('answers 409 with the Dutch notice when the note was changed meanwhile', async () => {
    updateNoteMock.mockRejectedValue(new OrganizerConflictError('Dit item is intussen gewijzigd'));

    const response = await PATCH(patchRequest({ note_text: 'x' }) as never, params);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: 'Dit item is intussen gewijzigd',
      code: 'EDIT_CONFLICT',
    });
  });
});
