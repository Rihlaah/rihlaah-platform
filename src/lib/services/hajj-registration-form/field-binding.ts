import type { HajjRegistrationForm } from './registration-form-state';

// Card #683: the value, error and change handler of one wizard field, by its dotted path.

export interface FieldBindingSource {
  form: HajjRegistrationForm;
  errors: Record<string, string>;
  setField: (path: string, value: unknown) => void;
}

export interface FieldBinding {
  path: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

export function readFieldValue(form: HajjRegistrationForm, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    return (current as Record<string, unknown>)[key];
  }, form);
}

export function bindField(source: FieldBindingSource, path: string): FieldBinding {
  const value = readFieldValue(source.form, path);
  return {
    path,
    value: typeof value === 'string' ? value : '',
    error: source.errors[path],
    onChange: (next: string) => source.setField(path, next),
  };
}
