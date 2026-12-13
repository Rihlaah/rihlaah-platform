import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #683: the service-role writes of "Document toevoegen". The draft folder comes from one
// atomic RPC; the column is set in ONE conditional statement that only matches while it is empty.

interface FakeResult {
  data: unknown;
  error: { message: string; code?: string } | null;
}

const state = vi.hoisted(() => ({
  calls: [] as { method: string; args: unknown[] }[],
  result: { data: null, error: null } as FakeResult,
}));

function record(method: string) {
  return (...args: unknown[]) => {
    state.calls.push({ method, args });
    return builder;
  };
}

const builder: Record<string, unknown> = {};
for (const method of ['from', 'update', 'select', 'eq', 'is']) {
  builder[method] = record(method);
}
builder.maybeSingle = async () => state.result;
builder.then = (resolve: (value: FakeResult) => unknown) => resolve(state.result);
builder.rpc = async (...args: unknown[]) => {
  state.calls.push({ method: 'rpc', args });
  return state.result;
};

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => builder }));

const { claimMainBookerDocument, ensureRegistrationDraft, readMainBookerDocumentPath } =
  await import('@/lib/services/hajj-document-add/add-document-store');

const TARGET = { registrationId: 'reg-1', organizationId: 'org-1' };
const PATH = 'drafts/hajj/draft-1/0/pasfoto_1.png';

beforeEach(() => {
  state.calls = [];
  state.result = { data: null, error: null };
});

describe('ensureRegistrationDraft', () => {
  it('asks the service-role RPC for the draft of this registration and organisation', async () => {
    state.result = { data: 'draft-1', error: null };

    await expect(ensureRegistrationDraft('reg-1', 'org-1')).resolves.toBe('draft-1');
    expect(state.calls).toContainEqual({
      method: 'rpc',
      args: [
        'rpc_ensure_hajj_registration_draft',
        { p_registration_id: 'reg-1', p_organization_id: 'org-1' },
      ],
    });
  });

  it('returns null for REGISTRATION_NOT_FOUND and throws on any other error', async () => {
    state.result = { data: null, error: { message: 'REGISTRATION_NOT_FOUND', code: 'P0002' } };
    await expect(ensureRegistrationDraft('reg-1', 'org-1')).resolves.toBeNull();

    state.result = { data: null, error: { message: 'connection refused' } };
    await expect(ensureRegistrationDraft('reg-1', 'org-1')).rejects.toThrow();
  });
});

describe('claimMainBookerDocument', () => {
  it('sets the column of the main booker only while it is still empty, in one statement', async () => {
    state.result = { data: [{ id: 'person-1' }], error: null };

    await expect(
      claimMainBookerDocument({ ...TARGET, column: 'photo_path', path: PATH }),
    ).resolves.toBe(true);
    expect(state.calls).toEqual([
      { method: 'from', args: ['hajj_registration_persons'] },
      { method: 'update', args: [{ photo_path: PATH }] },
      { method: 'eq', args: ['registration_id', 'reg-1'] },
      { method: 'eq', args: ['organization_id', 'org-1'] },
      { method: 'eq', args: ['is_main_applicant', true] },
      { method: 'is', args: ['photo_path', null] },
      { method: 'select', args: ['id'] },
    ]);
  });

  it('is false when no row matched (the column was filled meanwhile)', async () => {
    state.result = { data: [], error: null };

    await expect(
      claimMainBookerDocument({ ...TARGET, column: 'passport_path', path: PATH }),
    ).resolves.toBe(false);
  });

  it('throws on a database error without the path in the message', async () => {
    state.result = { data: null, error: { message: 'boom', code: '42501' } };

    const failure = claimMainBookerDocument({ ...TARGET, column: 'photo_path', path: PATH });

    await expect(failure).rejects.toThrow();
    await expect(failure).rejects.not.toThrow(/drafts\//);
  });
});

describe('readMainBookerDocumentPath', () => {
  it("reads the main booker's current value of the column", async () => {
    state.result = { data: { passport_path: PATH }, error: null };

    await expect(readMainBookerDocumentPath({ ...TARGET, column: 'passport_path' })).resolves.toBe(
      PATH,
    );
    expect(state.calls).toContainEqual({ method: 'eq', args: ['is_main_applicant', true] });
  });

  it('throws on a database error', async () => {
    state.result = { data: null, error: { message: 'boom' } };

    await expect(readMainBookerDocumentPath({ ...TARGET, column: 'photo_path' })).rejects.toThrow();
  });
});
