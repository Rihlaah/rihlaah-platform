import { beforeEach, describe, expect, it, vi } from 'vitest';

// Chaos UC-CHAOS-042: a note save built on a stale copy is refused with a conflict.

const LOADED_AT = '2026-12-14T10:00:00.123456+00:00';

type QueryResult = { data: unknown; error: unknown };

const eqCalls: [string, unknown][] = [];
const removedFiles: string[][] = [];
let updateRows: unknown[] = [];

function makeChain(result: () => QueryResult, mode: 'read' | 'update') {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = (column: string, value: unknown) => {
    eqCalls.push([column, value]);
    return chain;
  };
  chain.single = async () => result();
  chain.then = (resolve: (value: QueryResult) => unknown) =>
    Promise.resolve(mode === 'update' ? { data: updateRows, error: null } : result()).then(resolve);
  return chain;
}

function rowFor(table: string): QueryResult {
  if (table === 'bookings') {
    return { data: { id: 'booking-1', organization_id: 'org-1' }, error: null };
  }
  return {
    data: {
      attachments: ['https://x/storage/v1/object/public/note-attachments/old.png'],
      booking_id: 'booking-1',
      id: 'note-1',
      user_id: 'user-1',
      user: null,
    },
    error: null,
  };
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: () => makeChain(() => rowFor(table), 'read'),
      update: () => makeChain(() => rowFor(table), 'update'),
    }),
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          removedFiles.push(paths);
          return { data: null, error: null };
        },
      }),
    },
  }),
}));

vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: async () => ({ actorId: 'user-1', organizationId: 'org-1' }),
}));

const { updateNote } = await import('@/lib/services/organizer/organizer-notes-service');
const { OrganizerConflictError } =
  await import('@/lib/services/organizer/organizer-service-errors');

const baseInput = {
  bookingId: 'booking-1',
  noteId: 'note-1',
  authHeader: 'Bearer token',
  organizationId: 'org-1',
  noteText: 'tweede',
  attachments: [],
};

beforeEach(() => {
  eqCalls.length = 0;
  removedFiles.length = 0;
  updateRows = [{ id: 'note-1' }];
});

describe('organizer-notes-service.updateNote compare-and-set', () => {
  it('only updates the note that still has the loaded updated_at', async () => {
    await updateNote({ ...baseInput, expectedUpdatedAt: LOADED_AT });

    expect(eqCalls).toContainEqual(['updated_at', LOADED_AT]);
  });

  it('throws a conflict, and keeps the attachments, when another organiser saved first', async () => {
    updateRows = [];

    const attempt = updateNote({ ...baseInput, expectedUpdatedAt: LOADED_AT });

    await expect(attempt).rejects.toBeInstanceOf(OrganizerConflictError);
    await expect(attempt).rejects.toThrow('intussen gewijzigd');
    expect(removedFiles).toEqual([]);
  });

  it('does not check the timestamp when the client sends none', async () => {
    await updateNote(baseInput);

    expect(eqCalls.some(([column]) => column === 'updated_at')).toBe(false);
  });
});
