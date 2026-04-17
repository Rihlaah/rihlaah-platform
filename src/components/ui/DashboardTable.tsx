'use client';

import React from 'react';
import Image from 'next/image';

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
}: DashboardTableProps<T>) {
  const handleSort = (field: string) => {
    if (onSort) {
      onSort(field);
    }
  };

  if (loading) {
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
                    onClick={() => col.sortable && col.field && handleSort(col.field)}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <span>{col.header}</span>
                    </div>
                  </th>
                ))}
                {showActionColumn && (
                  <th className="sticky right-0 z-10 bg-gray-50 py-3 pr-6 text-right align-middle text-base font-medium tracking-wider text-gray-500 uppercase shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)]"></th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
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
                    <td className="sticky right-0 z-10 bg-white py-4 pr-6 text-right align-middle text-base font-medium whitespace-nowrap shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)] group-hover:bg-gray-50">
                      <div className="ml-auto h-10 w-10 animate-pulse rounded bg-gray-200"></div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Empty state is handled by parent component, so we don't render anything if data is empty
  if (data.length === 0) {
    return null;
  }

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((col, idx) => {
                // Extract width classes from className for th element
                const widthClasses =
                  col.className
                    ?.match(/\b(w-\d+|w-full|w-auto|min-w-\d+|max-w-\S+)\b/g)
                    ?.join(' ') || '';
                const otherClasses =
                  col.className
                    ?.replace(/text-left/g, '')
                    .replace(/\b(w-\d+|w-full|w-auto|min-w-\d+|max-w-\S+|whitespace-\S+)\b/g, '')
                    .trim() || '';
                return (
                  <th
                    key={idx}
                    className={`px-6 py-3 text-center align-middle text-base font-medium tracking-wider text-gray-500 uppercase ${
                      col.sortable ? 'cursor-pointer hover:bg-gray-100' : ''
                    } ${widthClasses} ${otherClasses}`}
                    onClick={() => col.sortable && col.field && handleSort(col.field)}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <span>{col.header}</span>
                      {col.sortable && col.field && sortField === col.field && (
                        <svg
                          className={`h-4 w-4 transition-transform ${sortDirection === 'desc' ? 'rotate-180' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M5 15l7-7 7 7"
                          />
                        </svg>
                      )}
                    </div>
                  </th>
                );
              })}
              {showActionColumn && (
                <th className="sticky right-0 z-10 bg-gray-50 py-3 pr-6 text-right align-middle text-base font-medium tracking-wider text-gray-500 uppercase shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)]"></th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {data.map((item) => {
              const rowId = getRowId(item);
              return (
                <tr
                  key={rowId}
                  className={`group ${onRowClick ? 'cursor-pointer hover:bg-gray-50' : ''}`}
                  onClick={() => onRowClick && onRowClick(item)}
                >
                  {columns.map((col, idx) => {
                    let content: React.ReactNode;

                    if (col.render) {
                      content = col.render(item);
                    } else if (col.accessor) {
                      content = item[col.accessor];
                    } else {
                      content = null;
                    }

                    // Extract width classes and whitespace classes from className for td element
                    const tdWidthClasses =
                      col.className
                        ?.match(/\b(w-\d+|w-full|w-auto|min-w-\d+|max-w-\S+)\b/g)
                        ?.join(' ') || '';
                    const tdWhitespaceClass = col.className?.includes('whitespace-normal')
                      ? 'whitespace-normal'
                      : 'whitespace-nowrap';
                    const tdOtherClasses =
                      col.className
                        ?.replace(/text-left/g, '')
                        .replace(
                          /\b(w-\d+|w-full|w-auto|min-w-\d+|max-w-\S+|whitespace-\S+)\b/g,
                          '',
                        )
                        .trim() || '';

                    return (
                      <td
                        key={idx}
                        className={`px-6 py-4 text-center align-middle text-base text-gray-900 ${tdWhitespaceClass} ${tdWidthClasses} ${tdOtherClasses}`}
                      >
                        {content}
                      </td>
                    );
                  })}
                  {showActionColumn && (
                    <td className="sticky right-0 z-10 bg-white py-4 pr-6 text-right align-middle text-base font-medium whitespace-nowrap shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)] group-hover:bg-gray-50">
                      <div className="flex justify-end">
                        <button className="text-yellow-400 hover:text-yellow-500">
                          <Image
                            src="/icons/Arrow_icon.png"
                            alt="Navigate"
                            width={40}
                            height={40}
                            className="h-10 w-10 min-w-10 shrink-0 object-contain"
                          />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
