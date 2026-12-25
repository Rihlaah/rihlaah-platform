'use client';

// The fields of the registration form, in the markup of the Demo Travel site.

import { createContext, type ReactNode, useContext } from 'react';

import { classNames } from '@/lib/services/hajj-demo-travel/class-names';

import { HajjIcon } from './HajjIcon';

import type { HajjFormController } from '@/hooks/useHajjForm';
import type {
  HajjFieldKey,
  HajjFormValues,
} from '@/lib/services/hajj-demo-travel/hajj-form-values';

const FormContext = createContext<HajjFormController | null>(null);
export const HajjFormProvider = FormContext.Provider;

export function useFormController(): HajjFormController {
  const form = useContext(FormContext);
  if (!form) {
    throw new Error('HajjFormProvider is missing');
  }
  return form;
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <p className="field__message" id={id} hidden={!message}>
      <HajjIcon name="alert" />
      <span>{message}</span>
    </p>
  );
}

type KeysOf<Value> = {
  [Key in HajjFieldKey]: HajjFormValues[Key] extends Value ? Key : never;
}[HajjFieldKey];

interface TextFieldProps {
  name:
    'contact_name' | 'first_name' | 'last_name' | 'email' | 'phone' | 'passport' | 'valid_until';
  label: string;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  children?: ReactNode;
}

export function TextField(props: TextFieldProps) {
  const { name, label, placeholder, type = 'text', autoComplete, hint, children } = props;
  const { values, errors, change, leave } = useFormController();
  const error = errors[name];
  return (
    <div className="field-group">
      <label className={error ? 'field field--error' : 'field'} data-f={name}>
        <span className="field__label">{label}</span>
        <input
          className="field__input"
          id={`f-${name}`}
          name={name}
          type={type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={values[name]}
          aria-invalid={!!error}
          aria-describedby={`e-${name}`}
          onChange={(event) => change(name, event.target.value)}
          onBlur={() => leave(name)}
        />
      </label>
      {children}
      {hint && <p className="h-hint">{hint}</p>}
      <FieldError id={`e-${name}`} message={error} />
    </div>
  );
}

export function SelectField(props: {
  name: 'relation' | 'nationality';
  label: string;
  options: [string, string][];
}) {
  const { name, label, options } = props;
  const { values, errors, change } = useFormController();
  const error = errors[name];
  return (
    <div className="field-group">
      <label className={error ? 'field x-select field--error' : 'field x-select'} data-f={name}>
        <span className="field__label">{label}</span>
        <select
          className="field__input"
          id={`f-${name}`}
          name={name}
          value={values[name]}
          aria-invalid={!!error}
          aria-describedby={`e-${name}`}
          onChange={(event) => change(name, event.target.value)}
        >
          <option value="">Maak een keuze</option>
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <HajjIcon name="chevron-down" />
      </label>
      <FieldError id={`e-${name}`} message={error} />
    </div>
  );
}

export function ChoiceField<Name extends 'who' | 'gender' | 'nusuk' | 'wheelchair'>(props: {
  name: Name;
  legend: ReactNode;
  options: [HajjFormValues[Name], string][];
}) {
  const { name, legend, options } = props;
  const { values, errors, change } = useFormController();
  const error = errors[name];
  return (
    <fieldset
      className="fieldset field-group--wide"
      id={`f-${name}`}
      data-f={name}
      tabIndex={-1}
      aria-describedby={error ? `e-${name}` : undefined}
    >
      <legend className="fieldset__legend">{legend}</legend>
      <div className={classNames('choice-row', name !== 'gender' && `x-row-${options.length}`)}>
        {options.map(([value, label]) => (
          <label key={value} className={classNames('choice choice--row', error && 'choice--error')}>
            <input
              className="choice__input"
              type="radio"
              name={name}
              value={value}
              checked={values[name] === value}
              onChange={() => change(name, value)}
            />
            <span className="choice__body">
              <span className="choice__title">{label}</span>
            </span>
            <span className="choice__check">
              <HajjIcon name="check" />
            </span>
          </label>
        ))}
      </div>
      <FieldError id={`e-${name}`} message={error} />
    </fieldset>
  );
}

export function CheckField(props: { name: KeysOf<boolean>; children: ReactNode }) {
  const { name, children } = props;
  const { values, errors, change } = useFormController();
  const error = errors[name];
  return (
    <label className={error ? 'check check--error' : 'check'}>
      <input
        className="check__input"
        type="checkbox"
        id={`f-${name}`}
        name={name}
        checked={values[name]}
        aria-invalid={error ? true : undefined}
        onChange={(event) => change(name, event.target.checked)}
      />
      <span className="check__text">{children}</span>
    </label>
  );
}
