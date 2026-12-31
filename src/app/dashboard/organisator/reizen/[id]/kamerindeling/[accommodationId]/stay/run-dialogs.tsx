import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { bookedHotelResolver } from '@/lib/services/room-assignment/hotel-stays';

import StayDialog from './stay-dialog';

import type { RunStep, useRunGate } from './use-run-gate';
import type { RoomPlacement } from './use-stay-moves';
import type { KeptPilgrimName } from '@/lib/services/room-assignment/room-assignment-service';
import type { StayHotel } from '@/lib/services/room-assignment/stay-board';
import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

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

interface RunModeOption {
  mode: RoomAssignmentRunMode;
  label: string;
  help: string;
}

interface RunModeRadioProps {
  option: RunModeOption;
  groupName: string;
  checked: boolean;
  onSelect: (mode: RoomAssignmentRunMode) => void;
}

function RunModeRadio({ option, groupName, checked, onSelect }: RunModeRadioProps) {
  const labelId = useId();
  const helpId = useId();
  const highlight = checked ? 'border-yellow-500 bg-yellow-50' : 'border-gray-200 hover:bg-gray-50';
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${highlight}`}>
      <input
        type="radio"
        name={groupName}
        value={option.mode}
        checked={checked}
        onChange={() => onSelect(option.mode)}
        aria-labelledby={labelId}
        aria-describedby={helpId}
        className="mt-0.5 h-5 w-5 shrink-0 accent-yellow-500"
      />
      <span className="min-w-0">
        <span id={labelId} className="block font-semibold">
          {option.label}
        </span>
        <span id={helpId} className="block text-sm text-gray-600">
          {option.help}
        </span>
      </span>
    </label>
  );
}

interface RunModeChoiceProps {
  selected: RoomAssignmentRunMode;
  onSelect: (mode: RoomAssignmentRunMode) => void;
}

function RunModeChoice({ selected, onSelect }: RunModeChoiceProps) {
  const translate = useTranslations('trips.rooms.stay.rerun');
  const groupName = useId();
  const options: RunModeOption[] = [
    {
      mode: 'unplaced_only',
      label: translate('unplacedOnly'),
      help: translate('unplacedOnlyHelp'),
    },
    { mode: 'rebuild', label: translate('rebuild'), help: translate('rebuildHelp') },
  ];
  return (
    <fieldset className="space-y-3">
      <legend className="sr-only">{translate('title')}</legend>
      {options.map((option) => (
        <RunModeRadio
          key={option.mode}
          option={option}
          groupName={groupName}
          checked={option.mode === selected}
          onSelect={onSelect}
        />
      ))}
    </fieldset>
  );
}

interface RunDialogProps {
  gate: ReturnType<typeof useRunGate>;
  names: StayNames;
}

/** Card #865: only who has no room yet, or the whole hotel again; the first keeps manual moves. */
function RerunDialog({ kept, gate, names }: RunDialogProps & { kept: KeptPilgrimName[] }) {
  const translate = useTranslations('trips.rooms.stay.rerun');
  const commonActions = useTranslations('common.actions');
  const [mode, setMode] = useState<RoomAssignmentRunMode>('unplaced_only');
  return (
    <StayDialog
      title={translate('title')}
      onClose={gate.cancel}
      actions={[
        { label: commonActions('cancel'), onClick: gate.cancel },
        { label: translate('start'), onClick: () => void gate.runNow(mode), primary: true },
      ]}
    >
      <p className="font-semibold">
        <bdi>{names.hotel.name}</bdi> · <bdi>{names.hotel.city}</bdi>
      </p>
      <RunModeChoice selected={mode} onSelect={setMode} />
      {mode === 'rebuild' && kept.length > 0 && <KeptList kept={kept} names={names} />}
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
