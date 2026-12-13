import { formatGuideName } from '@/lib/helpers/group-guides';
import { resolveGuideRoomAction } from '@/lib/helpers/room-guides';
import SectionTitle from '@/components/layout/SectionTitle';

import GuideBadge from './GuideBadge';

import type { GuideRoomAction, TripGuideEntry } from '@/lib/helpers/room-guides';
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

function guideStatusText(entry: TripGuideEntry): string {
  return entry.room ? `Kamer ${entry.room.room_number}` : 'Niet in een kamer';
}

function actionLabel(action: GuideRoomAction, name: string, selectedRoom: RoomAvailability | null) {
  const target = selectedRoom ? `kamer ${selectedRoom.room_number}` : 'kamer';
  return action.kind === 'move'
    ? `${name} verplaatsen naar ${target}`
    : `${name} toevoegen aan ${target}`;
}

function GuideRow({ entry, selectedRoom, saving, onAddGuide, onMoveGuide }: GuideRowProps) {
  const name = formatGuideName(entry.guide);
  const action = resolveGuideRoomAction(entry, selectedRoom);
  const isMove = action.kind === 'move';
  return (
    <li className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-all duration-200 hover:bg-gray-100">
      <span className="text-gray-800">
        {name}
        <GuideBadge />
        <span className="ml-3 text-sm text-gray-500">
          {action.kind === 'in-selected-room' ? 'In deze kamer' : guideStatusText(entry)}
        </span>
      </span>
      {action.kind !== 'in-selected-room' && (
        <button
          type="button"
          onClick={() => (isMove ? onMoveGuide : onAddGuide)(entry.guide.id)}
          disabled={saving || action.disabledReason !== null}
          title={action.disabledReason ?? undefined}
          aria-label={actionLabel(action, name, selectedRoom)}
          className="rounded border border-yellow-400 px-3 py-1 text-sm text-gray-800 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isMove ? 'Verplaatsen' : 'Toevoegen'}
        </button>
      )}
    </li>
  );
}

/**
 * The guides of the trip (lead guide and group guides) on the room edit screen (card #680): add a
 * guide to the selected room or move them there from another room of the hotel. A guide takes a
 * bed, so a full room blocks both. Guides are never part of "Niet geplaatst in kamer".
 */
export default function TripGuidesPanel({ entries, ...rowProps }: TripGuidesPanelProps) {
  if (entries.length === 0) {
    return null;
  }
  return (
    <section aria-label="Gidsen van deze reis" className="rounded-lg bg-white p-6 shadow">
      <SectionTitle title="Gidsen" className="mb-2" />
      <p className="mb-4 text-sm text-gray-500">
        Kies een kamer in de lijst en voeg een gids toe of verplaats de gids naar die kamer. Een
        gids neemt een bed in beslag.
      </p>
      <ul className="space-y-3">
        {entries.map((entry) => (
          <GuideRow key={entry.guide.id} entry={entry} {...rowProps} />
        ))}
      </ul>
    </section>
  );
}
