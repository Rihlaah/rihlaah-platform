import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #683/#770: the service-role writes of the organiser's documents. The draft folder comes from
// one atomic RPC; every update names the registration and the organisation.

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
for (const method of ['from', 'update', 'select', 'eq', 'neq']) {
  builder[method] = record(method);
}
builder.then = (resolve: (value: FakeResult) => unknown) => resolve(state.result);
builder.rpc = async (...args: unknown[]) => {
  state.calls.push({ method: 'rpc', args });
  return state.result;
};

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => builder }));

const { ensureRegistrationDraft, setNusukConfirmation, setPersonDocument } =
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

describe('setPersonDocument', () => {
  const target = { ...TARGET, personId: 'person-2', column: 'photo_path' as const, path: PATH };

  it('sets the column of one person of this registration and organisation', async () => {
    state.result = { data: [{ id: 'person-2' }], error: null };

    await expect(setPersonDocument(target)).resolves.toBe(true);
    expect(state.calls).toEqual([
      { method: 'from', args: ['hajj_registration_persons'] },
      { method: 'update', args: [{ photo_path: PATH }] },
      { method: 'eq', args: ['registration_id', 'reg-1'] },
      { method: 'eq', args: ['organization_id', 'org-1'] },
      { method: 'eq', args: ['id', 'person-2'] },
      { method: 'select', args: ['id'] },
    ]);
  });

  it('is false when no row matched', async () => {
    state.result = { data: [], error: null };

    await expect(setPersonDocument(target)).resolves.toBe(false);
  });

  it('throws on a database error without the path in the message', async () => {
    state.result = { data: null, error: { message: 'boom', code: '42501' } };

    const failure = setPersonDocument(target);

    await expect(failure).rejects.toThrow();
    await expect(failure).rejects.not.toThrow(/drafts\//);
  });
});

describe('setNusukConfirmation', () => {
  const target = { ...TARGET, path: PATH };

  it('sets the path and the moment, never on a converted registration', async () => {
    state.result = { data: [{ id: 'reg-1' }], error: null };

    await expect(setNusukConfirmation(target)).resolves.toBe(true);
    expect(state.calls).toEqual([
      { method: 'from', args: ['hajj_registrations'] },
      {
        method: 'update',
        args: [
          { nusuk_confirmation_path: PATH, nusuk_confirmation_uploaded_at: expect.any(String) },
        ],
      },
      { method: 'eq', args: ['id', 'reg-1'] },
      { method: 'eq', args: ['organization_id', 'org-1'] },
      { method: 'neq', args: ['status', 'converted'] },
      { method: 'select', args: ['id'] },
    ]);
  });

  it('is false when no row matched and throws on an error', async () => {
    state.result = { data: [], error: null };
    await expect(setNusukConfirmation(target)).resolves.toBe(false);

    state.result = { data: null, error: { message: 'boom' } };
    await expect(setNusukConfirmation(target)).rejects.toThrow();
  });
});
