// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #683: the header shows the Hadj entry only when the current organisation has the module on.
// The flag is read once per organisation, not on every page.

const mocks = vi.hoisted(() => ({
  fetchHajjDashboard: vi.fn(),
  organizationId: { value: 'org-1' as string | null },
}));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  fetchHajjDashboard: mocks.fetchHajjDashboard,
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => mocks.organizationId.value,
}));

async function loadHook() {
  vi.resetModules();
  return (await import('@/hooks/useHajjModuleEnabled')).useHajjModuleEnabled;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.organizationId.value = 'org-1';
});

describe('useHajjModuleEnabled', () => {
  it('is false at first and true once the module is known to be on', async () => {
    mocks.fetchHajjDashboard.mockResolvedValue({ enabled: true });
    const useHajjModuleEnabled = await loadHook();

    const { result } = renderHook(() => useHajjModuleEnabled(true));

    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
    expect(mocks.fetchHajjDashboard).toHaveBeenCalledWith('/api/organizer/hajj/module');
  });

  it('stays false when the module is off', async () => {
    mocks.fetchHajjDashboard.mockResolvedValue({ enabled: false });
    const useHajjModuleEnabled = await loadHook();

    const { result } = renderHook(() => useHajjModuleEnabled(true));

    await waitFor(() => expect(mocks.fetchHajjDashboard).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('stays false and shows nothing when the read fails', async () => {
    mocks.fetchHajjDashboard.mockRejectedValue(new Error('offline'));
    const useHajjModuleEnabled = await loadHook();

    const { result } = renderHook(() => useHajjModuleEnabled(true));

    await waitFor(() => expect(mocks.fetchHajjDashboard).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('reads nothing for the marketer navigation', async () => {
    const useHajjModuleEnabled = await loadHook();

    const { result } = renderHook(() => useHajjModuleEnabled(false));

    expect(result.current).toBe(false);
    expect(mocks.fetchHajjDashboard).not.toHaveBeenCalled();
  });

  it('asks once per organisation, not once per page', async () => {
    mocks.fetchHajjDashboard.mockResolvedValue({ enabled: true });
    const useHajjModuleEnabled = await loadHook();

    const first = renderHook(() => useHajjModuleEnabled(true));
    await waitFor(() => expect(first.result.current).toBe(true));
    const second = renderHook(() => useHajjModuleEnabled(true));

    await waitFor(() => expect(second.result.current).toBe(true));
    expect(mocks.fetchHajjDashboard).toHaveBeenCalledTimes(1);
  });
});
