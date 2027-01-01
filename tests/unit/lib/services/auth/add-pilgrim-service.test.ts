import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProvisionAccountError } from '@/lib/auth/provision-account';
import { addPilgrim } from '@/lib/services/auth/add-pilgrim-service';
import { AccountRowConflictError } from '@/lib/services/auth/provisioned-login';

import type * as ProvisionAccountModule from '@/lib/auth/provision-account';

// UC-CHAOS-032: five parallel creates for one e-mail. The loser must end as a
// clean conflict and must not delete what the winner's pilgrim row depends on.

interface Row {
  id: string;
  auth_user_id: string;
  organization_id: string;
  role?: string[];
}

const db = vi.hoisted(() => ({
  users: [] as Row[],
  pilgrims: [] as Row[],
  deletedLogins: [] as string[],
  failPilgrimInsert: false,
  provision: vi.fn(),
}));

function uniqueViolation() {
  return { data: null, error: { code: '23505', message: 'duplicate key value' } };
}

function selectRows(table: Row[], filters: Record<string, string>) {
  const rows = table.filter((row) =>
    Object.entries(filters).every(([key, value]) => (row as never)[key] === value),
  );
  return { data: rows[0] ?? null, error: null };
}

function fakeAdmin() {
  return {
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          db.deletedLogins.push(id);
          return { error: null };
        },
      },
    },
    from(name: 'users' | 'pilgrims') {
      const table = db[name];
      const filters: Record<string, string> = {};
      const builder = {
        select: () => builder,
        eq: (key: string, value: string) => {
          filters[key] = value;
          return builder;
        },
        maybeSingle: async () => selectRows(table, filters),
        insert: (values: Omit<Row, 'id'>) => ({
          select: () => ({
            single: async () => {
              const clash = table.some(
                (row) =>
                  row.organization_id === values.organization_id &&
                  row.auth_user_id === values.auth_user_id,
              );
              if (clash) {
                return uniqueViolation();
              }
              if (name === 'pilgrims' && db.failPilgrimInsert) {
                return { data: null, error: { code: '23503', message: 'fk' } };
              }
              const row = { ...values, id: `${name}-${table.length + 1}` };
              table.push(row);
              return { data: { id: row.id }, error: null };
            },
          }),
        }),
        update: (values: Partial<Row>) => ({
          eq: async (_key: string, id: string) => {
            Object.assign(table.find((row) => row.id === id) ?? {}, values);
            return { error: null };
          },
        }),
        delete: () => ({
          eq: async (_key: string, id: string) => {
            const index = table.findIndex((row) => row.id === id);
            if (index >= 0) {
              table.splice(index, 1);
            }
            return { error: null };
          },
        }),
        then: undefined,
      };
      return builder;
    },
  };
}

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => fakeAdmin() }));
vi.mock('@/lib/auth/provision-account', async (importOriginal) => ({
  ...(await importOriginal<typeof ProvisionAccountModule>()),
  provisionAccount: db.provision,
}));

const SERVER_ERROR = 500;
const BAD_REQUEST = 400;
const input = {
  organization_id: 'org-1',
  status: 'active',
  pilgrim: { email: 'a+b@resend.dev', first_name: 'A', last_name: 'B' },
} as never;
const actor = { authUserId: 'actor', actorId: 'actor-user' } as never;

describe('addPilgrim race safety', () => {
  beforeEach(() => {
    db.users.length = 0;
    db.pilgrims.length = 0;
    db.deletedLogins.length = 0;
    db.provision.mockReset();
    db.failPilgrimInsert = false;
  });

  it.each([true, false])(
    'stores the staff mark of the request: %s (card #869)',
    async (isStaff) => {
      db.provision.mockResolvedValue({ authUserId: 'login-1', created: true, neverSignedIn: true });
      await addPilgrim({ ...(input as object), is_staff: isStaff } as never, actor);
      expect(db.pilgrims).toEqual([expect.objectContaining({ is_staff: isStaff })]);
    },
  );

  describe('an account that already works for the company (card #869)', () => {
    const guideAccount = () => {
      db.provision.mockResolvedValue({
        authUserId: 'login-1',
        created: false,
        neverSignedIn: false,
      });
      db.users.push({
        id: 'u-1',
        auth_user_id: 'login-1',
        organization_id: 'org-1',
        role: ['guide'],
      });
    };

    it('also gets the pilgrim role, so the app shows the trip', async () => {
      guideAccount();
      await addPilgrim(input, actor);
      expect(db.users.map((row) => row.role)).toEqual([['guide', 'pilgrim']]);
      expect(db.pilgrims).toHaveLength(1);
    });

    it('keeps its old roles when the pilgrim cannot be stored', async () => {
      guideAccount();
      db.failPilgrimInsert = true;
      await expect(addPilgrim(input, actor)).rejects.toThrow();
      expect(db.users.map((row) => row.role)).toEqual([['guide']]);
    });
  });

  it('stores one pilgrim and keeps the login when a racer already stored the pilgrim', async () => {
    db.provision.mockResolvedValue({ authUserId: 'login-1', created: true, neverSignedIn: true });
    db.pilgrims.push({ id: 'racer', auth_user_id: 'login-1', organization_id: 'org-1' });
    await expect(addPilgrim(input, actor)).rejects.toBeInstanceOf(AccountRowConflictError);
    expect(db.deletedLogins).toEqual([]);
    expect(db.pilgrims).toHaveLength(1);
  });

  it('keeps the users row that the stored pilgrim relies on', async () => {
    db.provision.mockResolvedValue({ authUserId: 'login-1', created: false, neverSignedIn: true });
    db.pilgrims.push({ id: 'racer', auth_user_id: 'login-1', organization_id: 'org-1' });
    await expect(addPilgrim(input, actor)).rejects.toBeInstanceOf(AccountRowConflictError);
    expect(db.users.map((row) => row.auth_user_id)).toEqual(['login-1']);
  });

  it('treats a users row inserted by a racer as existing', async () => {
    db.provision.mockResolvedValue({ authUserId: 'login-1', created: false, neverSignedIn: true });
    db.users.push({ id: 'users-9', auth_user_id: 'login-1', organization_id: 'org-1' });
    await expect(addPilgrim(input, actor)).resolves.toBe('pilgrims-1');
  });

  it('removes the login and users row it created when nothing else stored a pilgrim', async () => {
    db.provision.mockResolvedValue({ authUserId: 'login-2', created: true, neverSignedIn: true });
    db.failPilgrimInsert = true;
    await expect(addPilgrim(input, actor)).rejects.toThrow('Failed to insert');
    expect(db.deletedLogins).toEqual(['login-2']);
    expect(db.users).toHaveLength(0);
  });

  it('retries provisioning once when the login function answers a server error', async () => {
    db.provision
      .mockRejectedValueOnce(new ProvisionAccountError(SERVER_ERROR, 'internal_error'))
      .mockResolvedValueOnce({ authUserId: 'login-3', created: false, neverSignedIn: true });
    await expect(addPilgrim(input, actor)).resolves.toBe('pilgrims-1');
    expect(db.provision).toHaveBeenCalledTimes(2);
  });

  it('does not retry a refusal', async () => {
    db.provision.mockRejectedValue(new ProvisionAccountError(BAD_REQUEST, 'invalid_request'));
    await expect(addPilgrim(input, actor)).rejects.toBeInstanceOf(ProvisionAccountError);
    expect(db.provision).toHaveBeenCalledTimes(1);
  });
});
