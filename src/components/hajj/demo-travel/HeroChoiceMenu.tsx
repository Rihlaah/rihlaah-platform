'use client';

import { HAJJ_CHOOSE_STEP_EVENT, WHERE_AM_I_CHOICES } from '@/lib/services/hajj/guide-state';
import { HajjText, useHajjCopy } from '@/components/hajj/shell/HajjCopy';

// Card #763: "Waar bent u nu?" in the hero. A choice opens that step of the guide below and scrolls
// to it; the guide's own picker is hidden for this skin.

function choose(stepKey: string) {
  window.dispatchEvent(new CustomEvent(HAJJ_CHOOSE_STEP_EVENT, { detail: stepKey }));
  document.getElementById('stappen')?.scrollIntoView({ behavior: 'smooth' });
}

export default function HeroChoiceMenu() {
  const copy = useHajjCopy();
  return (
    <div role="group" aria-labelledby="hero-where-title" className="dts-hero-card">
      <p id="hero-where-title" className="dts-hero-card__title">
        <HajjText id="guide.where.title" />
      </p>
      <ul className="dts-hero-card__list">
        {WHERE_AM_I_CHOICES.map((choice) => (
          <li key={choice.stepKey}>
            <button
              type="button"
              className="dts-hero-card__choice"
              data-hajj-event="hero_click"
              data-hajj-target={choice.stepKey}
              onClick={() => choose(choice.stepKey)}
            >
              {copy(choice.labelKey)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
