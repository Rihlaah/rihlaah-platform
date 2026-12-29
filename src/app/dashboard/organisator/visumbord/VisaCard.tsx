'use client';

import Link from 'next/link';

import { useDraggable } from '@dnd-kit/core';
import { GripVertical, LoaderCircle } from 'lucide-react';

import { pilgrimFullName } from '@/lib/visa/visa-board-logic';
import { useVisaText } from '@/hooks/useVisaText';

import VisaCardDetails from './VisaCardDetails';
import VisaCardMenu from './VisaCardMenu';

import type { VisaBoardActions } from './use-visa-board-actions';
import type { VisaBoardRow } from '@/lib/types/visa-board';
import type { KeyboardEventHandler, PointerEvent } from 'react';

interface VisaCardProps {
  row: VisaBoardRow;
  actions: VisaBoardActions;
}

const CARD_CLASS = 'relative rounded-lg border border-gray-200 bg-white p-3 shadow-sm';

function SelectCheckbox({ row, actions }: VisaCardProps) {
  const { translate } = useVisaText();
  return (
    <input
      type="checkbox"
      checked={actions.selectedIds.has(row.trip_pilgrim_id)}
      onChange={() => actions.toggleSelected(row.trip_pilgrim_id)}
      aria-label={translate('card.select', { name: pilgrimFullName(row) })}
      className="h-4 w-4 shrink-0 rounded border-gray-300 accent-yellow-500"
    />
  );
}

function PilgrimNameLink({ row }: { row: VisaBoardRow }) {
  return (
    <Link
      href={`/dashboard/organisator/pelgrims/${row.pilgrim_id}`}
      draggable={false}
      className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900 hover:underline"
    >
      <span data-ph-mask>{pilgrimFullName(row)}</span>
    </Link>
  );
}

type DragListeners = ReturnType<typeof useDraggable>['listeners'];

/** Pointer drags start anywhere on the card except inside `data-no-drag` (menu, document modal). */
function buildPointerDownHandler(listeners: DragListeners) {
  return (event: PointerEvent<HTMLLIElement>) => {
    if ((event.target as HTMLElement).closest('[data-no-drag]')) {
      return;
    }
    listeners?.onPointerDown?.(event);
  };
}

/** A draggable pilgrim card; the drag handle also starts a keyboard drag. */
export default function VisaCard({ row, actions }: VisaCardProps) {
  const { translate } = useVisaText();
  const isPending = actions.pendingMoves[row.trip_pilgrim_id] !== undefined;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: row.trip_pilgrim_id,
    data: { row },
    disabled: isPending,
  });
  const stateClass = isPending || isDragging ? 'opacity-60' : '';

  return (
    <li
      ref={setNodeRef}
      onPointerDown={buildPointerDownHandler(listeners)}
      aria-busy={isPending}
      data-testid={`visa-card-${row.trip_pilgrim_id}`}
      data-pilgrim-id={row.pilgrim_id}
      className={`${CARD_CLASS} touch-manipulation ${stateClass}`}
    >
      <div className="flex items-center gap-2">
        <span
          {...attributes}
          onKeyDown={listeners?.onKeyDown as KeyboardEventHandler | undefined}
          aria-label={translate('card.move', { name: pilgrimFullName(row) })}
          className="-ms-1 cursor-grab text-gray-300 hover:text-gray-500"
        >
          <GripVertical aria-hidden className="h-4 w-4" />
        </span>
        {row.board_column === 'to_request' && <SelectCheckbox row={row} actions={actions} />}
        <PilgrimNameLink row={row} />
        {isPending && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin text-gray-400" />}
        <VisaCardMenu row={row} actions={actions} disabled={isPending} />
      </div>
      <VisaCardDetails row={row} />
    </li>
  );
}

/** Static clone rendered in the DragOverlay. */
export function VisaCardPreview({ row }: { row: VisaBoardRow }) {
  return (
    <div className={`${CARD_CLASS} cursor-grabbing shadow-lg`}>
      <div className="flex items-center gap-2">
        <GripVertical aria-hidden className="-ms-1 h-4 w-4 text-gray-400" />
        <span className="truncate text-sm font-semibold text-gray-900" data-ph-mask>
          {pilgrimFullName(row)}
        </span>
      </div>
      <VisaCardDetails row={row} interactive={false} />
    </div>
  );
}
