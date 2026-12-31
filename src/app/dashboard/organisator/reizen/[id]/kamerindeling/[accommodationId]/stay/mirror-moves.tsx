import { useTranslations } from 'next-intl';

import type { MirroredMove, MirrorMoves } from './use-mirror-moves';
import type { MirrorMoveResult } from '@/lib/services/room-assignment/mirror-move-types';
import type { Pilgrim } from '@/lib/types';

/** Card #866: the checkbox "Ook in de andere hotels" and what happened there. */

export function MirrorMovesCheckbox({ mirror }: { mirror: MirrorMoves }) {
  const translate = useTranslations('trips.rooms.mirror');
  if (!mirror.isOffered) {
    return null;
  }
  return (
    <label className="mb-6 flex cursor-pointer items-center gap-2 py-2 text-gray-800">
      <input
        type="checkbox"
        checked={mirror.isOn}
        onChange={(event) => mirror.setIsOn(event.target.checked)}
        className="h-4 w-4 accent-yellow-500"
      />
      {translate('label')}
    </label>
  );
}

function hotelsLeftBehind({ outcome }: MirroredMove): MirrorMoveResult[] {
  return outcome?.hotels.filter((hotel) => hotel.status === 'not_possible') ?? [];
}

/** A hotel that is not assigned yet is not mentioned, so it cannot confirm the move either. */
function appliesElsewhere({ outcome }: MirroredMove): boolean {
  return outcome?.hotels.some((hotel) => hotel.status !== 'skipped_not_assigned') ?? false;
}

function isEverywhere(move: MirroredMove): boolean {
  return move.outcome !== null && !move.outcome.error && hotelsLeftBehind(move).length === 0;
}

function LeftBehind({ move, name }: { move: MirroredMove; name: string }) {
  const translate = useTranslations('trips.rooms.mirror');
  const hotels = hotelsLeftBehind(move);
  if (hotels.length === 0) {
    return <p>{move.outcome?.error ?? translate('failed')}</p>;
  }
  return (
    <div>
      <p data-ph-mask>{translate('incomplete', { name })}</p>
      <ul className="list-disc ps-5">
        {hotels.map(({ accommodationId, hotelName, reason }) => (
          <li key={accommodationId}>
            <bdi>{hotelName}</bdi>: {reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MoveMessages({ moves, pilgrims }: { moves: MirroredMove[]; pilgrims: Pilgrim[] }) {
  const translate = useTranslations('trips.rooms.mirror');
  const incomplete = moves.filter((move) => !isEverywhere(move));
  const nameOf = (pilgrimId: string) => {
    const pilgrim = pilgrims.find((candidate) => candidate.id === pilgrimId);
    return `${pilgrim?.first_name ?? ''} ${pilgrim?.last_name ?? ''}`.trim();
  };
  if (incomplete.length > 0) {
    return (
      <div className="mb-4 space-y-2 rounded-lg bg-amber-50 p-4 text-amber-900">
        {incomplete.map((move) => (
          <LeftBehind key={move.pilgrimId} move={move} name={nameOf(move.pilgrimId)} />
        ))}
      </div>
    );
  }
  return moves.some(appliesElsewhere) ? (
    <p className="mb-4 rounded-lg bg-green-50 p-4 text-green-800">{translate('done')}</p>
  ) : null;
}

interface MirrorMovesOutcomeProps {
  mirror: MirrorMoves;
  pilgrims: Pilgrim[];
}

/** The live region stays on the page, so a screen reader announces every new message. */
export function MirrorMovesOutcome({ mirror, pilgrims }: MirrorMovesOutcomeProps) {
  return mirror.isOffered ? (
    <div role="status">
      <MoveMessages moves={mirror.moves} pilgrims={pilgrims} />
    </div>
  ) : null;
}
