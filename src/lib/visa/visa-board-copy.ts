/** Dutch copy helpers of the visa board: pilgrim counts and drag-and-drop announcements. */
import { BOARD_COLUMNS } from '@/lib/types/visa-board';
import { pilgrimFullName } from '@/lib/visa/visa-board-logic';
import { DUTCH_VISA_TEXT, type VisaText } from '@/lib/visa/visa-text';

import type { BoardColumn, VisaBoardRow } from '@/lib/types/visa-board';
import type { Announcements } from '@dnd-kit/core';

export function formatPilgrimCount(count: number, text: VisaText = DUTCH_VISA_TEXT): string {
  return text.translate('pilgrimCount', { count });
}

export const DRAG_SCREEN_READER_INSTRUCTIONS = DUTCH_VISA_TEXT.translate('drag.instructions');

interface DragIdentifiers {
  active: { data: { current?: Record<string, unknown> } };
  over?: { id: string | number } | null;
}

function nameOf(event: Pick<DragIdentifiers, 'active'>, { translate }: VisaText): string {
  const row = event.active.data.current?.row as VisaBoardRow | undefined;
  return row ? pilgrimFullName(row) : translate('drag.pilgrim');
}

function columnLabelOf(over: DragIdentifiers['over'], { translate }: VisaText): string | null {
  const id = over?.id;
  return (BOARD_COLUMNS as readonly unknown[]).includes(id)
    ? translate(`columns.${id as BoardColumn}`)
    : null;
}

/** The screen reader announcements of a drag, in the language of `text`. */
export function dragAnnouncements(text: VisaText): Announcements {
  const { translate } = text;
  return {
    onDragStart: (event) => translate('drag.start', { name: nameOf(event, text) }),
    onDragOver: (event) => {
      const column = columnLabelOf(event.over, text);
      return column ? translate('drag.over', { name: nameOf(event, text), column }) : undefined;
    },
    onDragEnd: (event) => {
      const column = columnLabelOf(event.over, text);
      const name = nameOf(event, text);
      return column
        ? translate('drag.end', { name, column })
        : translate('drag.released', { name });
    },
    onDragCancel: () => translate('drag.cancel'),
  };
}

export const DRAG_ANNOUNCEMENTS: Announcements = dragAnnouncements(DUTCH_VISA_TEXT);
