'use client';

import { useId } from 'react';

interface HajjFilterSelectProps {
  label: string;
  /** The choice that filters nothing. */
  allLabel: string;
  /** Empty for every registration. */
  value: string;
  options: readonly { value: string; label: string }[];
  onSelect: (value: string) => void;
}

/** One filter above the registrations list. */
export default function HajjFilterSelect(props: HajjFilterSelectProps) {
  const { label, allLabel, value, options, onSelect } = props;
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onSelect(event.target.value)}
        className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
