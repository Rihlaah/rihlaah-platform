'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

// Card #579: the "Reis online boekbaar" row of the Boeking-instellingen tab.
// A departed trip (hasTripDeparted, the same rule that closes the public
// booking page) shows the switch off and disabled, with a tooltip on hover
// (desktop) or tap/focus (mobile).

const EDITABLE_TRACK =
  "peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] rtl:after:right-[2px] rtl:after:left-auto after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white";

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
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <label className="relative inline-flex cursor-pointer items-center">
      <input
        type="checkbox"
        aria-label={translate('sections.bookable')}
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
          className={`ms-0.5 mt-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5 rtl:-translate-x-5' : ''}`}
        ></div>
      </div>
    </div>
  );
}

function DepartedTooltip({ id, open }: { id: string; open: boolean }) {
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <span
      id={id}
      role="tooltip"
      className={`pointer-events-none absolute end-0 bottom-full z-10 mb-2 w-64 rounded bg-gray-800 px-2 py-1 text-center text-xs text-white group-hover:block group-focus:block ${open ? 'block' : 'hidden'}`}
    >
      {translate('departedToggleTooltip')}
    </span>
  );
}

function DepartedSwitch() {
  const translate = useTranslations('trips.detail.bookingSettings');
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={false}
      aria-disabled={true}
      aria-label={translate('sections.bookable')}
      aria-describedby={tooltipId}
      onClick={() => setOpen((wasOpen) => !wasOpen)}
      onBlur={() => setOpen(false)}
      className="group relative inline-flex cursor-not-allowed items-center rounded-full focus:ring-2 focus:ring-gray-300 focus:outline-none"
    >
      <span className="h-6 w-11 rounded-full bg-gray-200 opacity-50">
        <span className="ms-0.5 mt-0.5 block h-5 w-5 rounded-full bg-white"></span>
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
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <div className="flex items-center justify-between">
      <p className="font-bold text-gray-800">{translate('sections.bookable')}</p>
      <ToggleControl {...props} />
    </div>
  );
}
