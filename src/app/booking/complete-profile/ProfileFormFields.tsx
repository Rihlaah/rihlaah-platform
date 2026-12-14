'use client';

import { useTranslations } from 'next-intl';

/**
 * Shared form primitives for the complete-profile flow. Extracted from
 * `CompleteProfilePilgrimCard` so the passport fields can be reused by the
 * standalone `/pelgrim/update-passport` page (card #250).
 */

export interface Settings {
  primaryColor: string;
  buttonColor: string;
  backgroundColor: string;
  headerBackgroundColor: string;
  logoUrl: string | null;
  secondaryColor: string;
}

export interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  settings: Settings;
  required?: boolean;
  type?: 'text' | 'email' | 'tel';
  /** Card #703: e-mail, phone and code values read left to right; typed text follows its own text. */
  direction?: 'ltr' | 'auto';
}

function directionOf(type: TextFieldProps['type'], direction: TextFieldProps['direction']) {
  return direction ?? (type === 'email' || type === 'tel' ? 'ltr' : 'auto');
}

export function TextField({
  label,
  value,
  onChange,
  settings,
  required,
  type = 'text',
  direction,
}: TextFieldProps) {
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">{label}</label>
      <input
        type={type}
        dir={directionOf(type, direction)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
        style={{ borderColor: settings.buttonColor }}
        required={required}
      />
    </div>
  );
}

function formatIsoToDisplay(isoValue: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoValue)) {
    const [year, month, day] = isoValue.split('-');
    return `${day}-${month}-${year}`;
  }
  return isoValue;
}

/** Turns typed digits into `dd-mm-jjjj`, so the numeric mobile keypad needs no dash key. */
export function autoFormatDisplayDate(rawValue: string): string {
  const digits = rawValue.replace(/\D/g, '').slice(0, 8);
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4);
  return [day, month, year].filter(Boolean).join('-');
}

function parseDisplayToIso(displayValue: string): string | null {
  if (/^\d{2}-\d{2}-\d{4}$/.test(displayValue)) {
    const [day, month, year] = displayValue.split('-');
    return `${year}-${month}-${day}`;
  }
  return null;
}

export interface DateFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  settings: Settings;
  required?: boolean;
}

export function DateField({ label, value, onChange, settings, required }: DateFieldProps) {
  const translate = useTranslations('public.completeProfile.fields');
  const displayValue = formatIsoToDisplay(value);

  function handleMobileChange(rawValue: string) {
    const formattedValue = autoFormatDisplayDate(rawValue);
    const isoValue = parseDisplayToIso(formattedValue);
    onChange(isoValue ?? formattedValue);
  }

  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">{label}</label>
      <div className="w-full">
        <input
          type="date"
          dir="ltr"
          value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          className="hidden w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:block"
          style={{ borderColor: settings.buttonColor }}
          required={required}
        />
        <input
          type="text"
          dir="ltr"
          placeholder={translate('datePlaceholder')}
          maxLength={10}
          inputMode="numeric"
          value={displayValue}
          onChange={(e) => handleMobileChange(e.target.value)}
          className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:hidden"
          style={{ borderColor: settings.buttonColor }}
          required={required}
        />
      </div>
    </div>
  );
}
