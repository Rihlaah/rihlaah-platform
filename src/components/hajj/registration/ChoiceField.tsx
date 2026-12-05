import { GOLD_RADIO } from '@/lib/utils/hajj-guide-styles';
import {
  FIELD_CONTROL,
  FIELD_ERROR,
  FIELD_LABEL,
  FIELD_ROW,
  hajjErrorId,
  hajjFieldId,
  RADIO_OPTION,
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
      {/* The legend names the group for a screen reader; the visible label sits in the row grid. */}
      <legend className="sr-only">{props.legend}</legend>
      <div className={FIELD_ROW}>
        <span aria-hidden="true" className={FIELD_LABEL}>
          {props.legend}
        </span>
        <div className={FIELD_CONTROL}>
          <div className="flex flex-wrap gap-x-6 gap-y-1 md:min-h-12 md:items-center">
            {props.options.map((option, index) => (
              <label key={option.value} className={RADIO_OPTION}>
                <input
                  id={index === 0 ? id : `${id}-${option.value}`}
                  type="radio"
                  name={props.path}
                  value={option.value}
                  checked={props.value === option.value}
                  onChange={() => props.onChange(option.value)}
                  className={GOLD_RADIO}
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
        </div>
      </div>
    </fieldset>
  );
}
