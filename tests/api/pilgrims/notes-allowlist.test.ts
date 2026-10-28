import { beforeEach, describe, expect, it, vi } from 'vitest';

const NOTE_ID = 'note-1';

const fetchSingleMock = vi.fn();
const updateMock = vi.fn();
const updateEqMock = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ single: fetchSingleMock }) }),
      update: (data: Record<string, unknown>) => {
        updateMock(data);
        return { eq: updateEqMock };
      },
    }),
  }),
}));

const { updatePilgrimNote } = await import('@/lib/services/pilgrim/pilgrim-note-service');

beforeEach(() => {
  fetchSingleMock.mockReset();
  updateMock.mockReset();
  updateEqMock.mockReset();
  updateEqMock.mockResolvedValue({ error: null });
  fetchSingleMock
    .mockResolvedValueOnce({ data: { attachment_url: null, attachment_urls: [] }, error: null })
    .mockResolvedValueOnce({
      data: { id: NOTE_ID, note_text: 'Legit update', attachment_urls: [], user: null },
      error: null,
    });
});

describe('updatePilgrimNote mass-assignment allow-list', () => {
  it('only writes allow-listed columns, ignoring id/pilgrim_id/user_id/created_at from the body', async () => {
    await updatePilgrimNote(NOTE_ID, {
      id: 'attacker-note-id',
      pilgrim_id: 'attacker-pilgrim-id',
      user_id: 'attacker-user-id',
      created_at: '2000-01-01T00:00:00.000Z',
      note_text: 'Legit update',
      contact_method: 'Telefoon',
    });

    expect(updateMock).toHaveBeenCalledTimes(1);
    const written = updateMock.mock.calls[0]![0] as Record<string, unknown>;

    expect(written).not.toHaveProperty('id');
    expect(written).not.toHaveProperty('pilgrim_id');
    expect(written).not.toHaveProperty('user_id');
    expect(written).not.toHaveProperty('created_at');
    expect(written.note_text).toBe('Legit update');
    expect(written.contact_method).toBe('Telefoon');
    expect(written).toHaveProperty('updated_at');
  });
});
