'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { STAFF_LIST_PATH } from '@/lib/routing/staff-pages';
import { countBedsTaken } from '@/lib/utils/room-occupancy-label';
import { useMobileOrganizers } from '@/hooks/queries/useMobileOrganizers';

import PickerField from './picker-field';
import { type OrganizerSeat, organizerSeat } from './staff-seats';
import StayDialog, { type DialogAction } from './stay-dialog';

import type { Columns } from './use-stay-moves';
import type { StayHotel } from '@/lib/services/room-assignment/stay-board';
import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

export interface StaffPick {
  userId: string;
  roomId: string;
  /** The room the person has in this stay, if any. */
  from: OrganizerSeat | null;
}

interface StaffRoomDialogProps {
  hotel: StayHotel;
  hotels: StayHotel[];
  columns: Columns;
  organizationId: string;
  onPick: (pick: StaffPick) => void;
  onClose: () => void;
}

/** The names, each with the room the person has already. */
function usePersonOptions(people: MobileOrganizer[], props: StaffRoomDialogProps) {
  const translate = useTranslations('trips.rooms.stay.staffDialog');
  return people.map((person) => {
    const name = `${person.firstName} ${person.lastName}`.trim();
    const seat = organizerSeat(props.columns, person.id, props.hotel.id);
    if (!seat) {
      return { value: person.id, label: name };
    }
    const hotel = props.hotels.find((entry) => entry.id === seat.hotelId)?.name ?? '';
    const key = seat.hotelId === props.hotel.id ? 'withRoom' : 'withRoomElsewhere';
    return { value: person.id, label: translate(key, { name, number: seat.roomNumber, hotel }) };
  });
}

/** The rooms of the hotel; a full room and the person's own room cannot be chosen. */
function useRoomOptions(props: StaffRoomDialogProps, ownRoomId: string | undefined) {
  const translate = useTranslations('trips.rooms.stay.picker');
  return (props.columns[props.hotel.id]?.rooms ?? []).map((room) => {
    const taken = countBedsTaken(room);
    const { room_number: number, room_type: type, places } = room;
    return {
      value: room.id,
      label: translate('roomOption', { number, type, taken, places }),
      disabled: taken >= places || room.id === ownRoomId,
    };
  });
}

function NoStaff() {
  const translate = useTranslations('trips.rooms.stay.staffDialog');
  return (
    <>
      <p>{translate('none')}</p>
      <Link href={STAFF_LIST_PATH} className="font-medium text-yellow-700 underline">
        {translate('noneLink')}
      </Link>
    </>
  );
}

function useStaffChoice(props: StaffRoomDialogProps) {
  const { data, isPending, isError } = useMobileOrganizers(props.organizationId);
  const people = (data ?? []).filter((person) => person.status === 'active');
  const [userId, setUserId] = useState('');
  const [roomId, setRoomId] = useState('');
  const from = userId ? organizerSeat(props.columns, userId, props.hotel.id) : null;
  const personOptions = usePersonOptions(people, props);
  const roomOptions = useRoomOptions(
    props,
    from?.hotelId === props.hotel.id ? from.roomId : undefined,
  );
  const chosenRoom = roomOptions.find((option) => option.value === roomId && !option.disabled);
  return {
    isPending,
    isError,
    userId,
    setUserId,
    roomId: chosenRoom ? roomId : '',
    setRoomId,
    from,
    personOptions,
    roomOptions,
  };
}

type Choice = ReturnType<typeof useStaffChoice>;

function DialogBody({ choice, hotelName }: { choice: Choice; hotelName: string }) {
  const translate = useTranslations('trips.rooms.stay.staffDialog');
  if (choice.isPending || choice.isError) {
    return <p role="status">{translate(choice.isError ? 'loadFailed' : 'loading')}</p>;
  }
  if (choice.personOptions.length === 0) {
    return <NoStaff />;
  }
  return (
    <>
      <PickerField
        isPersonal
        label={translate('person')}
        placeholder={translate('choosePerson')}
        value={choice.userId}
        onChange={choice.setUserId}
        options={choice.personOptions}
      />
      <PickerField
        label={translate('room', { hotel: hotelName })}
        placeholder={translate('chooseRoom')}
        value={choice.roomId}
        onChange={choice.setRoomId}
        options={choice.roomOptions}
      />
      {choice.roomOptions.every((option) => option.disabled) && <p>{translate('noRooms')}</p>}
    </>
  );
}

/** "Medewerker toevoegen": pick the Organisator (app), then a room with a free bed. */
export default function StaffRoomDialog(props: StaffRoomDialogProps) {
  const translate = useTranslations('trips.rooms.stay.staffDialog');
  const commonActions = useTranslations('common.actions');
  const choice = useStaffChoice(props);
  const { userId, roomId, from } = choice;
  const moves = from?.hotelId === props.hotel.id;
  const actions: DialogAction[] = [
    { label: commonActions('cancel'), onClick: props.onClose },
    {
      label: translate(moves ? 'move' : 'submit'),
      onClick: () => props.onPick({ userId, roomId, from }),
      primary: true,
      disabled: !userId || !roomId,
    },
  ];
  return (
    <StayDialog title={translate('add')} onClose={props.onClose} actions={actions}>
      <DialogBody choice={choice} hotelName={props.hotel.name} />
    </StayDialog>
  );
}
