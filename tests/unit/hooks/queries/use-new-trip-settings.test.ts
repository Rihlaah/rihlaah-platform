// @vitest-environment jsdom
import { createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ReactNode } from 'react';

// Card #853: what a new trip starts from.

const findByOrganizationId = vi.hoisted(() => vi.fn());
vi.mock('@/lib/database', () => ({ tripSettingsService: { findByOrganizationId } }));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const { useNewTripSettings } = await import('@/hooks/queries/useSettings');
const { DEFAULT_TRIP_SCHEDULE_SETTINGS } = await import('@/lib/utils/trip-schedule-settings');

const render = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return renderHook(() => useNewTripSettings('org-1'), { wrapper }).result;
};

beforeEach(() => findByOrganizationId.mockReset());

describe('useNewTripSettings', () => {
  it('gives the defaults to an organization without settings', async () => {
    findByOrganizationId.mockResolvedValue(null);
    const result = render();

    await waitFor(() => expect(findByOrganizationId).toHaveBeenCalledWith('org-1'));
    expect(result.current).toEqual({
      schedule: DEFAULT_TRIP_SCHEDULE_SETTINGS,
      roomCountMode: 'from_bookings',
    });
  });

  it('gives the times and the room count mode of the organization', async () => {
    findByOrganizationId.mockResolvedValue({
      first_night_cutoff_time: '03:00:00',
      room_count_mode: 'fixed',
    });
    const result = render();

    await waitFor(() => expect(result.current.roomCountMode).toBe('fixed'));
    expect(result.current.schedule.firstNightCutoff).toBe('03:00');
  });
});
