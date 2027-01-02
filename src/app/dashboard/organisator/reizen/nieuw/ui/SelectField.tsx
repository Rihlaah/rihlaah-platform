import { Field } from './Field';
import { FIELD } from './styles';

import type { SelectOption } from '@/lib/utils/accommodation-options';

interface SelectFieldProps {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  help?: string;
  disabled?: boolean;
  /** The options are names of people: hidden in session replays. */
  isPersonal?: boolean;
}

export function SelectField({ label, help, value, options, ...props }: SelectFieldProps) {
  const { onChange, disabled, isPersonal } = props;
  return (
    <Field label={label} help={help}>
      {(ids) => (
        <select
          {...ids}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={FIELD}
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              data-ph-mask={(isPersonal && option.value !== '') || undefined}
            >
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
