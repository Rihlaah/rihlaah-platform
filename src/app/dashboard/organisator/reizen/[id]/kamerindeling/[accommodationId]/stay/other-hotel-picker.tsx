'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { otherHotelCandidates, type StayHotel } from '@/lib/services/room-assignment/stay-board';
import { countBedsTaken } from '@/lib/utils/room-occupancy-label';

import StayDialog from './stay-dialog';

import type { Move } from './use-stay-moves';
import type { UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import type { Pilgrim, RoomAvailability } from '@/lib/types';

interface PickerFieldProps {
  label: string;
  placeholder: string;
  value: string;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  onChange: (value: string) => void;
  /** The options name people: hidden in session replays. */
  isPersonal?: boolean;
}

function PickerField(props: PickerFieldProps) {
  const { label, placeholder, value, options, onChange, isPersonal } = props;
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2"
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            data-ph-mask={isPersonal || undefined}
          >
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function useRoomOptions(rooms: RoomAvailability[], needsBed: boolean) {
  const translate = useTranslations('trips.rooms.stay.picker');
  return rooms.map((room) => {
    const taken = countBedsTaken(room);
    const { room_number: number, room_type: type, places } = room;
    return {
      value: room.id,
      label: translate('roomOption', { number, type, taken, places }),
      disabled: needsBed && taken >= places,
    };
  });
}

interface PickerFieldsProps {
  hotelName: string;
  candidates: Pilgrim[];
  roomOptions: PickerFieldProps['options'];
  pilgrimId: string;
  roomId: string;
  onPilgrim: (value: string) => void;
  onRoom: (value: string) => void;
}

function PickerFields(props: PickerFieldsProps) {
  const translate = useTranslations('trips.rooms.stay.picker');
  return (
    <>
      <PickerField
        isPersonal
        label={translate('pilgrim')}
        placeholder={translate('choosePilgrim')}
        value={props.pilgrimId}
        onChange={props.onPilgrim}
        options={props.candidates.map((pilgrim) => ({
          value: pilgrim.id,
          label: `${pilgrim.first_name} ${pilgrim.last_name}`,
        }))}
      />
      <PickerField
        label={translate('room', { hotel: props.hotelName })}
        placeholder={translate('chooseRoom')}
        value={props.roomId}
        onChange={props.onRoom}
        options={props.roomOptions}
      />
    </>
  );
}

interface OtherHotelPickerProps {
  hotel: StayHotel;
  rooms: RoomAvailability[];
  pilgrims: Pilgrim[];
  upgradeStay: UpgradeStay | null;
  onPick: (move: Move) => void;
  onClose: () => void;
}

/** The keyboard route of a move to the other hotel: pick the pilgrim, then the room. */
export default function OtherHotelPicker(props: OtherHotelPickerProps) {
  const { hotel, rooms, pilgrims, upgradeStay, onPick, onClose } = props;
  const translate = useTranslations('trips.rooms.stay.picker');
  const commonActions = useTranslations('common.actions');
  const [pilgrimId, setPilgrimId] = useState('');
  const [roomId, setRoomId] = useState('');
  const placedHereIds = new Set(
    rooms.flatMap((room) => (room.assignments ?? []).map((entry) => entry.pilgrim_id)),
  );
  const candidates = otherHotelCandidates({
    pilgrims,
    upgradeStay,
    hotelId: hotel.id,
    placedHereIds,
  });
  const needsBed = upgradeStay?.stays.find((stay) => stay.pilgrimId === pilgrimId)?.hasBed ?? true;
  const roomOptions = useRoomOptions(rooms, needsBed);
  return (
    <StayDialog
      title={translate('title')}
      onClose={onClose}
      actions={[
        { label: commonActions('cancel'), onClick: onClose },
        {
          label: translate('next'),
          onClick: () => onPick({ pilgrimId, hotelId: hotel.id, roomId }),
          primary: true,
          disabled: !pilgrimId || !roomId,
        },
      ]}
    >
      {candidates.length === 0 ? (
        <p>{translate('none')}</p>
      ) : (
        <PickerFields
          hotelName={hotel.name}
          candidates={candidates}
          roomOptions={roomOptions}
          pilgrimId={pilgrimId}
          roomId={roomId}
          onPilgrim={setPilgrimId}
          onRoom={setRoomId}
        />
      )}
    </StayDialog>
  );
}
