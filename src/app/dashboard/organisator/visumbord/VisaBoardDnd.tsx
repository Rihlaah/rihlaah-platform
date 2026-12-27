'use client';

import { useState } from 'react';

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';

import { BOARD_COLUMNS } from '@/lib/types/visa-board';
import { dragAnnouncements } from '@/lib/visa/visa-board-copy';
import { useVisaText } from '@/hooks/useVisaText';

import { VisaCardPreview } from './VisaCard';
import VisaColumn from './VisaColumn';

import type { VisaBoardActions } from './use-visa-board-actions';
import type { BoardColumn, VisaBoardRow, VisaBoardTrip } from '@/lib/types/visa-board';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';

interface VisaBoardDndProps {
  trip: VisaBoardTrip;
  actions: VisaBoardActions;
}

const POINTER_ACTIVATION_DISTANCE_PX = 6;

function readRow(event: DragStartEvent | DragEndEvent): VisaBoardRow | null {
  return (event.active.data.current?.row as VisaBoardRow | undefined) ?? null;
}

function isBoardColumn(value: unknown): value is BoardColumn {
  return (BOARD_COLUMNS as readonly unknown[]).includes(value);
}

/** One DndContext per trip, so a card can never be dropped on another trip. */
export default function VisaBoardDnd({ trip, actions }: VisaBoardDndProps) {
  const text = useVisaText();
  const [activeRow, setActiveRow] = useState<VisaBoardRow | null>(null);
  // The drag announcements name the pilgrim: they are written into a masked element.
  const [liveRegion, setLiveRegion] = useState<HTMLDivElement | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: POINTER_ACTIVATION_DISTANCE_PX },
    }),
    useSensor(KeyboardSensor),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveRow(null);
    const row = readRow(event);
    const target = event.over?.id;
    if (row && isBoardColumn(target) && target !== row.board_column) {
      actions.moveCard(row, target);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      accessibility={{
        announcements: dragAnnouncements(text),
        container: liveRegion ?? undefined,
        screenReaderInstructions: { draggable: text.translate('drag.instructions') },
      }}
      onDragStart={(event) => setActiveRow(readRow(event))}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveRow(null)}
    >
      <div ref={setLiveRegion} data-ph-mask />
      <div className="grid gap-4 md:grid-cols-3">
        {BOARD_COLUMNS.map((column) => (
          <VisaColumn key={column} column={column} rows={trip.columns[column]} actions={actions} />
        ))}
      </div>
      <DragOverlay>{activeRow ? <VisaCardPreview row={activeRow} /> : null}</DragOverlay>
    </DndContext>
  );
}
