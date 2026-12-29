import { describe, expect, it } from 'vitest';

import { floatingPanelPlacement } from '@/hooks/useFloatingPanelPlacement';

describe('floatingPanelPlacement', () => {
  it('opens below the trigger when there is room', () => {
    const placement = floatingPanelPlacement({ left: 10, top: 100, bottom: 140, width: 300 }, 900);
    expect(placement).toEqual({
      top: 144,
      left: 10,
      width: 300,
      maxHeight: 752,
      opensUpwards: false,
    });
  });

  it('opens above the trigger near the bottom of the screen', () => {
    const placement = floatingPanelPlacement({ left: 10, top: 800, bottom: 840, width: 300 }, 900);
    expect(placement).toEqual({
      bottom: 104,
      left: 10,
      width: 300,
      maxHeight: 792,
      opensUpwards: true,
    });
  });

  it('stays below when there is even less room above', () => {
    const placement = floatingPanelPlacement({ left: 10, top: 120, bottom: 160, width: 300 }, 400);
    expect(placement.opensUpwards).toBe(false);
    expect(placement.maxHeight).toBe(232);
  });
});
