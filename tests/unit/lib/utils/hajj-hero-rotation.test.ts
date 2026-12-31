/* eslint-disable no-magic-numbers -- the tests use literal numbers */
import { describe, expect, it } from 'vitest';

import {
  HERO_TILE_COUNT,
  type HeroRotation,
  nextRotation,
  startRotation,
} from '@/lib/utils/hajj-hero-rotation';

const POOL = 7;

function steps(count: number) {
  const changes: ReturnType<typeof nextRotation>[] = [];
  let state: HeroRotation = startRotation(POOL);
  for (let index = 0; index < count; index += 1) {
    const change = nextRotation(state);
    changes.push(change);
    state = change.state;
  }
  return changes;
}

describe('the order of the Hajj hero photos', () => {
  it('starts with the first three photos on the tiles and the rest waiting in order', () => {
    expect(startRotation(POOL)).toEqual({ slots: [0, 1, 2], queue: [3, 4, 5, 6], step: 0 });
  });

  it('gives the tiles turns and lets every photo come round again', () => {
    const changes = steps(8);
    expect(changes.map((change) => change.tile)).toEqual([0, 1, 2, 0, 1, 2, 0, 1]);
    expect(changes.map((change) => change.incoming)).toEqual([3, 4, 5, 6, 0, 1, 2, 3]);
  });

  it('never shows one photo twice', () => {
    for (const change of steps(2 * POOL * HERO_TILE_COUNT)) {
      expect(new Set(change.state.slots).size).toBe(HERO_TILE_COUNT);
    }
  });
});
