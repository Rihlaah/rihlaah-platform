'use client';

import { useTranslations } from 'next-intl';

import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import SectionTitle from '@/components/layout/SectionTitle';

import type { PersonTypeConfigInput } from '@/lib/types/person-type';

export const NO_ROOM_PLACE_LABEL = 'Geen kamerplaats';

export interface BookingPilgrimRow {
  id: string;
  pilgrim_id: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
  person_type_label: string | null;
  preferred_roomtype: string | null;
  /** From organizer-booking-detail; 0 = no room place (e.g. a baby). */
  room_places?: number | null;
  pilgrim: { email: string | null } | null;
}

interface PilgrimsCardProps {
  pilgrims: BookingPilgrimRow[];
  /** Fallback to derive room_places when the backend does not send it. */
  personTypes?: PersonTypeConfigInput[] | null;
  onPilgrimClick: (pilgrimId: string) => void;
}

function roomPlacesFromPersonTypes(
  label: string | null,
  personTypes: PersonTypeConfigInput[] | null | undefined,
): number | null {
  const match = personTypes?.find(
    (personType) => personType.name === label || personType.label_singular === label,
  );
  return match?.room_places ?? null;
}

function resolveRoomPlaces(
  pilgrim: BookingPilgrimRow,
  personTypes: PersonTypeConfigInput[] | null | undefined,
): number | null {
  return pilgrim.room_places ?? roomPlacesFromPersonTypes(pilgrim.person_type_label, personTypes);
}

export function describeRoomType(
  pilgrim: BookingPilgrimRow,
  personTypes?: PersonTypeConfigInput[] | null,
): string {
  if (resolveRoomPlaces(pilgrim, personTypes) === 0) {
    return NO_ROOM_PLACE_LABEL;
  }
  return pilgrim.preferred_roomtype ?? '-';
}

export default function PilgrimsCard({ pilgrims, personTypes, onPilgrimClick }: PilgrimsCardProps) {
  const translate = useTranslations('pilgrims');
  const roomTypeText = (pilgrim: BookingPilgrimRow) => {
    const description = describeRoomType(pilgrim, personTypes);
    return description === NO_ROOM_PLACE_LABEL ? translate('roomCard.noRoomPlace') : description;
  };
  const columns: Column<BookingPilgrimRow>[] = [
    {
      header: translate('list.columns.firstName'),
      render: (pilgrim) => pilgrim.first_name ?? '-',
      className: 'text-left',
    },
    {
      header: translate('list.columns.lastName'),
      render: (pilgrim) => pilgrim.last_name ?? '-',
      className: 'text-left',
    },
    {
      header: translate('list.columns.email'),
      render: (pilgrim) => <bdi>{pilgrim.pilgrim?.email ?? pilgrim.email ?? '-'}</bdi>,
      className: 'text-left',
    },
    {
      header: translate('roomCard.roomType'),
      render: roomTypeText,
      className: 'text-left',
    },
  ];

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translate('roomCard.title')} className="mb-4" />
      {pilgrims && pilgrims.length > 0 ? (
        <DashboardTable
          maskRows
          columns={columns}
          data={pilgrims}
          scrollRegionLabel={translate('roomCard.title')}
          onRowClick={(pilgrim) => {
            if (pilgrim.pilgrim_id) {
              onPilgrimClick(pilgrim.pilgrim_id);
            }
          }}
        />
      ) : (
        <div className="py-4 text-gray-900">{translate('roomCard.empty')}</div>
      )}
    </div>
  );
}
