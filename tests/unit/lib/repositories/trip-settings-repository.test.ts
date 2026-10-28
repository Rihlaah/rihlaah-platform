import { beforeEach, describe, expect, it, vi } from 'vitest';

let selectResult: { data: unknown; error: unknown } = { data: null, error: null };
const insertedPayloads: unknown[] = [];
const singleMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => selectResult,
          single: singleMock,
        }),
      }),
      insert: (payload: unknown) => {
        insertedPayloads.push(payload);
        return { select: () => ({ single: async () => ({ data: { id: 'new' }, error: null }) }) };
      },
    }),
  },
}));

beforeEach(() => {
  selectResult = { data: null, error: null };
  insertedPayloads.length = 0;
  singleMock.mockReset();
});

describe('tripSettingsService.findByOrganizationId', () => {
  it('answers null for an organization without a settings row', async () => {
    const { tripSettingsService } = await import('@/lib/repositories/trip-settings-repository');
    expect(await tripSettingsService.findByOrganizationId('org-1')).toBeNull();
    expect(singleMock).not.toHaveBeenCalled();
  });
});

describe('tripSettingsService.getOrCreate', () => {
  it('creates the defaults when no row exists', async () => {
    const { tripSettingsService } = await import('@/lib/repositories/trip-settings-repository');
    const settings = await tripSettingsService.getOrCreate('org-1');
    expect(settings).toEqual({ id: 'new' });
    expect(insertedPayloads).toHaveLength(1);
  });

  it('returns the existing row without inserting', async () => {
    selectResult = { data: { id: 'existing' }, error: null };
    const { tripSettingsService } = await import('@/lib/repositories/trip-settings-repository');
    expect(await tripSettingsService.getOrCreate('org-1')).toEqual({ id: 'existing' });
    expect(insertedPayloads).toHaveLength(0);
  });
});
