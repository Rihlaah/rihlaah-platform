'use client';

import { useId, useState } from 'react';

// Card #579: the "Reis online boekbaar" row of the Boeking-instellingen tab.
// A departed trip (hasTripDeparted, the same rule that closes the public
// booking page) shows the switch off and disabled, with a tooltip on hover
// (desktop) or tap/focus (mobile).

export const DEPARTED_TRIP_TOGGLE_TOOLTIP =
  'Deze reis kan niet meer online worden gepubliceerd, omdat de reis al is gestart.';

export const DEPARTED_TRIP_BOOKING_URL_NOTE =
  'Deze boekingspagina is niet meer online, omdat de reis al is gestart.';

const LABEL = 'Reis online boekbaar';

const EDITABLE_TRACK =
  "peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white";

interface OnlineBookableToggleProps {
  checked: boolean;
  editing: boolean;
  tripHasDeparted: boolean;
  onChange: (checked: boolean) => void;
}

function EditableSwitch({
  checked,
  onChange,
}: Pick<OnlineBookableToggleProps, 'checked' | 'onChange'>) {
  return (
    <label className="relative inline-flex cursor-pointer items-center">
      <input
        type="checkbox"
        aria-label={LABEL}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <div className={EDITABLE_TRACK}></div>
    </label>
  );
}

function ReadOnlySwitch({ checked }: { checked: boolean }) {
  return (
    <div className="flex items-center" data-testid="online-bookable-readonly">
      <div className={`h-6 w-11 rounded-full ${checked ? 'bg-yellow-400' : 'bg-gray-200'}`}>
        <div
          className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`}
        ></div>
      </div>
    </div>
  );
}

function DepartedTooltip({ id, open }: { id: string; open: boolean }) {
  return (
    <span
      id={id}
      role="tooltip"
      className={`pointer-events-none absolute right-0 bottom-full z-10 mb-2 w-64 rounded bg-gray-800 px-2 py-1 text-center text-xs text-white group-hover:block group-focus:block ${open ? 'block' : 'hidden'}`}
    >
      {DEPARTED_TRIP_TOGGLE_TOOLTIP}
    </span>
  );
}

function DepartedSwitch() {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={false}
      aria-disabled={true}
      aria-label={LABEL}
      aria-describedby={tooltipId}
      onClick={() => setOpen((wasOpen) => !wasOpen)}
      onBlur={() => setOpen(false)}
      className="group relative inline-flex cursor-not-allowed items-center rounded-full focus:ring-2 focus:ring-gray-300 focus:outline-none"
    >
      <span className="h-6 w-11 rounded-full bg-gray-200 opacity-50">
        <span className="mt-0.5 ml-0.5 block h-5 w-5 rounded-full bg-white"></span>
      </span>
      <DepartedTooltip id={tooltipId} open={open} />
    </button>
  );
}

function ToggleControl({ checked, editing, tripHasDeparted, onChange }: OnlineBookableToggleProps) {
  if (tripHasDeparted) {
    return <DepartedSwitch />;
  }
  if (editing) {
    return <EditableSwitch checked={checked} onChange={onChange} />;
  }
  return <ReadOnlySwitch checked={checked} />;
}

export default function OnlineBookableToggle(props: OnlineBookableToggleProps) {
  return (
    <div className="flex items-center justify-between">
      <p className="font-bold text-gray-800">{LABEL}</p>
      <ToggleControl {...props} />
    </div>
  );
}
