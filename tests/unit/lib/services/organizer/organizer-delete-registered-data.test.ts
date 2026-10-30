import { beforeEach, describe, expect, it, vi } from 'vitest';

interface OrganizerRow {
  id: string;
  email: string;
  auth_user_id: string;
  role: string[];
  organization_id: string;
}

let organizerRow: OrganizerRow;
let creatorCounts: Record<string, number> = {};
const deletedUserIds: string[] = [];
const updatedRoles: string[][] = [];

function usersTable() {
  const chain = {
    select: () => chain,
    eq: () => chain,
    contains: () => chain,
    single: async () => ({ data: organizerRow, error: null }),
    update: (values: { role: string[] }) => {
      updatedRoles.push(values.role);
      return { eq: async () => ({ error: null }) };
    },
    delete: () => ({
      eq: async (_column: string, id: string) => {
        deletedUserIds.push(id);
        return { error: null };
      },
    }),
  };
  return chain;
}

function creatorReferenceTable(table: string) {
  return {
    select: () => ({
      eq: async () => ({ count: creatorCounts[table] ?? 0, error: null }),
    }),
  };
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => (table === 'users' ? usersTable() : creatorReferenceTable(table)),
  }),
}));

const { deleteOrganizer, OrganizerHasRegisteredDataError, ORGANIZER_HAS_REGISTERED_DATA_MESSAGE } =
  await import('@/lib/services/organization/organizer-manage-service');

beforeEach(() => {
  organizerRow = {
    id: 'organizer-1',
    email: 'b@example.test',
    auth_user_id: 'auth-b',
    role: ['organizer'],
    organization_id: 'org-a',
  };
  creatorCounts = {};
  deletedUserIds.length = 0;
  updatedRoles.length = 0;
});

describe('deleteOrganizer with registered data', () => {
  it('refuses with the Dutch message when the organizer registered a payment', async () => {
    creatorCounts = { booking_payments: 1 };

    const attempt = deleteOrganizer('organizer-1');

    await expect(attempt).rejects.toBeInstanceOf(OrganizerHasRegisteredDataError);
    await expect(attempt).rejects.toThrow(ORGANIZER_HAS_REGISTERED_DATA_MESSAGE);
    expect(deletedUserIds).toEqual([]);
  });

  it('refuses when the organizer created a trip', async () => {
    creatorCounts = { trips: 2 };

    await expect(deleteOrganizer('organizer-1')).rejects.toBeInstanceOf(
      OrganizerHasRegisteredDataError,
    );
    expect(deletedUserIds).toEqual([]);
  });

  it('deletes an organizer without registered data', async () => {
    await expect(deleteOrganizer('organizer-1')).resolves.toMatch(/deleted successfully/);
    expect(deletedUserIds).toEqual(['organizer-1']);
  });

  it('still only drops the organizer role for a multi-role user with registered data', async () => {
    organizerRow.role = ['organizer', 'guide'];
    creatorCounts = { booking_payments: 3 };

    await expect(deleteOrganizer('organizer-1')).resolves.toMatch(/role removed/);
    expect(updatedRoles).toEqual([['guide']]);
    expect(deletedUserIds).toEqual([]);
  });
});
