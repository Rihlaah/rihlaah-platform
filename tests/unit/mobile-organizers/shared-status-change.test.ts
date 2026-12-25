// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { confirmSharedStatusChange } from '@/lib/helpers/shared-status-change';

// Card #817: blocking a begeleider or pilgrim also blocks the mobile organizer
// role on the same row, so it is never done without saying so.

const confirmMock = vi.fn();

afterEach(() => {
  vi.unstubAllGlobals();
  confirmMock.mockReset();
});

describe('confirmSharedStatusChange', () => {
  it('asks when the row also holds the app organizer role', () => {
    vi.stubGlobal('confirm', confirmMock.mockReturnValue(false));

    expect(confirmSharedStatusChange(['guide', 'app_organizer'], 'Doorgaan?')).toBe(false);
    expect(confirmMock).toHaveBeenCalledWith('Doorgaan?');
  });

  it.each([[['guide']], [['pilgrim']], [undefined]])('goes on without asking for %j', (roles) => {
    vi.stubGlobal('confirm', confirmMock);

    expect(confirmSharedStatusChange(roles, 'Doorgaan?')).toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();
  });
});
