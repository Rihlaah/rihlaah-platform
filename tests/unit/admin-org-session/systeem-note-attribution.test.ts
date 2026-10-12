import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #281: a note whose user_id is null was written by a Rihlaah admin
// acting as organizer, not by a caller whose users-row join is simply
// missing -- it renders "Administrator" instead of "Onbekende gebruiker" in
// all three places that format a note author: organizer-notes-service.ts,
// pilgrim-repository.ts and pilgrim-note-service.ts.

interface QueryResult {
  data: unknown;
  error: unknown;
}

// Generic chainable + thenable fake: every filter/mutation method returns
// the same object, `.single()` resolves `result`, and awaiting the chain
// directly (no terminal call, as a plain update().eq() does) also resolves
// `result` via `.then()`.
function makeAdminChain(result: QueryResult): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.update = () => chain;
  chain.insert = (payload: unknown) => {
    insertedPayloads.push(payload);
    return chain;
  };
  chain.single = async () => result;
  chain.then = (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return chain;
}

// One table-keyed queue shared by every getSupabaseAdmin() consumer in this
// file (organizer-notes-service.ts and pilgrim-note-service.ts both go
// through it) -- vi.mock is hoisted and module-scoped, so only one factory
// per path can exist.
const adminTableQueues: Record<string, QueryResult[]> = {};
const insertedPayloads: unknown[] = [];

function queueAdminResult(table: string, result: QueryResult): void {
  (adminTableQueues[table] ??= []).push(result);
}

function nextAdminResult(table: string): QueryResult {
  return adminTableQueues[table]?.shift() ?? { data: null, error: null };
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => makeAdminChain(nextAdminResult(table)) }),
}));

const authenticateOrganizerMock = vi.fn();
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizerMock(...args),
}));

let pilgrimNotesListResult: QueryResult;
const browserFromMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => browserFromMock(table) },
}));

function makeBrowserListChain(result: QueryResult): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.order = () => Promise.resolve(result);
  return chain;
}

beforeEach(() => {
  for (const key of Object.keys(adminTableQueues)) {
    delete adminTableQueues[key];
  }
  authenticateOrganizerMock.mockReset().mockResolvedValue({
    dbUserId: 'organizer-1',
    organizationId: 'org-1',
    actorId: 'organizer-1',
  });
  insertedPayloads.length = 0;
  browserFromMock.mockReset().mockImplementation((table: string) => {
    if (table !== 'pilgrim_notes') {
      throw new Error(`Unexpected table: ${table}`);
    }
    return makeBrowserListChain(pilgrimNotesListResult);
  });
});

describe('organizer-notes-service.updateNote author attribution', () => {
  async function runUpdateNote(updatedUserId: string | null, updatedUser: unknown) {
    queueAdminResult('booking_notes', {
      data: { attachments: [], booking_id: 'booking-1' },
      error: null,
    }); // fetchNoteWithBookingId
    queueAdminResult('bookings', {
      data: { id: 'booking-1', organization_id: 'org-1' },
      error: null,
    });
    queueAdminResult('booking_notes', { data: null, error: null }); // update
    queueAdminResult('booking_notes', {
      data: { id: 'note-1', note_text: 'hi', user_id: updatedUserId, user: updatedUser },
      error: null,
    }); // fetchNoteWithUser

    const { updateNote } = await import('@/lib/services/organizer/organizer-notes-service');
    return updateNote({
      bookingId: 'booking-1',
      noteId: 'note-1',
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      noteText: 'hi',
      attachments: [],
    });
  }

  it('renders "Administrator" when user_id is null', async () => {
    const result = await runUpdateNote(null, null);
    expect(result.author_name).toBe('Administrator');
  });

  it('renders "Onbekende gebruiker" for a non-null user_id with a missing join', async () => {
    const result = await runUpdateNote('some-user-id', null);
    expect(result.author_name).toBe('Onbekende gebruiker');
  });

  it('renders the joined name for a non-null user_id with a resolved join', async () => {
    const result = await runUpdateNote('some-user-id', { first_name: 'Musa', last_name: 'Umrah' });
    expect(result.author_name).toBe('Musa Umrah');
  });
});

// Card #281: the platform writes notes with the service-role client, so the
// DB scrub trigger never sees the admin grant -- the platform itself must
// store a null author for an admin acting as organizer.
describe('organizer-notes-service.createNote stored author', () => {
  async function runCreateNote() {
    queueAdminResult('bookings', {
      data: { id: 'booking-1', organization_id: 'org-1' },
      error: null,
    });
    queueAdminResult('booking_notes', {
      data: { id: 'note-1', note_text: 'hi', user_id: null, user: null },
      error: null,
    });

    const { createNote } = await import('@/lib/services/organizer/organizer-notes-service');
    return createNote({
      bookingId: 'booking-1',
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      noteText: 'hi',
      attachments: [],
    });
  }

  it('stores user_id null for an admin acting through an org grant', async () => {
    authenticateOrganizerMock.mockResolvedValue({
      dbUserId: 'admin-users-row',
      organizationId: 'org-1',
      actorId: null,
      actsViaAdminGrant: true,
    });

    const result = await runCreateNote();

    expect(insertedPayloads).toEqual([expect.objectContaining({ user_id: null })]);
    expect(result.author_id).toBeNull();
  });

  it('stores the organizer users.id for a normal organizer', async () => {
    const result = await runCreateNote();

    expect(insertedPayloads).toEqual([expect.objectContaining({ user_id: 'organizer-1' })]);
    expect(result.author_id).toBe('organizer-1');
  });
});

describe('pilgrimService.getNotesByPilgrimId author attribution', () => {
  async function fetchFirstNoteName(userId: string | null, user: unknown) {
    pilgrimNotesListResult = {
      data: [{ id: 'note-1', pilgrim_id: 'pilgrim-1', user_id: userId, user }],
      error: null,
    };
    const { pilgrimService } = await import('@/lib/repositories/pilgrim-repository');
    const notes = await pilgrimService.getNotesByPilgrimId('pilgrim-1');
    return (notes[0] as { user_name: string }).user_name;
  }

  it('renders "Administrator" when user_id is null', async () => {
    expect(await fetchFirstNoteName(null, null)).toBe('Administrator');
  });

  it('renders "Onbekende gebruiker" for a non-null user_id with a missing join', async () => {
    expect(await fetchFirstNoteName('some-user-id', null)).toBe('Onbekende gebruiker');
  });

  it('renders the joined name for a non-null user_id with a resolved join', async () => {
    expect(
      await fetchFirstNoteName('some-user-id', { first_name: 'Musa', last_name: 'Umrah' }),
    ).toBe('Musa Umrah');
  });
});

describe('pilgrim-note-service.updatePilgrimNote author attribution', () => {
  async function runUpdate(userId: string | null, user: unknown) {
    queueAdminResult('pilgrim_notes', {
      data: { attachment_url: null, attachment_urls: [] },
      error: null,
    }); // precondition fetch
    queueAdminResult('pilgrim_notes', { data: null, error: null }); // update
    queueAdminResult('pilgrim_notes', {
      data: { id: 'note-1', note_text: 'hi', attachment_urls: [], user_id: userId, user },
      error: null,
    }); // fetchUpdatedNote

    const { updatePilgrimNote } = await import('@/lib/services/pilgrim/pilgrim-note-service');
    return updatePilgrimNote('note-1', { note_text: 'hi', contact_method: 'Telefoon' });
  }

  it('renders "Administrator" when user_id is null', async () => {
    const result = await runUpdate(null, null);
    expect(result.user_name).toBe('Administrator');
  });

  it('renders "Onbekende gebruiker" for a non-null user_id with a missing join', async () => {
    const result = await runUpdate('some-user-id', null);
    expect(result.user_name).toBe('Onbekende gebruiker');
  });
});
