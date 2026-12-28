'use client';

// The steps as a route: a picture per phase on the left, the stops on the right, one of them open.

import Image from 'next/image';

import { phaseProgressOf } from '@/lib/services/hajj/guide-state';

import { HajjIcon } from './HajjIcon';
import { StepBody, type StepBodyProps } from './StepBody';

import type { HajjGuideController } from '@/hooks/useHajjGuide';
import type { HajjPageData, HajjPageStep } from '@/lib/services/hajj-demo-travel/hajj-page-types';

const PICTURE_POSITIONS = ['50% 20%', '38% 50%', '72% 50%'];

export type RouteProps = Omit<StepBodyProps, 'step'>;

function RoutePicture({ data, guide }: { data: HajjPageData; guide: HajjGuideController }) {
  const { progress } = guide;
  const current = data.steps.find((step) => step.key === progress.current) ?? data.steps[0];
  const doneCount = data.steps.filter((step) => progress.done[step.key]).length;
  return (
    <div className="h-route__side">
      <div className="photo h-route__pic">
        {data.images.route.map((src, index) => (
          <Image
            key={src}
            src={src}
            alt=""
            width={1000}
            height={1500}
            unoptimized
            className={index + 1 === current.phase ? 'is-on' : undefined}
            style={{ objectPosition: PICTURE_POSITIONS[index] }}
          />
        ))}
        <div className="h-route__cap">
          <p className="h3">{data.phases[current.phase - 1]}</p>
          <p>{`Stap ${current.number} van ${data.steps.length}`}</p>
          <span className="h-meter" aria-hidden="true">
            <i style={{ width: `${(100 * doneCount) / data.steps.length}%` }} />
          </span>
        </div>
      </div>
    </div>
  );
}

function classNameOf(isOpen: boolean, isDone: boolean): string {
  return ['h-stop', isOpen && 'is-now', isDone && 'is-done'].filter(Boolean).join(' ');
}

function Stop(props: RouteProps & { step: HajjPageStep }) {
  const { step, guide } = props;
  const isOpen = step.key === guide.progress.current && !guide.isShut;
  const isDone = !!guide.progress.done[step.key];
  return (
    <li className={classNameOf(isOpen, isDone)} data-step-slot={isOpen ? '' : undefined}>
      <button
        type="button"
        className="h-stop__b"
        aria-expanded={isOpen}
        id={isOpen ? 'step-title' : undefined}
        onClick={() => guide.toggleStep(step.key)}
      >
        <span className={isDone ? 'h-mk is-done' : 'h-mk'} aria-hidden="true">
          {isDone ? <HajjIcon name="check" /> : step.number}
        </span>
        <span className="h-stop__l">
          {step.title}
          {isDone && <span className="visually-hidden"> (gelukt)</span>}
        </span>
        {step.durationLabel && <span className="h-stop__d">{step.durationLabel}</span>}
        <HajjIcon name="chevron-down" />
      </button>
      {isOpen && <StepBody {...props} />}
    </li>
  );
}

export function HajjRoute(props: RouteProps) {
  const { data, guide } = props;
  return (
    <div className="h-route">
      <RoutePicture data={data} guide={guide} />
      <div className="h-route__list">
        {phaseProgressOf(data.steps, guide.progress).map(({ phase, done, total }) => (
          <section className="h-leg" key={phase}>
            <h3 className="h-leg__t">
              <span>{data.phases[phase - 1]}</span>
              <span>{`${done} van ${total} gelukt`}</span>
            </h3>
            <ol>
              {data.steps
                .filter((step) => step.phase === phase)
                .map((step) => (
                  <Stop key={step.key} {...props} step={step} />
                ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
