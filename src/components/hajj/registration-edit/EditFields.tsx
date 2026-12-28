'use client';

import { createContext, type ReactNode, useContext, useId } from 'react';

import { quotesDocumentNumber } from '@/lib/observability/posthog/posthog-mask';

// Card #770: the inputs of the registration editor. A refused field is marked and says why.

export interface FieldRefusals {
  fields: readonly string[];
  message: string;
}

export const FieldRefusalsContext = createContext<FieldRefusals>({ fields: [], message: '' });

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 disabled:bg-gray-100 aria-[invalid]:border-red-600';

interface ControlProps {
  id: string;
  className: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

interface FieldProps {
  label: string;
  /** The dotted path the server uses for this field. */
  path: string;
  value: string;
  onChange: (value: string) => void;
}

function Field({
  label,
  path,
  hint,
  control,
}: {
  label: string;
  path: string;
  hint?: string;
  control: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const refusals = useContext(FieldRefusalsContext);
  const refused = refusals.fields.includes(path);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const described = [hint && hintId, refused && errorId].filter(Boolean).join(' ');
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      {control({
        id,
        className: INPUT_CLASS,
        'aria-describedby': described || undefined,
        ...(refused ? { 'aria-invalid': true } : {}),
      })}
      {hint && (
        <span id={hintId} className="text-sm text-gray-600">
          {hint}
        </span>
      )}
      {refused && (
        <span
          id={errorId}
          className="text-sm text-red-700"
          data-ph-mask={quotesDocumentNumber(refusals.message) || undefined}
        >
          {refusals.message}
        </span>
      )}
    </div>
  );
}

export function TextField({
  label,
  path,
  value,
  onChange,
  type = 'text',
  hint,
}: FieldProps & { type?: 'text' | 'email' | 'tel' | 'date'; hint?: string }) {
  return (
    <Field
      label={label}
      path={path}
      hint={hint}
      control={(props) => (
        <input
          {...props}
          type={type}
          dir="auto"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    />
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export function SelectField({
  label,
  path,
  value,
  onChange,
  options,
}: FieldProps & { options: readonly SelectOption[] }) {
  return (
    <Field
      label={label}
      path={path}
      control={(props) => (
        <select {...props} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    />
  );
}

export function FieldGroup({ legend, children }: { legend: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="rounded-lg border border-gray-200 p-4">
      <legend className="px-1 font-semibold text-gray-900">{legend}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
