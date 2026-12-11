import type { HajjRegistrationForm, HajjTextField } from './registration-form-state';

// Card #683: the value, error and change handler of one text field of the registration form.

export interface FieldBindingSource {
  form: HajjRegistrationForm;
  errors: Record<string, string>;
  setField: (field: HajjTextField, value: string) => void;
}

export interface FieldBinding {
  path: HajjTextField;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

export function bindField(source: FieldBindingSource, field: HajjTextField): FieldBinding {
  return {
    path: field,
    value: source.form[field],
    error: source.errors[field],
    onChange: (next: string) => source.setField(field, next),
  };
}
