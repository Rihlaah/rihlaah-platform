'use client';

import { useEffect, useState } from 'react';

import { HERO_TILE_COUNT, nextRotation, startRotation } from '@/lib/utils/hajj-hero-rotation';

const SLIDE_MS = 5000;

// jsdom and very old browsers have no matchMedia: they keep the start photos.
function mayMove(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Calls `tick` every five seconds while the tab is visible; returns the way to stop. */
function everySlide(tick: () => void): () => void {
  let timer: number | null = null;
  const stop = () => {
    if (timer !== null) {
      window.clearInterval(timer);
    }
    timer = null;
  };
  const start = () => {
    if (timer === null && !document.hidden) {
      timer = window.setInterval(tick, SLIDE_MS);
    }
  };
  const followVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', followVisibility);
  start();
  return () => {
    stop();
    document.removeEventListener('visibilitychange', followVisibility);
  };
}

/** The photo on each tile, and whether the photos move (never for less motion). */
export function useHeroRotation(photoCount: number) {
  const [rotation, setRotation] = useState(() => startRotation(photoCount));
  const [isMoving, setIsMoving] = useState(false);
  const rotates = photoCount > HERO_TILE_COUNT;

  useEffect(() => {
    if (!rotates || !mayMove()) {
      return undefined;
    }
    // A frame first, so the start photos are painted before they begin to zoom.
    const frame = window.requestAnimationFrame(() => setIsMoving(true));
    const stop = everySlide(() => setRotation((current) => nextRotation(current).state));
    return () => {
      window.cancelAnimationFrame(frame);
      stop();
    };
  }, [rotates]);

  return { slots: rotation.slots, isMoving };
}
