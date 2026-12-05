'use client';

// Card #683: pointer dragging as a hook. Hands every move to the caller as a delta in client pixels, so
// mouse, touch and pen all work the same and the element keeps the pointer while dragging.

import { useCallback, useRef } from 'react';

import type { PointerEvent as ReactPointerEvent } from 'react';

interface DragState {
  pointerId: number;
  lastX: number;
  lastY: number;
}

export function usePointerDrag(onMove: (delta: { dx: number; dy: number }) => void) {
  const drag = useRef<DragState | null>(null);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY };
  }, []);

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) {
        return;
      }
      drag.current = { ...current, lastX: event.clientX, lastY: event.clientY };
      onMove({ dx: event.clientX - current.lastX, dy: event.clientY - current.lastY });
    },
    [onMove],
  );

  const onPointerUp = useCallback(() => {
    drag.current = null;
  }, []);

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}
