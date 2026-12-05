import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-registration-ui';

interface WizardActionsProps {
  onBack?: () => void;
  nextLabel: string;
  nextType?: 'submit' | 'button';
  onNext?: () => void;
  isBusy?: boolean;
  disabled?: boolean;
}

/** "Vorige" and the primary action. The primary button submits the step's form by default. */
export default function WizardActions(props: WizardActionsProps) {
  return (
    <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
      {props.onBack ? (
        <button type="button" className={SECONDARY_BUTTON} onClick={props.onBack}>
          ← Vorige
        </button>
      ) : (
        <span />
      )}
      <button
        type={props.nextType ?? 'submit'}
        className={PRIMARY_BUTTON}
        onClick={props.onNext}
        disabled={props.isBusy || props.disabled}
        aria-busy={props.isBusy || undefined}
      >
        {props.isBusy ? 'Bezig met versturen…' : props.nextLabel}
      </button>
    </div>
  );
}
