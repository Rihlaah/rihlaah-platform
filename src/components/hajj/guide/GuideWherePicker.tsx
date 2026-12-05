import { WHERE_AM_I_CHOICES } from '@/lib/services/hajj/guide-state';
import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

// "Waar bent u nu?": jump to step 1 / 4 / 8; the earlier steps get a check.
export default function GuideWherePicker({
  currentKey,
  onChoose,
}: {
  currentKey: string;
  onChoose: (stepKey: string) => void;
}) {
  return (
    <div role="group" aria-labelledby="guide-where-title" className="flex flex-col gap-2">
      <p id="guide-where-title" className={`text-sm ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>
        Waar bent u nu?
      </p>
      <div className="flex flex-wrap gap-2">
        {WHERE_AM_I_CHOICES.map((choice) => (
          <button
            key={choice.stepKey}
            type="button"
            onClick={() => onChoose(choice.stepKey)}
            aria-pressed={choice.stepKey === currentKey}
            className={`${FOCUS_RING} min-h-11 rounded-full border border-[var(--hajj-line)] bg-white px-4 py-2 text-sm font-medium text-[var(--hajj-ink)] hover:bg-[var(--hajj-surface-deep)] aria-pressed:border-[var(--hajj-ink)] aria-pressed:bg-[var(--hajj-ink)] aria-pressed:text-white`}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
