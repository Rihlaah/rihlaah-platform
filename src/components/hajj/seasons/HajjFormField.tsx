import type { ReactNode } from 'react';

// Card #683: the labelled inputs of the season form. An error shows under the input (in the
// reader's language, from the schema) and marks it invalid for screen readers.

export type HajjFieldErrors = Record<string, string[]>;

const INPUT_CLASS =
  'w-full rounded-lg border px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400';

interface FieldFrameProps {
  id: string;
  label: string;
  help?: ReactNode;
  errors?: string[];
  children: ReactNode;
}

function FieldFrame({ id, label, help, errors, children }: FieldFrameProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      {children}
      {help && <p className="text-sm text-gray-500">{help}</p>}
      {errors?.map((message) => (
        <p key={message} id={`${id}-error`} className="text-sm text-red-700">
          {message}
        </p>
      ))}
    </div>
  );
}

function inputClass(errors?: string[]): string {
  return `${INPUT_CLASS} ${errors?.length ? 'border-red-500' : 'border-gray-300'}`;
}

interface TextFieldProps extends Omit<FieldFrameProps, 'children'> {
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'number' | 'date' | 'datetime-local' | 'time' | 'url' | 'tel';
  /** A text input for an amount: a numeric keyboard, left to right. */
  inputMode?: 'decimal';
}

// Numbers, dates, links and phone numbers read left to right in every language.
export function HajjTextField(props: TextFieldProps) {
  const { value, onChange, type = 'text', inputMode, ...frame } = props;
  const isWords = type === 'text' && !inputMode;
  return (
    <FieldFrame {...frame}>
      <input
        id={frame.id}
        type={type}
        inputMode={inputMode}
        dir={isWords ? undefined : 'ltr'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={frame.errors?.length ? true : undefined}
        aria-describedby={frame.errors?.length ? `${frame.id}-error` : undefined}
        className={inputClass(frame.errors)}
      />
    </FieldFrame>
  );
}

interface SelectFieldProps extends Omit<FieldFrameProps, 'children'> {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}

export function HajjSelectField({ value, onChange, options, ...frame }: SelectFieldProps) {
  return (
    <FieldFrame {...frame}>
      <select
        id={frame.id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={frame.errors?.length ? true : undefined}
        className={inputClass(frame.errors)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
}

interface TextAreaFieldProps extends Omit<FieldFrameProps, 'children'> {
  value: string;
  onChange: (value: string) => void;
}

export function HajjTextAreaField({ value, onChange, ...frame }: TextAreaFieldProps) {
  return (
    <FieldFrame {...frame}>
      <textarea
        id={frame.id}
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={frame.errors?.length ? true : undefined}
        className={inputClass(frame.errors)}
      />
    </FieldFrame>
  );
}
