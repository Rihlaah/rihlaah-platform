import { useId } from 'react';
import { useTranslations } from 'next-intl';

import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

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
  disabled: boolean;
  onSelect: (mode: RoomAssignmentRunMode) => void;
}

/** Card #865: only who has no room yet, or everything again; the first keeps manual moves. */
export default function RunModeChoice({ selected, disabled, onSelect }: RunModeChoiceProps) {
  const translate = useTranslations('trips.rooms.tripRun');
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
    <fieldset className="space-y-3" disabled={disabled}>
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
