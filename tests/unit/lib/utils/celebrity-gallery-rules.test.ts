import { describe, expect, it } from 'vitest';

import {
  galleryEntriesOf,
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
const ROW: RowMeasure = { scrollLeft: 0, viewportWidth: 540, itemWidth: 100, step: 110, count: 7 };

describe('thumbScrollTarget (the live rule)', () => {
  const visible = { first: 2, last: 4 };

  it('scrolls one step forward from the last visible thumbnail', () => {
    expect(thumbScrollTarget(visible, 4, 7)).toBe(3);
  });

  it('scrolls one step back from the first visible thumbnail', () => {
    expect(thumbScrollTarget(visible, 2, 7)).toBe(1);
  });

  it('does not scroll for a thumbnail in the middle', () => {
    expect(thumbScrollTarget(visible, 3, 7)).toBeNull();
  });

  it('does not scroll past the last thumbnail', () => {
    expect(thumbScrollTarget({ first: 4, last: 6 }, 6, 7)).toBeNull();
  });

  it('does not scroll before the first thumbnail', () => {
    expect(thumbScrollTarget({ first: 0, last: 2 }, 0, 7)).toBeNull();
  });
});

describe('visibleRangeOf', () => {
  it('counts the thumbnails shown for more than half', () => {
    expect(visibleRangeOf(ROW)).toEqual({ first: 0, last: 4 });
  });

  it('follows the scroll position', () => {
    expect(visibleRangeOf({ ...ROW, scrollLeft: 220 })).toEqual({ first: 2, last: 6 });
  });

  it('ignores a thumbnail that is hardly in view', () => {
    expect(visibleRangeOf({ ...ROW, scrollLeft: 70 })).toEqual({ first: 1, last: 5 });
  });

  it('is null for an unmeasured row', () => {
    expect(visibleRangeOf({ ...ROW, step: 0 })).toBeNull();
  });
});

describe('row scrolling', () => {
  it('puts a thumbnail at the left edge, never past the end of the row', () => {
    expect(scrollLeftForIndex(1, ROW)).toBe(110);
    expect(scrollLeftForIndex(6, ROW)).toBe(220);
    expect(scrollLeftForIndex(0, ROW)).toBe(0);
  });

  it('reveals nothing for a visible thumbnail', () => {
    expect(revealScrollLeft(3, ROW)).toBeNull();
  });

  it('reveals a thumbnail past the right edge at the right edge', () => {
    expect(revealScrollLeft(6, ROW)).toBe(220);
  });

  it('reveals a thumbnail before the left edge at the left edge', () => {
    expect(revealScrollLeft(0, { ...ROW, scrollLeft: 220 })).toBe(0);
  });
});

describe('looping through the photos', () => {
  it('goes on and wraps from the last to the first', () => {
    expect(nextIndexOf(2, 7)).toBe(3);
    expect(nextIndexOf(6, 7)).toBe(0);
  });

  it('goes back and wraps from the first to the last', () => {
    expect(previousIndexOf(3, 7)).toBe(2);
    expect(previousIndexOf(0, 7)).toBe(6);
  });

  it('stays at 0 for an empty or single list', () => {
    expect(nextIndexOf(0, 1)).toBe(0);
    expect(previousIndexOf(0, 0)).toBe(0);
  });
});

describe('swipeDirectionOf', () => {
  it('maps a swipe to the left to the next photo', () => {
    expect(swipeDirectionOf(-80)).toBe(1);
  });

  it('maps a swipe to the right to the previous photo', () => {
    expect(swipeDirectionOf(80)).toBe(-1);
  });

  it('ignores a small movement', () => {
    expect(swipeDirectionOf(20)).toBe(0);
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
    expect(entries).toHaveLength(6);
    expect(entries[5]).toEqual({ kind: 'video', videoId: 'dQw4w9WgXcQ', thumbnailSrc: 'd.jpg' });
  });

  it('falls back to the first photo for the thumbnail of the video', () => {
    const entries = galleryEntriesOf(['a.jpg', 'b.jpg'], 'dQw4w9WgXcQ');
    expect(entries[2]).toMatchObject({ kind: 'video', thumbnailSrc: 'a.jpg' });
  });
});
