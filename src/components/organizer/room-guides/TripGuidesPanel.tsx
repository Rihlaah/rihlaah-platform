import { useTranslations } from 'next-intl';

import { formatGuideName } from '@/lib/helpers/group-guides';
import { disabledReasonText, resolveGuideRoomAction } from '@/lib/helpers/room-guides';
import SectionTitle from '@/components/layout/SectionTitle';

import GuideBadge from './GuideBadge';

import type { GuideRoomAction, TripGuideEntry } from '@/lib/helpers/room-guides';
import type { Translate } from '@/lib/i18n/translate';
import type { RoomAvailability } from '@/lib/types';

interface TripGuidesPanelProps {
  entries: TripGuideEntry[];
  selectedRoom: RoomAvailability | null;
  saving: boolean;
  onAddGuide: (guideId: string) => void;
  onMoveGuide: (guideId: string) => void;
}

interface GuideRowProps extends Omit<TripGuidesPanelProps, 'entries'> {
  entry: TripGuideEntry;
}

function guideStatusText(entry: TripGuideEntry, translate: Translate): string {
  return entry.room
    ? translate('inRoom', { number: entry.room.room_number })
    : translate('notInRoom');
}

interface ActionLabelParams {
  action: GuideRoomAction;
  name: string;
  selectedRoom: RoomAvailability | null;
  translate: Translate;
}

function actionLabel({ action, name, selectedRoom, translate }: ActionLabelParams) {
  const prefix = action.kind === 'move' ? 'move' : 'add';
  return selectedRoom
    ? translate(`${prefix}LabelRoom`, { name, number: selectedRoom.room_number })
    : translate(`${prefix}Label`, { name });
}

function GuideRow({ entry, selectedRoom, saving, onAddGuide, onMoveGuide }: GuideRowProps) {
  const translate = useTranslations('trips.rooms.edit.guides');
  const editText = useTranslations('trips.rooms.edit');
  const name = formatGuideName(entry.guide);
  const action = resolveGuideRoomAction(entry, selectedRoom);
  const isMove = action.kind === 'move';
  return (
    <li className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-all duration-200 hover:bg-gray-100">
      <span className="text-gray-800">
        {name}
        <GuideBadge />
        <span className="ms-3 text-sm text-gray-500">
          {action.kind === 'in-selected-room'
            ? translate('inSelectedRoom')
            : guideStatusText(entry, translate)}
        </span>
      </span>
      {action.kind !== 'in-selected-room' && (
        <button
          type="button"
          onClick={() => (isMove ? onMoveGuide : onAddGuide)(entry.guide.id)}
          disabled={saving || action.disabledReason !== null}
          title={
            action.disabledReason ? disabledReasonText(action.disabledReason, editText) : undefined
          }
          aria-label={actionLabel({ action, name, selectedRoom, translate })}
          className="rounded border border-yellow-400 px-3 py-1 text-sm text-gray-800 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isMove ? translate('move') : translate('add')}
        </button>
      )}
    </li>
  );
}

/**
 * The guides of the trip (lead guide and group guides) on the room edit screen (card #680): add a
 * guide to the selected room or move them there from another room of the hotel. A guide takes a
 * bed, so a full room blocks both. Guides are never part of the unplaced list.
 */
export default function TripGuidesPanel({ entries, ...rowProps }: TripGuidesPanelProps) {
  const translate = useTranslations('trips.rooms.edit.guides');
  if (entries.length === 0) {
    return null;
  }
  return (
    <section aria-label={translate('panelLabel')} className="rounded-lg bg-white p-6 shadow">
      <SectionTitle title={translate('panelTitle')} className="mb-2" />
      <p className="mb-4 text-sm text-gray-500">{translate('panelIntro')}</p>
      <ul className="space-y-3">
        {entries.map((entry) => (
          <GuideRow key={entry.guide.id} entry={entry} {...rowProps} />
        ))}
      </ul>
    </section>
  );
}
