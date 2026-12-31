'use client';

import { readField } from '@/lib/services/hajj-package/page/package-form';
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
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

// The inputs of the package form, in the look of the registration form. Each one reads and writes
// the form by its path, which is also the path of its error.

interface FieldFrameProps {
  path: string;
  label: string;
  hint?: string;
  /** What belongs directly under the field. */
  below?: ReactNode;
  children: (control: {
    id: string;
    name: string;
    className: string;
    'aria-invalid': true | undefined;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}

export function FieldFrame({ path, label, hint, below, children }: FieldFrameProps) {
  const error = usePackageForm().errors[path];
  const id = hajjFieldId(path);
  const described = [hint && `${id}-hint`, error && hajjErrorId(path)].filter(Boolean).join(' ');
  return (
    <div className={FIELD_ROW}>
      <label htmlFor={id} className={FIELD_LABEL}>
        {label}
      </label>
      <div className={FIELD_CONTROL}>
        {children({
          id,
          name: path,
          className: FIELD_INPUT,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': described || undefined,
        })}
        {hint && (
          <p id={`${id}-hint`} className={FIELD_HINT}>
            {hint}
          </p>
        )}
        {error && (
          <p id={hajjErrorId(path)} className={FIELD_ERROR}>
            {error}
          </p>
        )}
        {below}
      </div>
    </div>
  );
}

type PackageInputProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'autoComplete' | 'inputMode' | 'maxLength' | 'dir' | 'disabled' | 'placeholder'
> &
  Pick<FieldFrameProps, 'path' | 'label' | 'hint' | 'below'>;

export function PackageInput({ path, label, hint, below, ...input }: PackageInputProps) {
  const { form, set } = usePackageForm();
  return (
    <FieldFrame path={path} label={label} hint={hint} below={below}>
      {(control) => (
        <input
          {...control}
          {...input}
          spellCheck={false}
          value={readField(form, path)}
          onChange={(event) => set(path, event.target.value)}
        />
      )}
    </FieldFrame>
  );
}

type PackageSelectProps = Pick<SelectHTMLAttributes<HTMLSelectElement>, 'autoComplete'> & {
  path: string;
  label: string;
  options: { value: string; label: string }[];
  /** The empty first choice; without it the field always has a value. */
  placeholder?: string;
};

export function PackageSelect({
  path,
  label,
  options,
  placeholder,
  ...select
}: PackageSelectProps) {
  const { form, set } = usePackageForm();
  return (
    <FieldFrame path={path} label={label}>
      {(control) => (
        <select
          {...control}
          {...select}
          value={readField(form, path)}
          onChange={(event) => set(path, event.target.value)}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldFrame>
  );
}
