'use client';

import { useTranslations } from 'next-intl';

import { getPaginationItems, type PaginationItem } from '@/lib/utils/pagination-window';

interface PageNumberPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const NAV_BUTTON_CLASS =
  'rounded-md border border-gray-300 bg-white px-3 py-2 text-lg font-medium text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50';
const ACTIVE_PAGE_CLASS = 'bg-yellow-400 text-gray-800';
const INACTIVE_PAGE_CLASS = 'border border-gray-300 bg-white text-gray-500 hover:bg-gray-50';

function PageItem({
  item,
  currentPage,
  onPageChange,
}: {
  item: PaginationItem;
  currentPage: number;
  onPageChange: (page: number) => void;
}) {
  if (typeof item !== 'number') {
    return (
      <span aria-hidden="true" className="px-1 py-2 text-lg text-gray-500">
        …
      </span>
    );
  }
  const isCurrent = item === currentPage;
  return (
    <button
      type="button"
      onClick={() => onPageChange(item)}
      aria-current={isCurrent ? 'page' : undefined}
      className={`rounded-md px-3 py-2 text-lg font-medium ${isCurrent ? ACTIVE_PAGE_CLASS : INACTIVE_PAGE_CLASS}`}
    >
      {item}
    </button>
  );
}

/** Windowed page-number pager ("Vorige 1 … 4 5 6 7 8 … 36 Volgende") that wraps instead of overflowing. */
export default function PageNumberPagination({
  currentPage,
  totalPages,
  onPageChange,
}: PageNumberPaginationProps) {
  const translate = useTranslations('common.pagination');
  return (
    <nav
      aria-label={translate('label')}
      className="mt-6 flex flex-wrap items-center justify-center gap-2"
    >
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className={NAV_BUTTON_CLASS}
      >
        {translate('previous')}
      </button>
      {getPaginationItems(currentPage, totalPages).map((item) => (
        <PageItem key={item} item={item} currentPage={currentPage} onPageChange={onPageChange} />
      ))}
      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className={NAV_BUTTON_CLASS}
      >
        {translate('next')}
      </button>
    </nav>
  );
}
