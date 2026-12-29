import { useTranslations } from 'next-intl';

import { bookedHotelResolver } from '@/lib/services/room-assignment/hotel-stays';

import StayDialog from './stay-dialog';

import type { RunStep, useRunGate } from './use-run-gate';
import type { RoomPlacement } from './use-stay-moves';
import type { KeptPilgrimName } from '@/lib/services/room-assignment/room-assignment-service';
import type { StayHotel } from '@/lib/services/room-assignment/stay-board';

export interface StayNames {
  hotel: StayHotel;
  hotels: StayHotel[];
  placementOf: (pilgrimId: string) => RoomPlacement | null;
}

function hotelName(hotels: StayHotel[], hotelId: string): string {
  return hotels.find((hotel) => hotel.id === hotelId)?.name ?? '';
}

interface KeptListProps {
  kept: KeptPilgrimName[];
  names: StayNames;
}

function KeptList({ kept, names }: KeptListProps) {
  const translate = useTranslations('trips.rooms.stay.rerun');
  return (
    <>
      <p>{translate('kept', { count: kept.length })}</p>
      <ul className="list-disc space-y-1 ps-5">
        {kept.map((pilgrim) => {
          const room = names.placementOf(pilgrim.pilgrimId)?.roomNumber;
          const values = {
            name: `${pilgrim.firstName} ${pilgrim.lastName}`,
            booked: hotelName(names.hotels, pilgrim.bookedAccommodationId),
            hotel: hotelName(names.hotels, pilgrim.actualAccommodationId),
          };
          return (
            <li key={pilgrim.pilgrimId} data-ph-mask>
              {room ? translate('keptRoom', { ...values, room }) : translate('keptHotel', values)}
            </li>
          );
        })}
      </ul>
    </>
  );
}

interface RunDialogProps {
  gate: ReturnType<typeof useRunGate>;
  names: StayNames;
}

function RerunDialog({ kept, gate, names }: RunDialogProps & { kept: KeptPilgrimName[] }) {
  const translate = useTranslations('trips.rooms.stay.rerun');
  const commonActions = useTranslations('common.actions');
  const hotel = `${names.hotel.name} · ${names.hotel.city}`;
  return (
    <StayDialog
      title={translate('title')}
      onClose={gate.cancel}
      actions={[
        { label: commonActions('cancel'), onClick: gate.cancel },
        { label: translate('start'), onClick: () => void gate.runNow(), primary: true },
      ]}
    >
      <p>{translate.rich('intro', { hotel, strong: (chunks) => <strong>{chunks}</strong> })}</p>
      {kept.length > 0 && <KeptList kept={kept} names={names} />}
      <p>{translate('rest')}</p>
    </StayDialog>
  );
}

export default function RunDialogs(props: RunDialogProps) {
  const step: RunStep | null = props.gate.step;
  return step ? <RerunDialog {...props} kept={step.kept} /> : null;
}

/** The name of the hotel a pilgrim booked, for the confirmation of a move. */
export function bookedHotelName(
  hotels: StayHotel[],
  upgradeStay: Parameters<typeof bookedHotelResolver>[0] | null,
  pilgrimId: string,
): string {
  return upgradeStay ? hotelName(hotels, bookedHotelResolver(upgradeStay)(pilgrimId)) : '';
}
