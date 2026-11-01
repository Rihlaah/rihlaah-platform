import { beforeEach, describe, expect, it, vi } from 'vitest';

let guideRow: object | null = null;
let leadTrips: Array<{ trip_name: string | null }> = [];
const deleteGuideRowMock = vi.fn(() => ({ eq: () => Promise.resolve({ error: null }) }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'trips') {
        return { select: () => ({ eq: async () => ({ data: leadTrips, error: null }) }) };
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({ data: guideRow, error: null }),
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
        delete: deleteGuideRowMock,
      };
    },
    storage: { from: () => ({ remove: vi.fn() }) },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  guideRow = {
    id: 'guide-1',
    auth_user_id: null,
    organization_id: 'org-1',
    profile_photo_url: null,
  };
  leadTrips = [];
});

describe('deleteGuide lead-guide rule (card #473)', () => {
  it('refuses with the trip name when the guide leads a trip', async () => {
    leadTrips = [{ trip_name: 'Umrah Juni' }];
    const { deleteGuide, GuideIsLeadGuideError } =
      await import('@/lib/services/guide/guide-manage-service');

    const attempt = deleteGuide('guide-1');

    await expect(attempt).rejects.toBeInstanceOf(GuideIsLeadGuideError);
    await expect(attempt).rejects.toMatchObject({
      publicMessage:
        'Deze begeleider is hoofdbegeleider van Umrah Juni. Wijs eerst een andere hoofdbegeleider aan.',
    });
    expect(deleteGuideRowMock).not.toHaveBeenCalled();
  });

  it('deletes a guide that leads no trip', async () => {
    const { deleteGuide } = await import('@/lib/services/guide/guide-manage-service');

    await deleteGuide('guide-1');

    expect(deleteGuideRowMock).toHaveBeenCalled();
  });
});
