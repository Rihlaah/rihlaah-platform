'use client';

import { MUTED } from '@/lib/hajj-photo/photo-tool-classes';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { PhotoToolStep } from '@/hooks/hajj-photo/useNusukPhotoFlow';

const STEPS: Array<{ key: PhotoToolStep | 'save'; labelKey: string }> = [
  { key: 'choose', labelKey: 'photo.steps.choose' },
  { key: 'crop', labelKey: 'photo.steps.crop' },
  { key: 'review', labelKey: 'photo.steps.review' },
  { key: 'save', labelKey: 'photo.steps.save' },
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
  const copy = useHajjCopy();
  const position = currentPosition(current);
  const currentLabel = copy(
    current === 'review' ? 'photo.steps.reviewAndSave' : STEPS[position - 1].labelKey,
  );
  return (
    <div className={MUTED}>
      <p aria-hidden="true" className="text-sm font-semibold sm:hidden">
        {copy('photo.steps.compact', { position, count: STEPS.length, label: currentLabel })}
      </p>
      <ol
        className="sr-only gap-x-4 gap-y-1 text-sm sm:not-sr-only sm:flex sm:flex-wrap"
        aria-label={copy('photo.steps.label')}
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
            {copy('photo.steps.item', { number: index + 1, label: copy(step.labelKey) })}
          </li>
        ))}
      </ol>
    </div>
  );
}
