import {
  FIELD_ERROR,
  FIELD_LABEL,
  hajjErrorId,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';

export interface ChoiceOption {
  value: string;
  label: string;
}

interface ChoiceFieldProps {
  path: string;
  legend: string;
  value: string;
  options: ChoiceOption[];
  onChange: (value: string) => void;
  error?: string;
}

/** A radio group; the first radio carries the field id, so the error summary can jump to it. */
export default function ChoiceField(props: ChoiceFieldProps) {
  const id = hajjFieldId(props.path);
  return (
    <fieldset
      aria-invalid={props.error ? true : undefined}
      aria-describedby={props.error ? hajjErrorId(props.path) : undefined}
    >
      <legend className={FIELD_LABEL}>{props.legend}</legend>
      <div className="mt-2 flex flex-wrap gap-3">
        {props.options.map((option, index) => (
          <label
            key={option.value}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--hajj-line)] bg-white px-4 text-base text-[var(--hajj-ink)] has-[:checked]:border-[var(--hajj-ink)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--hajj-ink)]"
          >
            <input
              id={index === 0 ? id : `${id}-${option.value}`}
              type="radio"
              name={props.path}
              value={option.value}
              checked={props.value === option.value}
              onChange={() => props.onChange(option.value)}
              className="h-5 w-5 accent-[var(--hajj-ink)]"
            />
            {option.label}
          </label>
        ))}
      </div>
      {props.error && (
        <p id={hajjErrorId(props.path)} className={FIELD_ERROR}>
          {props.error}
        </p>
      )}
    </fieldset>
  );
}
