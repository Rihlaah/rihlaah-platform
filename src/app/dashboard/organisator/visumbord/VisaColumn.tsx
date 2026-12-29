'use client';

import { useDroppable } from '@dnd-kit/core';

import { useVisaText } from '@/hooks/useVisaText';

import VisaCard from './VisaCard';

import type { VisaBoardActions } from './use-visa-board-actions';
import type { BoardColumn, VisaBoardRow } from '@/lib/types/visa-board';

interface VisaColumnProps {
  column: BoardColumn;
  rows: VisaBoardRow[];
  actions: VisaBoardActions;
}

const DOT_CLASSES: Record<BoardColumn, string> = {
  to_request: 'bg-gray-400',
  requested: 'bg-blue-500',
  approved: 'bg-green-500',
};

const COUNTER_CLASSES: Record<BoardColumn, string> = {
  to_request: 'bg-gray-200 text-gray-700',
  requested: 'bg-blue-100 text-blue-800',
  approved: 'bg-green-100 text-green-800',
};

function ColumnHeader({ column, rows, actions }: VisaColumnProps) {
  const { translate } = useVisaText();
  const showRequestAll = column === 'to_request' && rows.length > 0;
  return (
    <div className="mb-3 flex items-center justify-between gap-2 px-1">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <span aria-hidden className={`h-2 w-2 rounded-full ${DOT_CLASSES[column]}`} />
        {translate(`columns.${column}`)}
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COUNTER_CLASSES[column]}`}>
          {rows.length}
        </span>
      </h3>
      {showRequestAll && (
        <button
          type="button"
          onClick={() => void actions.requestRows(rows)}
          className="text-xs font-semibold text-yellow-700 hover:text-yellow-800 hover:underline"
        >
          {translate('column.requestAll')}
        </button>
      )}
    </div>
  );
}

function EmptyColumnPlaceholder() {
  const { translate } = useVisaText();
  return (
    <div className="flex min-h-32 flex-1 items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-xs text-gray-400">
      {translate('column.dropHere')}
    </div>
  );
}

/** One kanban column; a drop target for the cards of the same trip. */
export default function VisaColumn({ column, rows, actions }: VisaColumnProps) {
  const { translate } = useVisaText();
  const { setNodeRef, isOver } = useDroppable({ id: column });
  const overClass = isOver ? 'ring-2 ring-yellow-400' : '';

  return (
    <section
      ref={setNodeRef}
      aria-label={translate('column.ariaLabel', {
        column: translate(`columns.${column}`),
        count: rows.length,
      })}
      data-column={column}
      className={`flex min-h-48 flex-col rounded-xl bg-gray-100 p-3 ${overClass}`}
    >
      <ColumnHeader column={column} rows={rows} actions={actions} />
      {rows.length === 0 ? (
        <EmptyColumnPlaceholder />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <VisaCard key={row.trip_pilgrim_id} row={row} actions={actions} />
          ))}
        </ul>
      )}
    </section>
  );
}
