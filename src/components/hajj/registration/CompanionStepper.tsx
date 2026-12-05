import {
  FIELD_CONTROL,
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_LABEL,
  FIELD_ROW,
  hajjErrorId,
  hajjFieldId,
  STEPPER_BUTTON,
  STEPPER_INPUT,
} from '@/lib/utils/hajj-registration-ui';

interface CompanionStepperProps {
  value: number;
  maximum: number;
  error?: string;
  onChange: (value: number) => void;
}

const PATH = 'companion_count';

interface StepButtonProps {
  label: string;
  symbol: string;
  isDisabled: boolean;
  onClick: () => void;
}

function StepButton({ label, symbol, isDisabled, onClick }: StepButtonProps) {
  return (
    <button
      type="button"
      className={STEPPER_BUTTON}
      onClick={onClick}
      disabled={isDisabled}
      aria-label={label}
      aria-controls={hajjFieldId(PATH)}
    >
      {symbol}
    </button>
  );
}

function CountInput({ value, maximum, error, onChange }: CompanionStepperProps) {
  const id = hajjFieldId(PATH);
  const describedBy = [`${id}-hint`, error ? hajjErrorId(PATH) : null].filter(Boolean).join(' ');
  return (
    <input
      id={id}
      name={PATH}
      type="number"
      inputMode="numeric"
      min={0}
      max={maximum}
      step={1}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      className={STEPPER_INPUT}
    />
  );
}

/** "Aantal medereizigers": a whole number from 0 to the season's maximum, with - and + buttons. */
export default function CompanionStepper(props: CompanionStepperProps) {
  const { value, maximum, error, onChange } = props;
  const id = hajjFieldId(PATH);
  return (
    <div className={FIELD_ROW}>
      <label htmlFor={id} className={FIELD_LABEL}>
        Aantal medereizigers
      </label>
      <div className={FIELD_CONTROL}>
        <div className="flex items-center gap-2">
          <StepButton
            label="Eén medereiziger minder"
            symbol="−"
            isDisabled={value <= 0}
            onClick={() => onChange(value - 1)}
          />
          <CountInput {...props} />
          <StepButton
            label="Eén medereiziger meer"
            symbol="+"
            isDisabled={value >= maximum}
            onClick={() => onChange(value + 1)}
          />
        </div>
        <p id={`${id}-hint`} className={FIELD_HINT}>
          Met hoeveel personen reist u mee, uzelf niet meegeteld? Alleen het aantal: de gegevens van
          uw medereizigers vragen wij later.
        </p>
        {error && (
          <p id={hajjErrorId(PATH)} className={FIELD_ERROR}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
