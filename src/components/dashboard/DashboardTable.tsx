'use client';

import React from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';

export interface Column<T> {
  header: string;
  accessor?: keyof T;
  render?: (item: T) => React.ReactNode;
  className?: string;
  sortable?: boolean;
  field?: string;
}

interface DashboardTableProps<T> {
  data: T[];
  columns: Column<T>[];
  onSort?: (field: string) => void;
  sortField?: string | null;
  sortDirection?: 'asc' | 'desc';
  onRowClick?: (item: T) => void;
  loading?: boolean;
  getRowId?: (item: T) => string | number;
  showActionColumn?: boolean;
  /** Names the horizontally scrollable region so keyboard users can reach and scroll it. */
  scrollRegionLabel?: string;
  /** Tighter cells and a plain last (arrow) column instead of a sticky one, for tables that must fit without scrolling. */
  compact?: boolean;
  /** Masks the body rows in session replays. Set it when the rows show personal data. */
  maskRows?: boolean;
}

const COMPACT_ACTION_TH = 'py-3 pe-3 ps-1 text-end align-middle';
const COMPACT_ACTION_TD = 'py-3 pe-3 ps-1 text-end align-middle whitespace-nowrap';
const STICKY_ACTION_TH =
  'sticky end-0 z-10 bg-gray-50 py-3 pe-6 text-end align-middle text-base font-medium tracking-wider text-gray-500 uppercase shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)] rtl:shadow-[4px_0px_6px_-2px_rgba(0,0,0,0.05)]';
const STICKY_ACTION_TD =
  'sticky end-0 z-10 bg-white py-4 pe-6 text-end align-middle text-base font-medium whitespace-nowrap shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)] group-hover:bg-gray-50 rtl:shadow-[4px_0px_6px_-2px_rgba(0,0,0,0.05)]';

function extractWidthClasses(className?: string) {
  return className?.match(/\b(w-\d+|w-full|w-auto|min-w-\d+|max-w-\S+)\b/g)?.join(' ') || '';
}

function extractOtherClasses(className?: string) {
  return (
    className
      ?.replace(/text-left/g, '')
      .replace(/\b(w-\d+|w-full|w-auto|min-w-\d+|max-w-\S+|whitespace-\S+)\b/g, '')
      .trim() || ''
  );
}

function extractWhitespaceClass(className?: string) {
  return className?.includes('whitespace-normal') ? 'whitespace-normal' : 'whitespace-nowrap';
}

function SortIcon({ direction }: { direction?: 'asc' | 'desc' }) {
  return (
    <svg
      className={`h-4 w-4 transition-transform ${direction === 'desc' ? 'rotate-180' : ''}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
    </svg>
  );
}

interface SkeletonRowsProps<T> {
  columns: Column<T>[];
  showActionColumn: boolean;
}

function SkeletonRows<T>({ columns, showActionColumn }: SkeletonRowsProps<T>) {
  return (
    <>
      {[...Array(5)].map((_, i) => (
        <tr key={i} className="group hover:bg-gray-50">
          {columns.map((col, idx) => (
            <td
              key={idx}
              className={`px-6 py-4 text-center align-middle text-base whitespace-nowrap text-gray-900 ${col.className?.replace(/text-left/g, '') || ''}`}
            >
              <div className="h-4 animate-pulse rounded bg-gray-200"></div>
            </td>
          ))}
          {showActionColumn && (
            <td className={STICKY_ACTION_TD}>
              <div className="ms-auto h-10 w-10 animate-pulse rounded bg-gray-200"></div>
            </td>
          )}
        </tr>
      ))}
    </>
  );
}

interface TableLoadingSkeletonProps<T> {
  columns: Column<T>[];
  showActionColumn: boolean;
  onSort?: (field: string) => void;
}

function TableLoadingSkeleton<T>({
  columns,
  showActionColumn,
  onSort,
}: TableLoadingSkeletonProps<T>) {
  return (
    <div className="overflow-hidden rounded-lg bg-white shadow">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className={`px-6 py-3 text-center align-middle text-base font-medium tracking-wider text-gray-500 uppercase ${col.sortable ? 'cursor-pointer hover:bg-gray-100' : ''} ${col.className?.replace(/text-left/g, '') || ''}`}
                  onClick={() => col.sortable && col.field && onSort?.(col.field)}
                >
                  <div className="flex items-center justify-center gap-2">
                    <span>{col.header}</span>
                  </div>
                </th>
              ))}
              {showActionColumn && <th className={STICKY_ACTION_TH}></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            <SkeletonRows columns={columns} showActionColumn={showActionColumn} />
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface TableHeaderCellProps<T> {
  col: Column<T>;
  sortField?: string | null;
  sortDirection?: 'asc' | 'desc';
  onSort?: (field: string) => void;
  compact?: boolean;
}

function TableHeaderCell<T>({
  col,
  sortField,
  sortDirection,
  onSort,
  compact,
}: TableHeaderCellProps<T>) {
  const widthClasses = extractWidthClasses(col.className);
  const otherClasses = extractOtherClasses(col.className);
  const sortableClass = col.sortable ? 'cursor-pointer hover:bg-gray-100' : '';
  const showSortIcon = col.sortable && col.field && sortField === col.field;

  return (
    <th
      className={`${compact ? 'px-2 text-sm tracking-normal' : 'px-6 text-base tracking-wider'} py-3 text-center align-middle font-medium text-gray-500 uppercase ${sortableClass} ${widthClasses} ${otherClasses}`}
      onClick={() => col.sortable && col.field && onSort?.(col.field)}
    >
      <div className="flex items-center justify-center gap-2">
        <span>{col.header}</span>
        {showSortIcon && <SortIcon direction={sortDirection} />}
      </div>
    </th>
  );
}

function TableDataCell<T>({ col, item, compact }: { col: Column<T>; item: T; compact?: boolean }) {
  let content: React.ReactNode;
  if (col.render) {
    content = col.render(item);
  } else if (col.accessor) {
    content = item[col.accessor] as React.ReactNode;
  } else {
    content = null;
  }

  const widthClasses = extractWidthClasses(col.className);
  const whitespaceClass = extractWhitespaceClass(col.className);
  const otherClasses = extractOtherClasses(col.className);

  return (
    <td
      className={`${compact ? 'px-2' : 'px-6'} py-4 text-center align-middle text-base text-gray-900 ${whitespaceClass} ${widthClasses} ${otherClasses}`}
    >
      {content}
    </td>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface TableBodyRowsProps<T extends Record<string, any>> {
  data: T[];
  columns: Column<T>[];
  onRowClick?: (item: T) => void;
  getRowId: (item: T) => string | number;
  showActionColumn: boolean;
  compact?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function TableBodyRows<T extends Record<string, any>>({
  data,
  columns,
  onRowClick,
  getRowId,
  showActionColumn,
  compact,
}: TableBodyRowsProps<T>) {
  const translate = useTranslations('common.table');
  return (
    <>
      {data.map((item) => (
        <tr
          key={getRowId(item)}
          className={`group ${onRowClick ? 'cursor-pointer hover:bg-gray-50' : ''}`}
          onClick={() => onRowClick?.(item)}
        >
          {columns.map((col, idx) => (
            <TableDataCell key={idx} col={col} item={item} compact={compact} />
          ))}
          {showActionColumn && (
            <td className={compact ? COMPACT_ACTION_TD : STICKY_ACTION_TD}>
              <div className="flex justify-end">
                <button type="button" className="text-yellow-400 hover:text-yellow-500">
                  <Image
                    src="/icons/Arrow_icon.png"
                    alt={translate('navigate')}
                    width={40}
                    height={40}
                    className="h-10 w-10 min-w-10 shrink-0 object-contain rtl:-scale-x-100"
                  />
                </button>
              </div>
            </td>
          )}
        </tr>
      ))}
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface TableContentProps<T extends Record<string, any>> {
  data: T[];
  columns: Column<T>[];
  onSort?: (field: string) => void;
  sortField?: string | null;
  sortDirection?: 'asc' | 'desc';
  onRowClick?: (item: T) => void;
  getRowId: (item: T) => string | number;
  showActionColumn: boolean;
  compact?: boolean;
  maskRows?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function TableContent<T extends Record<string, any>>({
  data,
  columns,
  onSort,
  sortField,
  sortDirection,
  onRowClick,
  getRowId,
  showActionColumn,
  compact,
  maskRows,
}: TableContentProps<T>) {
  return (
    <table className="min-w-full divide-y divide-gray-200">
      <thead className="bg-gray-50">
        <tr>
          {columns.map((col, idx) => (
            <TableHeaderCell
              key={idx}
              col={col}
              sortField={sortField}
              sortDirection={sortDirection}
              onSort={onSort}
              compact={compact}
            />
          ))}
          {showActionColumn && <th className={compact ? COMPACT_ACTION_TH : STICKY_ACTION_TH}></th>}
        </tr>
      </thead>
      <tbody
        className="divide-y divide-gray-200 bg-white"
        {...(maskRows ? { [POSTHOG_MASK_ATTRIBUTE]: '' } : {})}
      >
        <TableBodyRows
          data={data}
          columns={columns}
          onRowClick={onRowClick}
          getRowId={getRowId}
          showActionColumn={showActionColumn}
          compact={compact}
        />
      </tbody>
    </table>
  );
}

export function scrollRegionProps(label?: string) {
  return label ? { tabIndex: 0, role: 'region', 'aria-label': label } : {};
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function DashboardTable<T extends Record<string, any>>({
  data,
  columns,
  onSort,
  sortField,
  sortDirection,
  onRowClick,
  loading = false,
  getRowId = (item: T) => item.id || JSON.stringify(item),
  showActionColumn = true,
  scrollRegionLabel,
  compact,
  maskRows,
}: DashboardTableProps<T>) {
  if (loading) {
    return (
      <TableLoadingSkeleton columns={columns} showActionColumn={showActionColumn} onSort={onSort} />
    );
  }

  if (data.length === 0) {
    return null;
  }

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow">
      <div className="overflow-x-auto" {...scrollRegionProps(scrollRegionLabel)}>
        <TableContent
          data={data}
          columns={columns}
          onSort={onSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={onRowClick}
          getRowId={getRowId}
          showActionColumn={showActionColumn}
          compact={compact}
          maskRows={maskRows}
        />
      </div>
    </div>
  );
}
