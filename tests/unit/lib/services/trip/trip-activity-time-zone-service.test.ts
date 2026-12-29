import { beforeEach, describe, expect, it, vi } from 'vitest';

const recorded = vi.hoisted(() => ({
  payload: null as Record<string, unknown> | null,
  result: { data: { id: 'activity-1' } as unknown, error: null as { message: string } | null },
}));

vi.mock('@/lib/supabase/admin', () => {
  const chain: Record<string, unknown> = {};
  const record = (payload: Record<string, unknown>) => {
    recorded.payload = payload;
    return chain;
  };
  chain.insert = vi.fn(record);
  chain.update = vi.fn(record);
  chain.select = vi.fn(() => chain);
  chain.eq = vi.fn(() => chain);
  chain.single = vi.fn(() => Promise.resolve(recorded.result));
  return { getSupabaseAdmin: () => ({ from: () => chain }) };
});

vi.mock('@/lib/services/trip/trip-archive-guard', () => ({
  isTripArchivedById: vi.fn().mockResolvedValue(false),
}));

const { updateActivity } = await import('@/lib/services/trip/trip-activity-service');
const { createSingleActivity } = await import('@/lib/services/trip/trip-schedule-service');

const BASE_INPUT = { date: '2026-12-14', time: '14:15', name: 'Ontbijt' };

beforeEach(() => {
  recorded.payload = null;
  recorded.result = { data: { id: 'activity-1' }, error: null };
});

describe('createSingleActivity time zone', () => {
  it('stores the zone the organiser picked', async () => {
    await createSingleActivity('trip-1', { ...BASE_INPUT, time_zone: 'Asia/Jakarta' });
    expect(recorded.payload).toMatchObject({ time_zone: 'Asia/Jakarta' });
  });

  it('sends no zone when the client sent none, so the server fills its default', async () => {
    await createSingleActivity('trip-1', BASE_INPUT);
    expect(recorded.payload).not.toHaveProperty('time_zone');
  });

  it('refuses an unknown zone before it reaches the database', async () => {
    await expect(
      createSingleActivity('trip-1', { ...BASE_INPUT, time_zone: 'Mars/Olympus_Mons' }),
    ).rejects.toThrow('INVALID_TIME_ZONE');
    expect(recorded.payload).toBeNull();
  });

  it('reports a database refusal as INVALID_TIME_ZONE', async () => {
    recorded.result = { data: null, error: { message: 'INVALID_TIME_ZONE' } };
    await expect(
      createSingleActivity('trip-1', { ...BASE_INPUT, time_zone: 'Asia/Jakarta' }),
    ).rejects.toThrow('INVALID_TIME_ZONE');
  });
});

describe('updateActivity time zone', () => {
  const params = { tripId: 'trip-1', activityId: 'activity-1' };

  it('stores a changed zone', async () => {
    await updateActivity({ ...params, input: { ...BASE_INPUT, time_zone: 'Europe/London' } });
    expect(recorded.payload).toMatchObject({ time_zone: 'Europe/London' });
  });

  it('leaves the stored zone alone when the client sends none', async () => {
    await updateActivity({ ...params, input: BASE_INPUT });
    expect(recorded.payload).not.toHaveProperty('time_zone');
  });

  it('refuses an unknown zone', async () => {
    await expect(
      updateActivity({ ...params, input: { ...BASE_INPUT, time_zone: 'Etc/GMT+3' } }),
    ).rejects.toThrow('INVALID_TIME_ZONE');
  });

  it('reports a database refusal as INVALID_TIME_ZONE', async () => {
    recorded.result = { data: null, error: { message: 'INVALID_TIME_ZONE' } };
    await expect(
      updateActivity({ ...params, input: { ...BASE_INPUT, time_zone: 'Europe/London' } }),
    ).rejects.toThrow('INVALID_TIME_ZONE');
  });
});

describe('show_in_schedule is always true (card #682)', () => {
  it('createSingleActivity writes true even when the caller sends false', async () => {
    await createSingleActivity('trip-1', { ...BASE_INPUT, show_in_schedule: false } as never);
    expect(recorded.payload).toMatchObject({ show_in_schedule: true });
  });

  it('updateActivity writes true even when the caller sends false', async () => {
    await updateActivity({
      tripId: 'trip-1',
      activityId: 'activity-1',
      input: { ...BASE_INPUT, show_in_schedule: false } as never,
    });
    expect(recorded.payload).toMatchObject({ show_in_schedule: true });
  });
});
