'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';

import { dateOnlyToNoonUtc } from '@/lib/utils/time-zone/date-only';
import { buildStayHint } from '@/lib/utils/time-zone/stay-zone';
import { buildTimeZoneOptions, filterTimeZoneOptions } from '@/lib/utils/time-zone/zone-options';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

import type { StayZone } from '@/lib/utils/time-zone/stay-zone';
import type { TimeZoneOption } from '@/lib/utils/time-zone/zone-options';

interface TimeZoneSelectProps {
  /** Selected IANA zone. */
  value: string;
  onChange: (zone: string) => void;
  /** Date of the form (YYYY-MM-DD): the offsets in the labels and the stay hint use it. */
  date: string | null | undefined;
  /** Zone of the hotel the group stays in on `date`; enables the one-tap hint. */
  stay?: StayZone | null;
  id?: string;
  /** Label of the field; "Tijdzone" unless a form has two (flight: vertrek / aankomst). */
  label?: string;
  /** Shown as the first option while `value` is empty, for forms where nothing is chosen yet. */
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Replaces the default label style, for forms whose other labels look different. */
  labelClassName?: string;
}

const FIELD_CLASS =
  'h-10 w-full rounded-lg border border-yellow-500 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-500 focus:outline-none';
const LABEL_CLASS = 'mb-2 block text-sm font-medium text-gray-700';

function visibleOptions(
  options: TimeZoneOption[],
  query: string,
  selectedValue: string,
): TimeZoneOption[] {
  const matching = filterTimeZoneOptions(options, query);
  if (matching.some((option) => option.value === selectedValue)) {
    return matching;
  }
  const selected = options.find((option) => option.value === selectedValue);
  return selected ? [selected, ...matching] : matching;
}

interface VisibleZoneOptionsInput {
  value: string;
  date: string | null | undefined;
  query: string;
}

// Options for the date of the form, narrowed by the search box.
function useVisibleZoneOptions({ value, date, query }: VisibleZoneOptionsInput) {
  const deviceZone = useDeviceTimeZone();
  const translate = useTranslations('trips.timeZone');
  const locale = useAppLocale();
  const dateKey = date ?? '';
  const options = useMemo(
    () =>
      buildTimeZoneOptions({
        deviceZone,
        instant: dateOnlyToNoonUtc(dateKey) ?? new Date(),
        includeZones: [value],
        translate,
        locale,
      }),
    [deviceZone, dateKey, value, translate, locale],
  );
  return visibleOptions(options, query, value);
}

interface StayHintProps {
  stay: StayZone | null | undefined;
  selectedZone: string;
  date: string | null | undefined;
  onUse: (zone: string) => void;
}

function StayHintLine({ stay, selectedZone, date, onUse }: StayHintProps) {
  const translate = useTranslations('trips.timeZone');
  const locale = useAppLocale();
  const hint = buildStayHint({
    stay: stay ?? null,
    selectedZone,
    date: date ?? '',
    translate,
    locale,
  });
  if (!hint) {
    return null;
  }
  return (
    <p role="status" className="mt-2 text-sm text-gray-700" data-testid="time-zone-stay-hint">
      {hint.message}{' '}
      <button
        type="button"
        onClick={() => onUse(hint.zone)}
        className="font-semibold text-yellow-700 underline hover:text-yellow-800"
      >
        {hint.actionLabel}
      </button>
    </p>
  );
}

interface ZoneSearchBoxProps {
  label: string;
  value: string;
  onChange: (query: string) => void;
  disabled: boolean | undefined;
}

function ZoneSearchBox({ label, value, onChange, disabled }: ZoneSearchBoxProps) {
  const translate = useTranslations('trips.timeZone');
  return (
    <input
      type="search"
      aria-label={translate('searchAria', { label: label.toLowerCase() })}
      placeholder={translate('searchPlaceholder')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      dir="auto"
      className={`${FIELD_CLASS} mb-2`}
      data-testid="time-zone-search"
    />
  );
}

/**
 * "Tijdzone" select: every IANA zone as "GMT+X (Plaats)", searchable by place
 * and by offset, the device zone marked "lokale tijd", and a one-tap hint when
 * the group stays in another zone on the chosen date (contract 2.4 and D4).
 */
export default function TimeZoneSelect({
  value,
  onChange,
  date,
  stay,
  id = 'time-zone-select',
  label,
  placeholder,
  disabled,
  className,
  labelClassName = LABEL_CLASS,
}: TimeZoneSelectProps) {
  const translate = useTranslations('trips.timeZone');
  const fieldLabel = label ?? translate('label');
  const [query, setQuery] = useState('');
  const shown = useVisibleZoneOptions({ value, date, query });
  return (
    <div className={className} data-testid="time-zone-select">
      <label htmlFor={id} className={labelClassName}>
        {fieldLabel}
      </label>
      <ZoneSearchBox label={fieldLabel} value={query} onChange={setQuery} disabled={disabled} />
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        dir="auto"
        className={FIELD_CLASS}
      >
        {placeholder && !value ? <option value="">{placeholder}</option> : null}
        {shown.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <StayHintLine stay={stay} selectedZone={value} date={date} onUse={onChange} />
    </div>
  );
}
