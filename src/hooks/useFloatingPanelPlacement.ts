'use client';

import { useCallback, useLayoutEffect, useState } from 'react';

/** Space between the trigger and the panel, in pixels. */
const PANEL_GAP = 4;

/** Height the panel wants below the trigger before it opens upwards instead. */
const PREFERRED_PANEL_HEIGHT = 320;

export interface FloatingPanelPlacement {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  opensUpwards: boolean;
}

export type TriggerRect = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'width'>;

/**
 * Where a `position: fixed` panel goes next to [triggerRect]: below it, or above it when there is
 * too little room below and more room above (like a native select).
 */
export function floatingPanelPlacement(
  triggerRect: TriggerRect,
  viewportHeight: number,
): FloatingPanelPlacement {
  const spaceBelow = viewportHeight - triggerRect.bottom - PANEL_GAP * 2;
  const spaceAbove = triggerRect.top - PANEL_GAP * 2;
  const opensUpwards = spaceBelow < PREFERRED_PANEL_HEIGHT && spaceAbove > spaceBelow;
  const horizontal = { left: triggerRect.left, width: triggerRect.width };
  if (opensUpwards) {
    const bottom = viewportHeight - triggerRect.top + PANEL_GAP;
    return { ...horizontal, bottom, maxHeight: spaceAbove, opensUpwards };
  }
  return {
    ...horizontal,
    top: triggerRect.bottom + PANEL_GAP,
    maxHeight: spaceBelow,
    opensUpwards,
  };
}

/**
 * Keeps a fixed panel attached to [triggerRef] while [isOpen]: it follows page scroll, scroll inside
 * any container and window resizes. Rendering the panel in a portal with this placement means no
 * `overflow: hidden` ancestor can clip it (card #735 finding: the language list was cut off by
 * the pilgrim card on complete-profile).
 */
export function useFloatingPanelPlacement(
  triggerRef: React.RefObject<HTMLElement | null>,
  isOpen: boolean,
): FloatingPanelPlacement | null {
  const [placement, setPlacement] = useState<FloatingPanelPlacement | null>(null);

  const measure = useCallback(() => {
    const trigger = triggerRef.current;
    if (trigger) {
      setPlacement(floatingPanelPlacement(trigger.getBoundingClientRect(), window.innerHeight));
    }
  }, [triggerRef]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPlacement(null);
      return;
    }
    measure();
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [isOpen, measure]);

  return placement;
}
