import { useTranslations } from 'next-intl';

import { missingRoomType, type StayHotel } from '@/lib/services/room-assignment/stay-board';

import { DraggablePilgrim } from './stay-room-card';

import type { UnassignedPilgrimWithReason } from '../use-room-management';
import type { Pilgrim } from '@/lib/types';

interface StayUnplacedProps {
  hotel: StayHotel;
  pilgrims: Pilgrim[];
  reasons: UnassignedPilgrimWithReason[];
  roomTypes: string[];
  disabled: boolean;
}

function useReasonText({ hotel, reasons, roomTypes }: StayUnplacedProps) {
  const translate = useTranslations('trips.rooms.stay');
  const translateUnassigned = useTranslations('trips.rooms.unassigned');
  return (pilgrim: Pilgrim): string | null => {
    const missing = missingRoomType(pilgrim.room_type_booked, roomTypes);
    if (missing) {
      const values = { roomType: missing, hotel: hotel.name, name: pilgrim.first_name };
      return translate('missingRoomType', values);
    }
    const stored = reasons.find((entry) => entry.pilgrim.id === pilgrim.id);
    if (!stored) {
      return null;
    }
    return stored.reasonCode === 'not_assigned'
      ? translateUnassigned('fallbackReason')
      : stored.reason;
  };
}

/** "Niet geplaatst" of one hotel of the stay. */
export default function StayUnplaced(props: StayUnplacedProps) {
  const { hotel, pilgrims, disabled } = props;
  const translate = useTranslations('trips.rooms.stay');
  const reasonOf = useReasonText(props);
  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-gray-800">
        {translate('unplaced', { count: pilgrims.length })}
      </h3>
      {pilgrims.map((pilgrim) => {
        const reason = reasonOf(pilgrim);
        return (
          <DraggablePilgrim
            key={pilgrim.id}
            pilgrimId={pilgrim.id}
            hotelId={hotel.id}
            disabled={disabled}
            className="flex justify-between gap-2 rounded-lg bg-gray-50 p-3"
          >
            <span>
              <bdi className="text-gray-800">
                {pilgrim.first_name} {pilgrim.last_name}
              </bdi>
              {reason && <span className="mt-1 block text-sm text-red-600">{reason}</span>}
            </span>
            {!disabled && <span className="text-sm text-gray-500">{translate('dragHint')}</span>}
          </DraggablePilgrim>
        );
      })}
    </div>
  );
}
