import {
  FIELD_CONTROL,
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
  FIELD_ROW,
  hajjErrorId,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';

import type { HTMLAttributes } from 'react';

export interface TextFieldProps {
  path: string;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  type?: 'text' | 'email' | 'tel';
  autoComplete: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  autoCapitalize?: HTMLAttributes<HTMLInputElement>['autoCapitalize'];
  maxLength?: number;
  // Typed text of a name: any script, so the field picks its own direction. A phone number, an
  // e-mail address or a code is always left to right.
  direction?: 'ltr' | 'auto';
}

function describedBy(path: string, parts: { hint: boolean; error: boolean }) {
  const ids = [
    parts.hint ? `${hajjFieldId(path)}-hint` : null,
    parts.error ? hajjErrorId(path) : null,
  ].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

/** A required input: label left and field right from 768 px (label above on phones), hint and error under the field. */
export default function TextField(props: TextFieldProps) {
  const id = hajjFieldId(props.path);
  const { error, hint } = props;
  return (
    <div className={FIELD_ROW}>
      <label htmlFor={id} className={FIELD_LABEL}>
        {props.label}
      </label>
      <div className={FIELD_CONTROL}>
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
          placeholder={props.placeholder}
          required
          dir={props.direction}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(props.path, { hint: !!hint, error: !!error })}
          className={FIELD_INPUT}
        />
        {hint && (
          <p id={`${id}-hint`} className={FIELD_HINT}>
            {hint}
          </p>
        )}
        {error && (
          <p id={hajjErrorId(props.path)} className={FIELD_ERROR}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
