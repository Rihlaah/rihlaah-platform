import { ChevronDown, ChevronUp } from 'lucide-react';

import {
  FIELD_CONTROL,
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_LABEL,
  FIELD_ROW,
  hajjErrorId,
  hajjFieldId,
  STEPPER_BOX,
  STEPPER_CHEVRON,
  STEPPER_INPUT,
} from '@/lib/utils/hajj-registration-ui';
import { HajjText } from '@/components/hajj/shell/HajjCopy';

import type { ReactNode } from 'react';

interface CompanionStepperProps {
  value: number;
  maximum: number;
  error?: string;
  onChange: (value: number) => void;
}

const PATH = 'companion_count';

interface StepButtonProps {
  label: string;
  position: 'top-[7px]' | 'top-[34px]';
  isDisabled: boolean;
  onClick: () => void;
  children: ReactNode;
}

function StepButton({ label, position, isDisabled, onClick, children }: StepButtonProps) {
  return (
    <button
      type="button"
      className={`${STEPPER_CHEVRON} ${position}`}
      onClick={onClick}
      disabled={isDisabled}
      aria-label={label}
      aria-controls={hajjFieldId(PATH)}
    >
      {children}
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
        <div className={STEPPER_BOX}>
          <CountInput {...props} />
          <StepButton
            label="Eén medereiziger meer"
            position="top-[7px]"
            isDisabled={value >= maximum}
            onClick={() => onChange(value + 1)}
          >
            <ChevronUp className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
          </StepButton>
          <StepButton
            label="Eén medereiziger minder"
            position="top-[34px]"
            isDisabled={value <= 0}
            onClick={() => onChange(value - 1)}
          >
            <ChevronDown className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
          </StepButton>
        </div>
        <p id={`${id}-hint`} className={FIELD_HINT}>
          <HajjText
            formal="Met hoeveel personen reist u mee, uzelf niet meegeteld? Alleen het aantal: de gegevens van uw medereizigers levert u later aan. U ontvangt hierover een e-mail."
            informal="Wie gaan er met je mee? Vul het aantal medereizigers in, zonder jezelf mee te tellen. Gegevens van je medereizigers lever je later aan. Je ontvangt hierover een mail."
          />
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
