'use client';

import { useTranslations } from 'next-intl';

interface ExtraSelectCheckboxProps {
  /** The extra, for the accessible name: every extra card has its own checkbox. */
  name: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  textColor?: string | null;
  accentColor?: string | null;
  /** The narrow layout stacks the label under the box. */
  stacked?: boolean;
}

/** Card #811: "Selecteer" / "Geselecteerd" with a checkbox, instead of a counter. */
export default function ExtraSelectCheckbox({
  name,
  checked,
  disabled,
  onChange,
  textColor,
  accentColor,
  stacked = false,
}: ExtraSelectCheckboxProps) {
  const translate = useTranslations('public.booking.extras');
  const layout = stacked ? 'flex-col text-[10px]' : 'text-base';
  const state = disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer';
  return (
    <label
      className={`flex items-center justify-center gap-2 text-center font-bold ${layout} ${state}`}
      style={{ color: textColor || '#000' }}
    >
      <input
        type="checkbox"
        className="h-6 w-6 shrink-0 cursor-[inherit]"
        style={{ accentColor: accentColor || textColor || '#000' }}
        aria-label={translate('selectExtra', { name })}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{checked ? translate('selected') : translate('select')}</span>
    </label>
  );
}
