import { MUTED } from '@/lib/hajj-photo/photo-tool-classes';

import type { PhotoToolStep } from '@/lib/hajj-photo/use-nusuk-photo-flow';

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

export default function PhotoToolSteps({ current }: { current: PhotoToolStep }) {
  return (
    <ol className={`flex flex-wrap gap-x-4 gap-y-1 text-sm ${MUTED}`} aria-label="Stappen">
      {STEPS.map((step, index) => {
        const reached = isReached(step.key, current);
        return (
          <li
            key={step.key}
            aria-current={step.key === current ? 'step' : undefined}
            className={reached ? 'font-semibold text-[color:var(--hajj-ink,#1f2937)]' : ''}
          >
            {index + 1}. {step.label}
          </li>
        );
      })}
    </ol>
  );
}
