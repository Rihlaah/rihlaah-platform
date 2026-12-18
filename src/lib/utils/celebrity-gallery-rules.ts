// Card #757: the pure rules of the Celebrity template's hero gallery, as the live theme behaves:
// a free-scrolling thumbnail row, one thumbnail per entry, the video as the last entry.

export interface RowMeasure {
  scrollLeft: number;
  /** Width of the visible part of the row. */
  viewportWidth: number;
  itemWidth: number;
  /** Distance between the left edges of two neighbouring thumbnails. */
  step: number;
  count: number;
}

export interface VisibleRange {
  first: number;
  last: number;
}

export type GalleryEntry =
  | { kind: 'image'; src: string; thumbnailSrc: string }
  | { kind: 'video'; videoId: string; thumbnailSrc: string };

const MIN_SWIPE_DISTANCE = 50;
const VIDEO_THUMBNAIL_PHOTO_INDEX = 3;

/** Where a click on a thumbnail scrolls the row to: one step towards the clicked edge, nothing for a middle thumbnail. */
export function thumbScrollTarget(
  visible: VisibleRange,
  clicked: number,
  count: number,
): number | null {
  if (clicked === visible.last && visible.last < count - 1) {
    return visible.first + 1;
  }
  if (clicked === visible.first && visible.first > 0) {
    return visible.first - 1;
  }
  return null;
}

function shownWidthOf(index: number, row: RowMeasure): number {
  const left = index * row.step - row.scrollLeft;
  const visibleLeft = Math.max(left, 0);
  const visibleRight = Math.min(left + row.itemWidth, row.viewportWidth);
  return Math.max(visibleRight - visibleLeft, 0);
}

/** The thumbnails shown for more than half; null when the row is not measured yet. */
export function visibleRangeOf(row: RowMeasure): VisibleRange | null {
  if (row.step <= 0 || row.count <= 0) {
    return null;
  }
  const shown = Array.from({ length: row.count }, (_unused, index) => index).filter(
    (index) => shownWidthOf(index, row) * 2 > row.itemWidth,
  );
  return shown.length > 0 ? { first: shown[0], last: shown[shown.length - 1] } : null;
}

function maxScrollLeftOf(row: RowMeasure): number {
  return Math.max((row.count - 1) * row.step + row.itemWidth - row.viewportWidth, 0);
}

/** The scroll position that puts this thumbnail at the left edge, never past the end of the row. */
export function scrollLeftForIndex(index: number, row: RowMeasure): number {
  return Math.min(Math.max(index * row.step, 0), maxScrollLeftOf(row));
}

/** The scroll position that brings an off-screen thumbnail into view; null when it is shown already. */
export function revealScrollLeft(index: number, row: RowMeasure): number | null {
  const visible = visibleRangeOf(row);
  if (!visible || (index >= visible.first && index <= visible.last)) {
    return null;
  }
  if (index < visible.first) {
    return scrollLeftForIndex(index, row);
  }
  const rightEdge = index * row.step + row.itemWidth - row.viewportWidth;
  return Math.min(Math.max(rightEdge, 0), maxScrollLeftOf(row));
}

export function nextIndexOf(index: number, count: number): number {
  return count > 0 ? (index + 1) % count : 0;
}

export function previousIndexOf(index: number, count: number): number {
  return count > 0 ? (index - 1 + count) % count : 0;
}

/** 1 = next photo (swipe to the left), -1 = previous (swipe to the right), 0 = too small to count. */
export function swipeDirectionOf(deltaX: number): -1 | 0 | 1 {
  if (Math.abs(deltaX) < MIN_SWIPE_DISTANCE) {
    return 0;
  }
  return deltaX < 0 ? 1 : -1;
}

/** The photos in order, then the video (when there is one); the video's thumbnail is the fourth photo, else the first. */
export function galleryEntriesOf(photos: string[], videoId: string | null): GalleryEntry[] {
  const entries: GalleryEntry[] = photos.map((src) => ({
    kind: 'image',
    src,
    thumbnailSrc: src,
  }));
  if (videoId && photos.length > 0) {
    const thumbnailSrc = photos[VIDEO_THUMBNAIL_PHOTO_INDEX] ?? photos[0];
    entries.push({ kind: 'video', videoId, thumbnailSrc });
  }
  return entries;
}

/**
 * The page is cross-origin isolated (COEP credentialless), so a YouTube frame only loads when the
 * iframe carries the `credentialless` attribute; a browser without it (Firefox) needs the fallback.
 */
export function isVideoFrameAllowed(browser: {
  supportsCredentialless: boolean;
  crossOriginIsolated: boolean;
}): boolean {
  return browser.supportsCredentialless || !browser.crossOriginIsolated;
}
