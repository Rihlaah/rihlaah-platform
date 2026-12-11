import { MUTED } from '@/lib/hajj-photo/photo-tool-classes';

import type { PhotoToolStep } from '@/hooks/hajj-photo/useNusukPhotoFlow';

const STEPS: Array<{ key: PhotoToolStep | 'save'; label: string }> = [
  { key: 'choose', label: 'Foto kiezen' },
  { key: 'crop', label: 'Bijsnijden' },
  { key: 'review', label: 'Controle' },
  { key: 'save', label: 'Opslaan' },
];

/** "Controle" and "Opslaan" share one screen, so both light up on the review step. */
function isReached(stepKey: string, current: PhotoToolStep): boolean {
  const order = ['choose', 'crop', 'review', 'save'];
  const currentIndex = current === 'review' ? order.indexOf('save') : order.indexOf(current);
  return order.indexOf(stepKey) <= currentIndex;
}

function currentPosition(current: PhotoToolStep): number {
  return STEPS.findIndex((step) => step.key === current) + 1;
}

/** One compact line below 640 px; the full list stays in the page (visible from 640 px, for screen readers always). */
export default function PhotoToolSteps({ current }: { current: PhotoToolStep }) {
  const position = currentPosition(current);
  const currentLabel = current === 'review' ? 'Controle en opslaan' : STEPS[position - 1].label;
  return (
    <div className={MUTED}>
      <p aria-hidden="true" className="text-sm font-semibold sm:hidden">
        Stap {position} van {STEPS.length} · {currentLabel}
      </p>
      <ol
        className="sr-only gap-x-4 gap-y-1 text-sm sm:not-sr-only sm:flex sm:flex-wrap"
        aria-label="Stappen"
      >
        {STEPS.map((step, index) => (
          <li
            key={step.key}
            aria-current={step.key === current ? 'step' : undefined}
            className={
              isReached(step.key, current)
                ? 'font-semibold text-[color:var(--hajj-ink,#1f2937)]'
                : ''
            }
          >
            {index + 1}. {step.label}
          </li>
        ))}
      </ol>
    </div>
  );
}
