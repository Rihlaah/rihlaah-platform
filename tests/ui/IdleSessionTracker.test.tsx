import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ACTIVITY_REPORT_INTERVAL_MS } from '@/lib/auth/activity-report';
import IdleSessionTracker from '@/components/auth/IdleSessionTracker';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn().mockResolvedValue({ error: null }) }));

vi.mock('@/lib/supabase/client', () => ({ supabase: { rpc, auth: { signOut: vi.fn() } } }));

describe('IdleSessionTracker activity report', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-25T10:00:00Z') });
    rpc.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports on opening a page and on later use, not while the tab is left alone', () => {
    render(<IdleSessionTracker />);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('record_user_activity');

    vi.advanceTimersByTime(ACTIVITY_REPORT_INTERVAL_MS);
    expect(rpc).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
