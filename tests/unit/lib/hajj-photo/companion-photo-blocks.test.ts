/* eslint-disable no-magic-numbers -- the counts are what is tested */
import { describe, expect, it } from 'vitest';

import {
  companionBlockCount,
  highestPersonIndexOf,
  isRemovableCompanionBlock,
} from '@/lib/hajj-photo/companion-photo-blocks';

const NONE = { announced: 0, addedByHand: 0, highestWithFiles: 0, maximum: 9 };

describe('companion photo blocks', () => {
  it('shows one block per announced co-traveller', () => {
    expect(companionBlockCount({ ...NONE, announced: 2 })).toBe(2);
    expect(companionBlockCount(NONE)).toBe(0);
  });

  it('adds blocks by hand and keeps blocks that have files', () => {
    expect(companionBlockCount({ ...NONE, announced: 2, addedByHand: 3 })).toBe(3);
    expect(companionBlockCount({ ...NONE, announced: 1, highestWithFiles: 4 })).toBe(4);
  });

  it('never goes above the season maximum', () => {
    expect(companionBlockCount({ ...NONE, announced: 5, maximum: 3 })).toBe(3);
    expect(companionBlockCount({ ...NONE, addedByHand: 2, maximum: 0 })).toBe(0);
  });

  it('removes only the last block, and only when it was added by hand', () => {
    expect(isRemovableCompanionBlock(3, { count: 3, announced: 2 })).toBe(true);
    expect(isRemovableCompanionBlock(2, { count: 3, announced: 1 })).toBe(false);
    expect(isRemovableCompanionBlock(2, { count: 2, announced: 2 })).toBe(false);
  });

  it('finds the highest person with files', () => {
    expect(highestPersonIndexOf([0, 3, 1])).toBe(3);
    expect(highestPersonIndexOf([])).toBe(0);
  });
});
