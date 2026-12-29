import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #772: the storage and table calls of the conversion, with the service role.

const mocks = vi.hoisted(() => ({
  copy: vi.fn(),
  remove: vi.fn(),
  insert: vi.fn(),
  queries: [] as { table: string; calls: unknown[][] }[],
  result: { data: null as unknown, error: null as { message: string } | null },
}));

function chain(table: string) {
  const query = { table, calls: [] as unknown[][] };
  mocks.queries.push(query);
  const builder: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(mocks.result).then(resolve),
  };
  for (const method of ['select', 'eq', 'is', 'limit', 'update', 'maybeSingle']) {
    builder[method] = (...args: unknown[]) => {
      query.calls.push([method, ...args]);
      return builder;
    };
  }
  builder.insert = mocks.insert;
  return builder;
}

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: chain,
    storage: {
      from: (bucket: string) => ({
        copy: mocks.copy,
        remove: mocks.remove,
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://s.test/${bucket}/${path}` },
        }),
      }),
    },
  }),
}));

const store = await import('@/lib/repositories/hajj-conversion-store-repository');

beforeEach(() => {
  vi.resetAllMocks();
  mocks.queries.length = 0;
  mocks.result = { data: null, error: null };
  mocks.copy.mockResolvedValue({ error: null });
  mocks.insert.mockResolvedValue({ error: null });
});

describe('stored files', () => {
  it('uses the pilgrim documents bucket', () => {
    expect(store.pilgrimDocumentUrl('a.jpg')).toBe('https://s.test/pilgrim-documents/a.jpg');
  });

  it('copies within the bucket', async () => {
    await expect(store.copyStoredDocument('from', 'to')).resolves.toBe('copied');
    expect(mocks.copy).toHaveBeenCalledWith('from', 'to');
  });

  it.each([
    [{ message: 'The resource already exists' }, 'exists'],
    [{ message: 'Duplicate', statusCode: '409' }, 'exists'],
    [{ message: 'Object not found', statusCode: '404' }, 'failed'],
  ])('answers %o as %s', async (error, outcome) => {
    mocks.copy.mockResolvedValue({ error });

    await expect(store.copyStoredDocument('from', 'to')).resolves.toBe(outcome);
  });
});

describe('pilgrim documents', () => {
  it('looks for the file of one pilgrim', async () => {
    mocks.result = { data: [{ id: 'd-1' }], error: null };

    await expect(store.hasPilgrimDocument({ pilgrimId: 'p-1', url: 'u' })).resolves.toBe(true);
    expect(mocks.queries[0].calls).toContainEqual(['eq', 'pilgrim_id', 'p-1']);
    expect(mocks.queries[0].calls).toContainEqual(['eq', 'document_url', 'u']);
  });

  it('throws when the documents cannot be read', async () => {
    mocks.result = { data: null, error: { message: 'down' } };

    await expect(store.hasPilgrimDocument({ pilgrimId: 'p-1', url: 'u' })).rejects.toThrow('down');
  });

  it('adds a document with its upload date', async () => {
    const added = await store.insertPilgrimDocument({
      pilgrimId: 'p-1',
      name: 'n',
      type: 'passport',
      url: 'u',
    });

    expect(added).toBe(true);
    expect(mocks.insert).toHaveBeenCalledWith({
      pilgrim_id: 'p-1',
      document_name: 'n',
      document_type: 'passport',
      document_url: 'u',
      upload_date: expect.any(String),
    });
  });
});

describe('pilgrim logins', () => {
  it('reads one pilgrim of the organisation', async () => {
    mocks.result = { data: { email: 'a@b.test' }, error: null };

    await store.fetchConversionPilgrim({ pilgrimId: 'p-1', organizationId: 'org-1' });

    expect(mocks.queries[0].calls).toContainEqual(['eq', 'organization_id', 'org-1']);
  });

  it('links a login only to a pilgrim without one', async () => {
    await store.linkPilgrimLogin({ pilgrimId: 'p-1', organizationId: 'org-1', authUserId: 'a-1' });

    expect(mocks.queries[0].calls).toContainEqual(['update', { auth_user_id: 'a-1' }]);
    expect(mocks.queries[0].calls).toContainEqual(['eq', 'organization_id', 'org-1']);
    expect(mocks.queries[0].calls).toContainEqual(['is', 'auth_user_id', null]);
  });
});
