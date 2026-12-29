import { describe, expect, it } from 'vitest';

import {
  galleryEntriesOf,
  isVideoFrameAllowed,
  nextIndexOf,
  previousIndexOf,
  revealScrollLeft,
  type RowMeasure,
  scrollLeftForIndex,
  swipeDirectionOf,
  thumbScrollTarget,
  visibleRangeOf,
} from '@/lib/utils/celebrity-gallery-rules';

// Five thumbnails of 100px, 10px apart, in a 540px row of 7 thumbnails.
const COUNT = 7;
const LAST = COUNT - 1;
const STEP = 110;
const VIEWPORT = 540;
const MAX_SCROLL = LAST * STEP + 100 - VIEWPORT;
const ROW: RowMeasure = {
  scrollLeft: 0,
  viewportWidth: VIEWPORT,
  itemWidth: 100,
  step: STEP,
  count: COUNT,
};
const SWIPE = 80;
const SMALL_MOVE = 20;
const FIRST_VISIBLE_AFTER_SCROLL = 2;
const MIDDLE = 3;
const LAST_VISIBLE = 4;

describe('thumbScrollTarget (the live rule)', () => {
  const visible = { first: FIRST_VISIBLE_AFTER_SCROLL, last: LAST_VISIBLE };

  it('scrolls one step forward from the last visible thumbnail', () => {
    expect(thumbScrollTarget(visible, LAST_VISIBLE, COUNT)).toBe(MIDDLE);
  });

  it('scrolls one step back from the first visible thumbnail', () => {
    expect(thumbScrollTarget(visible, FIRST_VISIBLE_AFTER_SCROLL, COUNT)).toBe(1);
  });

  it('does not scroll for a thumbnail in the middle', () => {
    expect(thumbScrollTarget(visible, MIDDLE, COUNT)).toBeNull();
  });

  it('does not scroll past the last thumbnail', () => {
    expect(thumbScrollTarget({ first: LAST_VISIBLE, last: LAST }, LAST, COUNT)).toBeNull();
  });

  it('does not scroll before the first thumbnail', () => {
    expect(thumbScrollTarget({ first: 0, last: FIRST_VISIBLE_AFTER_SCROLL }, 0, COUNT)).toBeNull();
  });
});

describe('visibleRangeOf', () => {
  it('counts the thumbnails shown for more than half', () => {
    expect(visibleRangeOf(ROW)).toEqual({ first: 0, last: LAST_VISIBLE });
  });

  it('follows the scroll position', () => {
    expect(visibleRangeOf({ ...ROW, scrollLeft: MAX_SCROLL })).toEqual({
      first: FIRST_VISIBLE_AFTER_SCROLL,
      last: LAST,
    });
  });

  it('ignores a thumbnail that is hardly in view', () => {
    expect(visibleRangeOf({ ...ROW, scrollLeft: 70 })).toEqual({ first: 1, last: LAST - 1 });
  });

  it('is null for an unmeasured row', () => {
    expect(visibleRangeOf({ ...ROW, step: 0 })).toBeNull();
  });
});

describe('row scrolling', () => {
  it('puts a thumbnail at the left edge, never past the end of the row', () => {
    expect(scrollLeftForIndex(1, ROW)).toBe(STEP);
    expect(scrollLeftForIndex(LAST, ROW)).toBe(MAX_SCROLL);
    expect(scrollLeftForIndex(0, ROW)).toBe(0);
  });

  it('reveals nothing for a visible thumbnail', () => {
    expect(revealScrollLeft(MIDDLE, ROW)).toBeNull();
  });

  it('reveals a thumbnail past the right edge at the right edge', () => {
    expect(revealScrollLeft(LAST, ROW)).toBe(MAX_SCROLL);
  });

  it('reveals a thumbnail before the left edge at the left edge', () => {
    expect(revealScrollLeft(0, { ...ROW, scrollLeft: MAX_SCROLL })).toBe(0);
  });
});

describe('looping through the photos', () => {
  it('goes on and wraps from the last to the first', () => {
    expect(nextIndexOf(2, COUNT)).toBe(MIDDLE);
    expect(nextIndexOf(LAST, COUNT)).toBe(0);
  });

  it('goes back and wraps from the first to the last', () => {
    expect(previousIndexOf(MIDDLE, COUNT)).toBe(2);
    expect(previousIndexOf(0, COUNT)).toBe(LAST);
  });

  it('stays at 0 for an empty or single list', () => {
    expect(nextIndexOf(0, 1)).toBe(0);
    expect(previousIndexOf(0, 0)).toBe(0);
  });
});

describe('swipeDirectionOf', () => {
  it('maps a swipe to the left to the next photo', () => {
    expect(swipeDirectionOf(-SWIPE)).toBe(1);
  });

  it('maps a swipe to the right to the previous photo', () => {
    expect(swipeDirectionOf(SWIPE)).toBe(-1);
  });

  it('ignores a small movement', () => {
    expect(swipeDirectionOf(SMALL_MOVE)).toBe(0);
  });
});

describe('galleryEntriesOf', () => {
  const photos = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg'];

  it('lists the photos only without a video', () => {
    expect(galleryEntriesOf(photos, null)).toEqual(
      photos.map((src) => ({ kind: 'image', src, thumbnailSrc: src })),
    );
  });

  it('adds the video last, with the fourth photo as its thumbnail', () => {
    const entries = galleryEntriesOf(photos, 'dQw4w9WgXcQ');
    expect(entries).toHaveLength(photos.length + 1);
    expect(entries[photos.length]).toEqual({
      kind: 'video',
      videoId: 'dQw4w9WgXcQ',
      thumbnailSrc: 'd.jpg',
    });
  });

  it('falls back to the first photo for the thumbnail of the video', () => {
    const entries = galleryEntriesOf(['a.jpg', 'b.jpg'], 'dQw4w9WgXcQ');
    expect(entries[2]).toMatchObject({ kind: 'video', thumbnailSrc: 'a.jpg' });
  });
});

describe('isVideoFrameAllowed', () => {
  it('allows the frame when the iframe attribute credentialless exists', () => {
    expect(isVideoFrameAllowed({ supportsCredentialless: true, crossOriginIsolated: true })).toBe(
      true,
    );
  });

  it('allows the frame when the page is not cross-origin isolated', () => {
    expect(isVideoFrameAllowed({ supportsCredentialless: false, crossOriginIsolated: false })).toBe(
      true,
    );
  });

  it('refuses the frame when isolated and the attribute is unsupported', () => {
    expect(isVideoFrameAllowed({ supportsCredentialless: false, crossOriginIsolated: true })).toBe(
      false,
    );
  });
});
