import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #764: the rows of a season in one call, and the documents of each draft.

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), list: vi.fn(), remove: vi.fn(), from: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: mocks.rpc, storage: { from: mocks.from } }),
}));

const { deleteHajjDraftDocuments, deleteHajjSeasonRows } =
  await import('@/lib/repositories/hajj-season-delete-repository');

const FILES: Record<string, string[]> = {
  'drafts/hajj/d1': ['0', 'nusuk'],
  'drafts/hajj/d1/0': ['passport_1.jpg', 'pasfoto_1.png'],
  'drafts/hajj/d1/nusuk': ['bevestiging.pdf'],
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.from.mockReturnValue({ list: mocks.list, remove: mocks.remove });
  mocks.list.mockImplementation(async (folder: string) => ({
    data: (FILES[folder] ?? []).map((name) => ({ name })),
    error: null,
  }));
  mocks.remove.mockResolvedValue({ error: null });
});

describe('deleteHajjSeasonRows', () => {
  const target = { organizationId: 'org-1', seasonId: 'season-1' };

  it('names the season and its organisation, and returns the drafts', async () => {
    mocks.rpc.mockResolvedValue({ data: { registrations: 2, draft_ids: ['d1'] }, error: null });

    expect(await deleteHajjSeasonRows(target)).toEqual({ ok: true, draftIds: ['d1'] });
    expect(mocks.rpc).toHaveBeenCalledWith('rpc_delete_hajj_season', {
      p_season_id: 'season-1',
      p_organization_id: 'org-1',
    });
  });

  it('returns the refusal of the database', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'SEASON_PUBLISHED' } });

    expect(await deleteHajjSeasonRows(target)).toEqual({
      ok: false,
      errorMessage: 'SEASON_PUBLISHED',
    });
  });
});

describe('deleteHajjDraftDocuments', () => {
  it('removes every document of the draft and nothing else', async () => {
    await deleteHajjDraftDocuments('d1');

    expect(mocks.from).toHaveBeenCalledWith('pilgrim-documents');
    expect(mocks.remove).toHaveBeenCalledWith([
      'drafts/hajj/d1/0/passport_1.jpg',
      'drafts/hajj/d1/0/pasfoto_1.png',
      'drafts/hajj/d1/nusuk/bevestiging.pdf',
    ]);
  });

  it('asks for nothing when the draft has no documents', async () => {
    await deleteHajjDraftDocuments('empty');

    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it.each([
    ['read', () => mocks.list.mockResolvedValue({ data: null, error: new Error('down') })],
    ['removed', () => mocks.remove.mockResolvedValue({ error: new Error('down') })],
  ])('fails when the documents cannot be %s', async (_label, breakStorage) => {
    breakStorage();

    await expect(deleteHajjDraftDocuments('d1')).rejects.toThrow('down');
  });
});
