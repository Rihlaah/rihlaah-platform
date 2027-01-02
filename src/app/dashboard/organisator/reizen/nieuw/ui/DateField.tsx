import { Field } from './Field';
import { FIELD } from './styles';

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (date: string) => void;
  disabled?: boolean;
}

export function DateField({ label, value, onChange, disabled }: DateFieldProps) {
  return (
    <Field label={label}>
      {(ids) => (
        <input
          {...ids}
          type="date"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={FIELD}
        />
      )}
    </Field>
  );
}
