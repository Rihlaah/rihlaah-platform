import { useTranslations } from 'next-intl';

import { bookedHotelResolver, type UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';

import StayDialog from './stay-dialog';
import { type Columns, type PendingMove, placementOf } from './use-stay-moves';

import type { StayHotel } from '@/lib/services/room-assignment/stay-board';
import type { Pilgrim } from '@/lib/types';

interface MoveConfirmDialogProps {
  pending: PendingMove;
  hotels: StayHotel[];
  columns: Columns;
  upgradeStay: UpgradeStay | null;
  pilgrims: Pilgrim[];
  saving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** "Fatima heeft VOCO geboekt. Toch in The Address plaatsen?" */
export default function MoveConfirmDialog(props: MoveConfirmDialogProps) {
  const { pending, hotels, columns, upgradeStay, pilgrims } = props;
  const translate = useTranslations('trips.rooms.stay.confirm');
  const commonActions = useTranslations('common.actions');
  const name = pilgrims.find((pilgrim) => pilgrim.id === pending.pilgrimId)?.first_name ?? '';
  const nameOf = (hotelId: string) => hotels.find((hotel) => hotel.id === hotelId)?.name ?? '';
  const booked =
    pending.names?.bookedHotelName ??
    (upgradeStay ? nameOf(bookedHotelResolver(upgradeStay)(pending.pilgrimId)) : '');
  const hotel = pending.names?.hotelName ?? nameOf(pending.hotelId);
  const current = placementOf(columns, pending.pilgrimId);
  return (
    <StayDialog
      title={translate('title')}
      onClose={props.onCancel}
      actions={[
        { label: commonActions('cancel'), onClick: props.onCancel },
        {
          label: translate('place'),
          onClick: props.onConfirm,
          primary: true,
          disabled: props.saving,
        },
      ]}
    >
      <p data-ph-mask>{translate('question', { name, booked, hotel })}</p>
      <p className="text-sm text-gray-500" data-ph-mask>
        {current &&
          current.hotelId !== pending.hotelId &&
          `${translate('leaves', { name, room: current.roomNumber, hotel: nameOf(current.hotelId) })} `}
        {translate('unchanged')}
      </p>
    </StayDialog>
  );
}
