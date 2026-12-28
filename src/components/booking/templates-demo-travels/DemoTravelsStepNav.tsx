// Demo Travel checkout template: the two-segment step control of the demotravel.nl checkout.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { Icon } from './DemoTravelsIcons';

import type { ReactNode } from 'react';

type Step = 1 | 2;

const STEP_LABELS = { 1: 'Uw reis samenstellen', 2: 'Gegevens en betaling' } as const;

function StepItem(props: {
  number: Step;
  step: Step;
  children: (content: ReactNode) => ReactNode;
}) {
  const content = (
    <>
      <span className="steps__mark" aria-hidden="true">
        <span className="steps__num">{props.number}</span>
        <Icon name="check" className="steps__check" />
      </span>
      <span className="steps__text">
        <span className="steps__count">Stap {props.number} van 2</span>
        <span className="steps__label">{STEP_LABELS[props.number]}</span>
      </span>
    </>
  );
  return (
    <li
      className={props.number < props.step ? 'steps__item is-done' : 'steps__item'}
      aria-current={props.number === props.step ? 'step' : undefined}
    >
      {props.children(content)}
    </li>
  );
}

// Step 1 becomes a button back to the selection once step 2 is open.
export default function DemoTravelsStepNav({ step, onBack }: { step: Step; onBack: () => void }) {
  return (
    <ol className="steps">
      <StepItem number={1} step={step}>
        {(content) => (
          <button className="steps__link" type="button" disabled={step === 1} onClick={onBack}>
            {content}
          </button>
        )}
      </StepItem>
      <StepItem number={2} step={step}>
        {(content) => <span className="steps__link">{content}</span>}
      </StepItem>
    </ol>
  );
}
