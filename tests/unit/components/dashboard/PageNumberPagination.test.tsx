import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { getPaginationItems } from '@/lib/utils/pagination-window';
import PageNumberPagination from '@/components/dashboard/PageNumberPagination';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// UC-PLAT-331: 500 pilgrims on one trip (36 pages) must not push the pager past a 1280 px viewport.
describe('getPaginationItems', () => {
  it('lists every page when there are few pages', () => {
    expect(getPaginationItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('shows first, last and current ± 2 with ellipses in the middle', () => {
    expect(getPaginationItems(18, 36)).toEqual([
      1,
      'ellipsis-start',
      16,
      17,
      18,
      19,
      20,
      'ellipsis-end',
      36,
    ]);
  });

  it('drops the leading ellipsis on the first page', () => {
    expect(getPaginationItems(1, 36)).toEqual([1, 2, 3, 'ellipsis-end', 36]);
  });

  it('drops the trailing ellipsis on the last page', () => {
    expect(getPaginationItems(36, 36)).toEqual([1, 'ellipsis-start', 34, 35, 36]);
  });
});

describe('PageNumberPagination', () => {
  function renderPager(currentPage: number, onPageChange = vi.fn()) {
    render(
      <PageNumberPagination
        currentPage={currentPage}
        totalPages={36}
        onPageChange={onPageChange}
      />,
      { wrapper },
    );
    return within(screen.getByRole('navigation', { name: 'Paginering' }));
  }

  it('renders at most 9 page buttons for 36 pages, including first, last and current', () => {
    const pager = renderPager(18);

    const pageButtons = pager
      .getAllByRole('button')
      .filter((button) => /^\d+$/.test(button.textContent ?? ''));
    expect(pageButtons.length).toBeLessThanOrEqual(9);
    expect(pager.getByRole('button', { name: '1' })).toBeInTheDocument();
    expect(pager.getByRole('button', { name: '36' })).toBeInTheDocument();
    expect(pager.getByRole('button', { name: '18' })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps the Dutch Vorige / Volgende labels and wraps instead of overflowing', () => {
    const pager = renderPager(1);

    expect(pager.getByRole('button', { name: 'Vorige' })).toBeDisabled();
    expect(pager.getByRole('button', { name: 'Volgende' })).toBeEnabled();
    expect(screen.getByRole('navigation', { name: 'Paginering' })).toHaveClass('flex-wrap');
  });

  it('moves to the next and previous page', () => {
    const onPageChange = vi.fn();
    const pager = renderPager(5, onPageChange);

    fireEvent.click(pager.getByRole('button', { name: 'Volgende' }));
    fireEvent.click(pager.getByRole('button', { name: 'Vorige' }));
    expect(onPageChange.mock.calls).toEqual([[6], [4]]);
  });
});
