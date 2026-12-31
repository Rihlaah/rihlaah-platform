'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import {
  type HajjPotentialInput,
  textOfValue,
} from '@/lib/services/hajj-potentials/potential-form';

// Card #860: one input of a potential, with what the customer typed when the organiser changed it
// and what the registration misses.

const CONTROL =
  'w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 aria-invalid:border-red-600 aria-invalid:ring-4 aria-invalid:ring-red-100';

export interface HajjPotentialFieldProps {
  field: HajjPotentialInput;
  value: unknown;
  /** What the customer typed, when it is something else than the correction. */
  typed?: unknown;
  error?: string;
  onChange: (raw: string | boolean) => void;
}

function useTexts({ field }: HajjPotentialFieldProps) {
  const translate = useTranslations('hajj.dashboard.potentials');
  const optionOf = (value: string) =>
    translate(`options.${field.question ? 'custom' : field.name}.${value}`);
  return {
    label: field.question?.label ?? translate(`fields.${field.name}`),
    optionOf,
    shownValue: (value: unknown) => {
      const text = textOfValue(value);
      if (field.options?.includes(text)) {
        return optionOf(text);
      }
      return typeof value === 'boolean' ? translate(`options.custom.${text}`) : text;
    },
    choose: translate('detail.choose'),
    typedLine: (value: string) => translate('detail.typed', { value }),
  };
}

function Control(props: HajjPotentialFieldProps & { described: Record<string, unknown> }) {
  const { field, value, onChange, described } = props;
  const { optionOf, choose } = useTexts(props);
  if (field.kind === 'select') {
    return (
      <select
        {...described}
        className={CONTROL}
        value={textOfValue(value)}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{choose}</option>
        {field.options?.map((option) => (
          <option key={option} value={option}>
            {optionOf(option)}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input
      {...described}
      type={field.kind}
      dir="auto"
      min={field.kind === 'number' ? 0 : undefined}
      className={CONTROL}
      value={textOfValue(value)}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export default function HajjPotentialFieldInput(props: HajjPotentialFieldProps) {
  const { field, value, typed, error, onChange } = props;
  const { label, shownValue, typedLine } = useTexts(props);
  const id = useId();
  const hintId = `${id}-hint`;
  const described = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || typed !== undefined ? hintId : undefined,
  };
  const isTick = field.kind === 'tick';
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {isTick ? (
        <label className="flex items-center gap-3 text-gray-900">
          <input
            {...described}
            type="checkbox"
            className="h-4 w-4 shrink-0 accent-gray-900"
            checked={value === true}
            onChange={(event) => onChange(event.target.checked)}
          />
          {label}
        </label>
      ) : (
        <>
          <label htmlFor={id} className="text-sm font-medium text-gray-700">
            {label}
          </label>
          <Control {...props} described={described} />
        </>
      )}
      {(error || typed !== undefined) && (
        <p id={hintId} className="text-sm text-gray-600">
          {error && <span className="block text-red-700">{error}</span>}
          {typed !== undefined && (
            <span className="block break-words" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
              {typedLine(shownValue(typed))}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
