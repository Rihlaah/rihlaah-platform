import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HajjSeasonPermissionError,
  HajjSeasonStateError,
} from '@/lib/services/hajj-seasons/hajj-season-errors';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

// Card #764: an organiser deletes a season that is not published. The service role only comes in
// after the organiser's own client could write the season.

const mocks = vi.hoisted(() => ({
  openWritableSeason: vi.fn(),
  deleteHajjSeasonRows: vi.fn(),
  deleteHajjDraftDocuments: vi.fn(),
  sendAlert: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/services/hajj-seasons/hajj-season-service', () => ({
  openWritableSeason: mocks.openWritableSeason,
}));
vi.mock('@/lib/repositories/hajj-season-delete-repository', () => ({
  deleteHajjSeasonRows: mocks.deleteHajjSeasonRows,
  deleteHajjDraftDocuments: mocks.deleteHajjDraftDocuments,
}));

const { deleteHajjSeason } = await import('@/lib/services/hajj-seasons/hajj-season-delete-service');

const REQUEST = { authHeader: 'Bearer token', organizationId: 'org-1', seasonId: 'season-1' };

function openSeason(status: string) {
  mocks.openWritableSeason.mockResolvedValue({
    opened: { client: {}, organizationId: 'org-1' },
    row: { id: 'season-1', status },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  openSeason('draft');
  mocks.deleteHajjSeasonRows.mockResolvedValue({ ok: true, draftIds: ['d1', 'd2'] });
});

describe('deleteHajjSeason', () => {
  it.each(['draft', 'archived'])(
    'deletes a season that is %s, with its documents',
    async (status) => {
      openSeason(status);

      await deleteHajjSeason(REQUEST);

      expect(mocks.deleteHajjSeasonRows).toHaveBeenCalledWith({
        organizationId: 'org-1',
        seasonId: 'season-1',
      });
      expect(mocks.deleteHajjDraftDocuments.mock.calls.map(([id]) => id)).toEqual(['d1', 'd2']);
      expect(mocks.sendAlert).not.toHaveBeenCalled();
    },
  );

  it('refuses a published season', async () => {
    openSeason('published');

    await expect(deleteHajjSeason(REQUEST)).rejects.toBeInstanceOf(HajjSeasonStateError);
    expect(mocks.deleteHajjSeasonRows).not.toHaveBeenCalled();
  });

  it('deletes nothing for someone who may only read', async () => {
    mocks.openWritableSeason.mockRejectedValue(new HajjSeasonPermissionError());

    await expect(deleteHajjSeason(REQUEST)).rejects.toBeInstanceOf(HajjSeasonPermissionError);
    expect(mocks.deleteHajjSeasonRows).not.toHaveBeenCalled();
  });

  it.each([
    ['SEASON_PUBLISHED', HajjSeasonStateError],
    ['SEASON_NOT_FOUND', OrganizerNotFoundError],
    ['deadlock', Error],
  ])('passes the refusal %s on and keeps the documents', async (errorMessage, type) => {
    mocks.deleteHajjSeasonRows.mockResolvedValue({ ok: false, errorMessage });

    await expect(deleteHajjSeason(REQUEST)).rejects.toBeInstanceOf(type);
    expect(mocks.deleteHajjDraftDocuments).not.toHaveBeenCalled();
  });

  it('reports documents that stayed behind, and goes on with the others', async () => {
    mocks.deleteHajjDraftDocuments.mockRejectedValueOnce(new Error('storage down'));

    await deleteHajjSeason(REQUEST);

    expect(mocks.deleteHajjDraftDocuments).toHaveBeenCalledTimes(2);
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        message: 'Folders in pilgrim-documents/drafts/hajj: d1',
      }),
    );
  });
});
