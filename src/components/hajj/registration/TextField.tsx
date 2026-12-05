import {
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
  FIELD_WARNING,
  hajjErrorId,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';

import type { HTMLAttributes } from 'react';

export interface TextFieldProps {
  path: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  warning?: string | null;
  type?: 'text' | 'email' | 'tel' | 'date';
  autoComplete?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  min?: string;
  max?: string;
  maxLength?: number;
  optional?: boolean;
}

function describedBy(path: string, parts: { hint: boolean; error: boolean; warning: boolean }) {
  const ids = [
    parts.hint ? `${hajjFieldId(path)}-hint` : null,
    parts.error ? hajjErrorId(path) : null,
    parts.warning ? `${hajjFieldId(path)}-warning` : null,
  ].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

/** A labelled input with its hint, its error (next to the field) and an optional soft warning. */
export default function TextField(props: TextFieldProps) {
  const id = hajjFieldId(props.path);
  const { error, hint, warning } = props;
  return (
    <div>
      <label htmlFor={id} className={FIELD_LABEL}>
        {props.label}
        {props.optional && (
          <span className="font-normal text-[var(--hajj-muted)]"> (optioneel)</span>
        )}
      </label>
      {hint && (
        <p id={`${id}-hint`} className={FIELD_HINT}>
          {hint}
        </p>
      )}
      <input
        id={id}
        name={props.path}
        type={props.type ?? 'text'}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        autoComplete={props.autoComplete}
        inputMode={props.inputMode}
        min={props.min}
        max={props.max}
        maxLength={props.maxLength}
        required={!props.optional}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(props.path, {
          hint: !!hint,
          error: !!error,
          warning: !!warning,
        })}
        className={FIELD_INPUT}
      />
      {error && (
        <p id={hajjErrorId(props.path)} className={FIELD_ERROR}>
          {error}
        </p>
      )}
      {warning && (
        <p id={`${id}-warning`} role="status" className={FIELD_WARNING}>
          {warning}
        </p>
      )}
    </div>
  );
}
