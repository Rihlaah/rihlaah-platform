/** Dutch copy helpers of the visa board: pilgrim counts and drag-and-drop announcements. */
import { BOARD_COLUMNS } from '@/lib/types/visa-board';
import { pilgrimFullName } from '@/lib/visa/visa-board-logic';
import { VISA_COLUMN_LABELS } from '@/lib/visa/visa-labels';

import type { BoardColumn, VisaBoardRow } from '@/lib/types/visa-board';
import type { Announcements } from '@dnd-kit/core';

export function formatPilgrimCount(count: number): string {
  return count === 1 ? '1 pelgrim' : `${count} pelgrims`;
}

export const DRAG_SCREEN_READER_INSTRUCTIONS =
  'Druk op spatie of enter om een pelgrim op te pakken. Gebruik de pijltjestoetsen om naar een andere kolom te gaan en druk opnieuw op spatie om neer te zetten. Druk op escape om te annuleren.';

interface DragIdentifiers {
  active: { data: { current?: Record<string, unknown> } };
  over?: { id: string | number } | null;
}

function nameOf(event: Pick<DragIdentifiers, 'active'>): string {
  const row = event.active.data.current?.row as VisaBoardRow | undefined;
  return row ? pilgrimFullName(row) : 'Pelgrim';
}

function columnLabelOf(over: DragIdentifiers['over']): string | null {
  const id = over?.id;
  return (BOARD_COLUMNS as readonly unknown[]).includes(id)
    ? VISA_COLUMN_LABELS[id as BoardColumn]
    : null;
}

export const DRAG_ANNOUNCEMENTS: Announcements = {
  onDragStart: (event) => `${nameOf(event)} opgepakt`,
  onDragOver: (event) => {
    const column = columnLabelOf(event.over);
    return column ? `${nameOf(event)} staat boven kolom ${column}` : undefined;
  },
  onDragEnd: (event) => {
    const column = columnLabelOf(event.over);
    return column
      ? `${nameOf(event)} neergezet in ${column}`
      : `${nameOf(event)} losgelaten, niet verplaatst`;
  },
  onDragCancel: () => 'Verplaatsen geannuleerd',
};
