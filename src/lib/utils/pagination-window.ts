export type PaginationItem = number | 'ellipsis-start' | 'ellipsis-end';

const PAGES_AROUND_CURRENT = 2;
// first + last + current + two ellipses around the neighbour window
const FIXED_ITEM_COUNT = 5;
const MAX_ITEMS_WITHOUT_ELLIPSIS = 2 * PAGES_AROUND_CURRENT + FIXED_ITEM_COUNT;

function pageRange(firstPage: number, lastPage: number): number[] {
  return Array.from({ length: lastPage - firstPage + 1 }, (_, index) => firstPage + index);
}

/**
 * Page numbers to render in a pager: the first and last page, the current
 * page with PAGES_AROUND_CURRENT neighbours on each side, and ellipses for
 * the gaps. Keeps a pager with many pages within a single short row.
 */
export function getPaginationItems(currentPage: number, totalPages: number): PaginationItem[] {
  if (totalPages <= MAX_ITEMS_WITHOUT_ELLIPSIS) {
    return pageRange(1, totalPages);
  }

  const windowStart = Math.max(2, currentPage - PAGES_AROUND_CURRENT);
  const windowEnd = Math.min(totalPages - 1, currentPage + PAGES_AROUND_CURRENT);
  const leadingGap: PaginationItem[] = windowStart > 2 ? ['ellipsis-start'] : [];
  const trailingGap: PaginationItem[] = windowEnd < totalPages - 1 ? ['ellipsis-end'] : [];

  return [1, ...leadingGap, ...pageRange(windowStart, windowEnd), ...trailingGap, totalPages];
}
