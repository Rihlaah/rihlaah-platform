'use client';

// The parts of one open step of the route.

import { splitChips } from '@/lib/services/hajj/hajj-step-text';

import { HajjIcon } from './HajjIcon';

import type { HajjGuideController } from '@/hooks/useHajjGuide';
import type { HajjPageStep } from '@/lib/services/hajj-demo-travel/hajj-page-types';

/** Text with the names of Nusuk buttons as key caps. */
export function ChipText({ text }: { text: string }) {
  return splitChips(text).map((segment, index) =>
    segment.kind === 'chip' ? (
      <kbd key={index} className="h-kbd" dir="ltr">
        {segment.value}
      </kbd>
    ) : (
      segment.value
    ),
  );
}

const PLACES = {
  organization: ['Bij Demo Travel', 'user'],
  nusuk: ['Op Nusuk', 'external'],
  wait: ['Even wachten', 'hourglass'],
} as const;

export function StepBadges({ step }: { step: HajjPageStep }) {
  const [label, icon] = PLACES[step.place];
  return (
    <p className="h-badges">
      <span className="chip chip--tag">
        <HajjIcon name={icon} />
        {label}
      </span>
      {step.durationLabel && (
        <span className="chip h-dur">
          <HajjIcon name="clock" />
          {step.durationLabel}
        </span>
      )}
    </p>
  );
}

function Needs({ step, guide }: { step: HajjPageStep; guide: HajjGuideController }) {
  return (
    <section className="h-needs">
      <h4 className="h-block">Dit heeft u nodig</h4>
      <ul>
        {step.needs.map((need, index) => {
          const checkKey = `${step.key}:${index}`;
          return (
            <li key={need.term}>
              <label className="check">
                <input
                  className="check__input"
                  type="checkbox"
                  checked={!!guide.progress.checks[checkKey]}
                  onChange={() => guide.toggleCheck(checkKey)}
                />
                <span className="check__text">
                  <strong>{need.term}</strong>
                  <span className="text-muted">{need.text}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MainColumn({ step }: { step: HajjPageStep }) {
  return (
    <div className="h-card__main">
      {step.nusukLabel && (
        <p className="h-nusuk">
          <HajjIcon name="info" />
          <span>
            Op Nusuk ziet u dit als{' '}
            <kbd className="h-kbd" dir="ltr">
              {step.nusukLabel}
            </kbd>
          </span>
        </p>
      )}
      {step.how.length > 0 && (
        <section>
          <h4 className="h-block">Zo doet u het</h4>
          <ol className="h-how">
            {step.how.map((line) => (
              <li key={line}>
                <span>
                  <ChipText text={line} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {step.notes.length > 0 && (
        <aside className="notice" aria-label="Let op">
          <HajjIcon name="info" />
          <div>
            <strong>Let op</strong>
            {step.notes.map((note) => (
              <p key={note}>
                <ChipText text={note} />
              </p>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}

function SideColumn({ step, guide }: { step: HajjPageStep; guide: HajjGuideController }) {
  return (
    <div className="h-card__side">
      {step.needs.length > 0 && <Needs step={step} guide={guide} />}
      {step.nusukRequirements.length > 0 && (
        <section className="h-req">
          <h4 className="h-block">Wat Nusuk eist</h4>
          <ul>
            {step.nusukRequirements.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function StepColumns({ step, guide }: { step: HajjPageStep; guide: HajjGuideController }) {
  const hasMain = !!step.nusukLabel || step.how.length > 0 || step.notes.length > 0;
  const hasSide = step.needs.length > 0 || step.nusukRequirements.length > 0;
  if (!hasMain && !hasSide) {
    return null;
  }
  return (
    <div className={hasSide ? 'h-card__grid' : 'h-card__grid is-one'}>
      <MainColumn step={step} />
      {hasSide && <SideColumn step={step} guide={guide} />}
    </div>
  );
}
