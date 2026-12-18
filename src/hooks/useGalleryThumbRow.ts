'use client';

import { useCallback, useEffect, useRef } from 'react';

import {
  revealScrollLeft,
  type RowMeasure,
  scrollLeftForIndex,
  thumbScrollTarget,
  visibleRangeOf,
} from '@/lib/utils/celebrity-gallery-rules';

import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';

// A mouse drag shorter than this still counts as a click on the thumbnail below.
const DRAG_THRESHOLD_PX = 5;

function measureRow(row: HTMLElement, count: number): RowMeasure | null {
  const [first, second] = Array.from(row.children) as HTMLElement[];
  if (!first) {
    return null;
  }
  const step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
  return {
    scrollLeft: row.scrollLeft,
    viewportWidth: row.clientWidth,
    itemWidth: first.offsetWidth,
    step,
    count,
  };
}

function scrollRowTo(row: HTMLElement, left: number): void {
  if (typeof row.scrollTo === 'function') {
    row.scrollTo({ left, behavior: 'smooth' });
    return;
  }
  row.scrollLeft = left;
}

interface DragState {
  startX: number;
  startScrollLeft: number;
  moved: boolean;
}

export interface GalleryThumbRow {
  rowRef: RefObject<HTMLDivElement | null>;
  /** Scrolls the row one step when the clicked thumbnail is the first or last visible one. */
  scrollForClick: (clickedIndex: number) => void;
  /** True right after a mouse drag, so the thumbnail under the pointer ignores that click. */
  wasDragged: () => boolean;
  dragHandlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerUp: () => void;
    onPointerLeave: () => void;
  };
}

function useRowFollowsActive(
  rowRef: RefObject<HTMLDivElement | null>,
  count: number,
  activeIndex: number,
): void {
  useEffect(() => {
    const row = rowRef.current;
    const measure = row ? measureRow(row, count) : null;
    const left = row && measure ? revealScrollLeft(activeIndex, measure) : null;
    if (row && left !== null) {
      scrollRowTo(row, left);
    }
  }, [rowRef, activeIndex, count]);
}

function scrollOneStepFor(row: HTMLElement | null, clickedIndex: number, count: number): void {
  const measure = row ? measureRow(row, count) : null;
  const visible = measure ? visibleRangeOf(measure) : null;
  const target = visible ? thumbScrollTarget(visible, clickedIndex, count) : null;
  if (row && measure && target !== null) {
    scrollRowTo(row, scrollLeftForIndex(target, measure));
  }
}

function useMouseDrag(rowRef: RefObject<HTMLDivElement | null>) {
  const drag = useRef<DragState | null>(null);
  const draggedRecently = useRef(false);

  const endDrag = useCallback(() => {
    draggedRecently.current = drag.current?.moved ?? false;
    drag.current = null;
    // The click that ends a drag fires right after the pointer-up; forget the drag after it.
    setTimeout(() => {
      draggedRecently.current = false;
    }, 0);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && rowRef.current) {
      drag.current = {
        startX: event.clientX,
        startScrollLeft: rowRef.current.scrollLeft,
        moved: false,
      };
    }
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const state = drag.current;
    if (!state || !rowRef.current) {
      return;
    }
    const distance = event.clientX - state.startX;
    state.moved = state.moved || Math.abs(distance) > DRAG_THRESHOLD_PX;
    if (state.moved) {
      rowRef.current.scrollLeft = state.startScrollLeft - distance;
    }
  };

  return {
    wasDragged: () => draggedRecently.current,
    dragHandlers: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerLeave: endDrag },
  };
}

/**
 * The scrolling of the thumbnail row: the row follows the active thumbnail, a click on an edge
 * thumbnail scrolls one step on, and a mouse can drag the row (touch scrolls natively).
 */
export function useGalleryThumbRow(count: number, activeIndex: number): GalleryThumbRow {
  const rowRef = useRef<HTMLDivElement>(null);
  useRowFollowsActive(rowRef, count, activeIndex);
  const { wasDragged, dragHandlers } = useMouseDrag(rowRef);
  const scrollForClick = (clickedIndex: number) =>
    scrollOneStepFor(rowRef.current, clickedIndex, count);

  return { rowRef, scrollForClick, wasDragged, dragHandlers };
}
