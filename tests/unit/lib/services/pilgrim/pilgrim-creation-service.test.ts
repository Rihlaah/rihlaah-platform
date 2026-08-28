import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Admin auth fake ─────────────────────────────────────────────────────────
// findOrCreateAuthUser() pages through auth.admin.listUsers() to find an
// existing user by email, then falls back to auth.admin.createUser().

interface FakeAuthUser {
  id: string;
  email: string;
}

interface CreateUserResult {
  data: { user: FakeAuthUser | null };
  error: { message: string } | null;
}

let existingUsers: FakeAuthUser[] = [];
const createUserMock = vi.fn(async (params: { email: string }): Promise<CreateUserResult> => {
  const created = { id: `new-${params.email}`, ...params };
  existingUsers.push(created);
  return { data: { user: created }, error: null };
});

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    auth: {
      admin: {
        listUsers: vi.fn(async ({ page }: { page: number; perPage: number }) => {
          // Single-page fake — all users fit on page 0.
          if (page > 0) {
            return { data: { users: [] }, error: null };
          }
          return { data: { users: existingUsers }, error: null };
        }),
        createUser: createUserMock,
      },
    },
  }),
}));

beforeEach(() => {
  existingUsers = [{ id: 'existing-user-id', email: 'testuser@example.com' }];
  createUserMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-01: findOrCreateAuthUser', () => {
  it('finds an existing auth user by email without creating a duplicate', async () => {
    const { findOrCreateAuthUser } =
      await import('@/lib/services/pilgrim/pilgrim-creation-service');

    const firstCall = await findOrCreateAuthUser('testuser@example.com');
    const secondCall = await findOrCreateAuthUser('testuser@example.com');

    expect(firstCall).toBe('existing-user-id');
    expect(secondCall).toBe('existing-user-id');
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('creates a new auth user for an unknown email', async () => {
    const { findOrCreateAuthUser } =
      await import('@/lib/services/pilgrim/pilgrim-creation-service');

    const newId = await findOrCreateAuthUser('brand-new@regression.rihlaah.com');

    expect(newId).toBe('new-brand-new@regression.rihlaah.com');
    expect(createUserMock).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'brand-new@regression.rihlaah.com', email_confirm: true }),
    );
  });

  it('falls back to a fresh lookup when createUser reports the user already exists', async () => {
    // First search (pre-createUser) finds nothing; createUser then fails with
    // an "already exists" race, and only *after* that do we seed the winning
    // record — so the retry search is what has to find it.
    createUserMock.mockImplementationOnce(async () => {
      existingUsers.push({ id: 'race-winner-id', email: 'race@regression.rihlaah.com' });
      return { data: { user: null }, error: { message: 'User already registered' } };
    });

    const { findOrCreateAuthUser } =
      await import('@/lib/services/pilgrim/pilgrim-creation-service');

    const result = await findOrCreateAuthUser('race@regression.rihlaah.com');

    expect(result).toBe('race-winner-id');
  });
});
