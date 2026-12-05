import {
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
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
  type?: 'text' | 'email' | 'tel';
  autoComplete: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  autoCapitalize?: HTMLAttributes<HTMLInputElement>['autoCapitalize'];
  maxLength?: number;
}

function describedBy(path: string, parts: { hint: boolean; error: boolean }) {
  const ids = [
    parts.hint ? `${hajjFieldId(path)}-hint` : null,
    parts.error ? hajjErrorId(path) : null,
  ].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

/** A required input with its label above it, its hint and its error next to the field. */
export default function TextField(props: TextFieldProps) {
  const id = hajjFieldId(props.path);
  const { error, hint } = props;
  return (
    <div>
      <label htmlFor={id} className={FIELD_LABEL}>
        {props.label}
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
        autoCapitalize={props.autoCapitalize}
        spellCheck={false}
        maxLength={props.maxLength}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(props.path, { hint: !!hint, error: !!error })}
        className={FIELD_INPUT}
      />
      {error && (
        <p id={hajjErrorId(props.path)} className={FIELD_ERROR}>
          {error}
        </p>
      )}
    </div>
  );
}
