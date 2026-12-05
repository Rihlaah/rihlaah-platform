import {
  FIELD_ERROR,
  FIELD_INPUT,
  FIELD_LABEL,
  hajjErrorId,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  path: string;
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  autoComplete?: string;
}

export default function SelectField(props: SelectFieldProps) {
  const id = hajjFieldId(props.path);
  return (
    <div>
      <label htmlFor={id} className={FIELD_LABEL}>
        {props.label}
      </label>
      <select
        id={id}
        name={props.path}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        autoComplete={props.autoComplete}
        required
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? hajjErrorId(props.path) : undefined}
        className={FIELD_INPUT}
      >
        <option value="">{props.placeholder ?? 'Maak een keuze'}</option>
        {props.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {props.error && (
        <p id={hajjErrorId(props.path)} className={FIELD_ERROR}>
          {props.error}
        </p>
      )}
    </div>
  );
}
