'use client';

import { type ReactNode, useId } from 'react';
import { useTranslations } from 'next-intl';

import { CircleAlert } from 'lucide-react';

import { quotesDocumentNumber } from '@/lib/observability/posthog/posthog-mask';
import { hasOwnCountryCode } from '@/lib/services/hajj-registration-actions/add-form';

// Card #764: the inputs of "Registratie toevoegen". A refused field says why, right under it.

const FRAME =
  'rounded-lg border border-gray-300 bg-white has-[[aria-invalid]]:border-red-600 has-[[aria-invalid]]:ring-4 has-[[aria-invalid]]:ring-red-100';
const INPUT = 'w-full min-w-0 rounded-lg bg-transparent px-4 py-2.5 text-gray-900';
const GENDERS = ['male', 'female'] as const;

export interface HajjAddFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  return (
    children && (
      <p id={id} className="flex items-start gap-2 text-sm text-red-700">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span
          data-ph-mask={
            (typeof children === 'string' && quotesDocumentNumber(children)) || undefined
          }
        >
          {children}
        </span>
      </p>
    )
  );
}

export function HajjAddTextField({
  label,
  value,
  onChange,
  error,
  type = 'text',
  prefix,
}: HajjAddFieldProps & { type?: 'text' | 'email' | 'tel'; prefix?: string }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      <div dir={prefix ? 'ltr' : undefined} className={`flex ${FRAME}`}>
        {prefix && (
          <span
            aria-hidden="true"
            className="flex shrink-0 items-center rounded-s-lg border-e border-gray-200 bg-gray-50 px-4 text-gray-600"
          >
            {prefix}
          </span>
        )}
        <input
          id={id}
          type={type}
          dir="auto"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT}
          {...(error ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})}
        />
      </div>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

/** The Dutch country code stands in front until another one is typed. */
export function HajjAddPhoneField(props: HajjAddFieldProps) {
  return (
    <HajjAddTextField
      {...props}
      type="tel"
      prefix={hasOwnCountryCode(props.value) ? undefined : 'NL +31'}
    />
  );
}

export function HajjAddGenderField({ label, value, onChange, error }: HajjAddFieldProps) {
  const translate = useTranslations('hajj.dashboard.edit.gender');
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={id} className="text-sm font-medium text-gray-700">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="grid grid-cols-2 gap-3"
        {...(error ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})}
      >
        {GENDERS.map((gender) => (
          <label
            key={gender}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 has-[:checked]:border-yellow-400 has-[:checked]:bg-yellow-50 has-[:checked]:ring-1 has-[:checked]:ring-yellow-400"
          >
            <input
              type="radio"
              name={id}
              checked={value === gender}
              onChange={() => onChange(gender)}
              className="accent-gray-900"
            />
            {translate(gender)}
          </label>
        ))}
      </div>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}
