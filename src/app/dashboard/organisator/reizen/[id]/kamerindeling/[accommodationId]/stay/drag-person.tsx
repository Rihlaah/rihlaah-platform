import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';

import type { GuideSeat } from './room-edits';
import type { ReactNode } from 'react';

/** Who is dragged. A pilgrim's own room is looked up; the others bring the room they leave. */
export type DraggedPerson =
  | { kind: 'pilgrim'; pilgrimId: string }
  | { kind: 'guide'; guideId: string; from: GuideSeat | null }
  | { kind: 'organizer'; userId: string; from: GuideSeat };

/** Where somebody is dropped; no room is "Niet geplaatst". */
export interface DropTarget {
  hotelId: string;
  roomId: string | null;
}

function dragId(person: DraggedPerson, hotelId: string): string {
  if (person.kind === 'pilgrim') {
    return `pilgrim:${hotelId}:${person.pilgrimId}`;
  }
  const id = person.kind === 'guide' ? person.guideId : person.userId;
  return `${person.kind}:${hotelId}:${id}`;
}

interface DragPersonProps {
  person: DraggedPerson;
  hotelId: string;
  disabled: boolean;
  className: string;
  children: ReactNode;
  /** A button beside the part that is dragged, for example to take the person out of the room. */
  action?: ReactNode;
}

export default function DragPerson(props: DragPersonProps) {
  const { person, hotelId, disabled, className, children, action } = props;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({ id: dragId(person, hotelId), data: { person }, disabled });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={`flex gap-2 ${className} ${isDragging ? 'relative z-10 shadow-lg' : ''}`}
    >
      <div
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className={`min-w-0 flex-1 ${disabled ? '' : 'cursor-grab touch-manipulation'}`}
      >
        {children}
      </div>
      {action}
    </div>
  );
}
