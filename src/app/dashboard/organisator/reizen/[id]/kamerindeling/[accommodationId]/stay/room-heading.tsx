import { type FormEvent, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Pencil, Trash2 } from 'lucide-react';

import {
  bedlessPersonTypeLabels,
  buildBedlessOccupancySuffix,
  countBedsTaken,
} from '@/lib/utils/room-occupancy-label';
import { useAppLocale } from '@/hooks/useAppLocale';

import { useOccupancyPersonTypes } from '../use-occupancy-person-types';

import type { RoomAvailability } from '@/lib/types';

const ICON_BUTTON = 'rounded-md p-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900';

function Occupancy({ room }: { room: RoomAvailability }) {
  const translate = useTranslations('trips.rooms.occupancy');
  const locale = useAppLocale();
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();
  const suffix = buildBedlessOccupancySuffix(
    bedlessPersonTypeLabels(room.assignments ?? [], personTypeLabelByPilgrimId),
    personTypes,
    { translate, locale },
  );
  return (
    <span className="ms-auto text-sm text-gray-600">
      <bdi>{room.room_type}</bdi> · <bdi dir="ltr">{`${countBedsTaken(room)}/${room.places}`}</bdi>
      {suffix && ` ${suffix}`}
    </span>
  );
}

interface RenameFormProps {
  number: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}

function RenameForm({ number, onSave, onCancel }: RenameFormProps) {
  const translate = useTranslations('trips.rooms.edit');
  const commonActions = useTranslations('common.actions');
  const [name, setName] = useState(number);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) {
      onSave(name.trim());
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && onCancel()}
        aria-label={translate('roomNamePlaceholder')}
        className="w-32 rounded-md border border-gray-400 px-2.5 py-1"
      />
      <button
        type="submit"
        disabled={!name.trim()}
        className="rounded-md bg-yellow-400 px-3 py-1 text-gray-900 hover:bg-yellow-500 disabled:opacity-50"
      >
        {commonActions('save')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50"
      >
        {commonActions('cancel')}
      </button>
    </form>
  );
}

interface RoomHeadingProps {
  room: RoomAvailability;
  disabled: boolean;
  onRename: (name: string) => void;
  onDelete: () => void;
}

/** The name of a room with its pencil and bin, and how full it is. */
export default function RoomHeading({ room, disabled, onRename, onDelete }: RoomHeadingProps) {
  const translate = useTranslations('trips.rooms.edit');
  const translateStay = useTranslations('trips.rooms.stay');
  const [renaming, setRenaming] = useState(false);
  if (renaming) {
    const save = (name: string) => {
      setRenaming(false);
      if (name !== room.room_number) {
        onRename(name);
      }
    };
    return (
      <RenameForm number={room.room_number} onSave={save} onCancel={() => setRenaming(false)} />
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      <strong className="me-1">{translateStay('room', { number: room.room_number })}</strong>
      {!disabled && (
        <>
          <button
            type="button"
            onClick={() => setRenaming(true)}
            title={translate('editRoomName')}
            aria-label={translate('editRoomName')}
            className={ICON_BUTTON}
          >
            <Pencil aria-hidden className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title={translate('deleteRoom')}
            aria-label={translate('deleteRoom')}
            className={ICON_BUTTON}
          >
            <Trash2 aria-hidden className="h-4 w-4" />
          </button>
        </>
      )}
      <Occupancy room={room} />
    </div>
  );
}
