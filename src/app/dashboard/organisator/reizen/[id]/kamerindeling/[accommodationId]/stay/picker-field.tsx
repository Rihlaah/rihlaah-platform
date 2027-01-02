'use client';

export interface PickerFieldProps {
  label: string;
  placeholder: string;
  value: string;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  onChange: (value: string) => void;
  /** The options name people: hidden in session replays. */
  isPersonal?: boolean;
}

export default function PickerField(props: PickerFieldProps) {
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
