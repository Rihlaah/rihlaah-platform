import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { readDeviceTimeZone } from '@/lib/utils/time-zone/device-time-zone';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

const ORIGINAL_TZ = process.env.TZ;
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)('with the process time zone %s', (processZone) => {
  it('reads the device zone from the browser', () => {
    process.env.TZ = processZone;
    expect(readDeviceTimeZone()).toBe(processZone);
    const { result } = renderHook(() => useDeviceTimeZone());
    expect(result.current).toBe(processZone);
  });
});

describe('useDeviceTimeZone', () => {
  it('re-reads the zone when the window gets focus again (the user travelled)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const { result } = renderHook(() => useDeviceTimeZone());
    expect(result.current).toBe('Europe/Amsterdam');

    process.env.TZ = 'Asia/Riyadh';
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current).toBe('Asia/Riyadh');
  });

  it('re-reads the zone when the tab becomes visible again', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const { result } = renderHook(() => useDeviceTimeZone());

    process.env.TZ = 'America/Los_Angeles';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe('America/Los_Angeles');
  });

  it('stops listening after unmount', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const { result, unmount } = renderHook(() => useDeviceTimeZone());
    unmount();
    process.env.TZ = 'Asia/Riyadh';
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current).toBe('Europe/Amsterdam');
  });
});
