'use client';

// The open step of the route.

import { type HajjPhotoField, missingPhotosKey } from '@/lib/hajj-photo/unsent-photos';
import { REGISTER_STEP_KEY, showsRegistrationReminder } from '@/lib/services/hajj/guide-state';
import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { PHOTO_STILL_MISSING } from '@/lib/services/hajj-demo-travel/photo-texts';

import { DevicePhotos } from './DevicePhotos';
import { HajjIcon } from './HajjIcon';
import { AnotherButton, Confirmation, StateNotice } from './RegistrationNotices';
import { ChipText, StepBadges, StepColumns } from './StepParts';

import type { DevicePhotosController } from '@/hooks/hajj-photo/useDevicePhotos';
import type { SentRegistration } from '@/hooks/useHajjForm';
import type { HajjGuideController } from '@/hooks/useHajjGuide';
import type { HajjPageData, HajjPageStep } from '@/lib/services/hajj-demo-travel/hajj-page-types';

export const PHOTOS_STEP_KEY = 'documenten-klaarzetten';

export interface StepBodyProps {
  data: HajjPageData;
  step: HajjPageStep;
  guide: HajjGuideController;
  sent: SentRegistration | null;
  devicePhotos: DevicePhotosController;
}

function RegisteredNote(props: {
  number: string;
  sent: SentRegistration | null;
  missingPhotos?: HajjPhotoField[];
}) {
  const { number, sent } = props;
  const missing = missingPhotosKey(props.missingPhotos);
  return (
    <p className="notice h-above" role="status">
      <HajjIcon name="check" />
      <span>
        <strong>Je bent aangemeld.</strong> Je aanmeldnummer is <strong>{number}</strong>. Je krijgt
        een bevestiging per e-mail.
        {sent?.travellerName && (
          <>
            {' '}
            Je hebt <strong>{sent.travellerName}</strong> aangemeld.
          </>
        )}
        {!!sent?.news.length &&
          ` Zodra de prijzen bekend zijn, hoor je dat ${sent.news.join(' en ')}.`}
        {missing && ` ${PHOTO_STILL_MISSING[missing]}`}
      </span>
    </p>
  );
}

function NotesAbove({ data, step, guide, sent }: StepBodyProps) {
  const { progress, isJustRegistered, remind } = guide;
  const showsReminder =
    data.state !== 'not_yet_open' && showsRegistrationReminder(data.steps, progress);
  return (
    <>
      {isJustRegistered && step.key !== REGISTER_STEP_KEY && progress.registrationNumber && (
        <RegisteredNote
          number={progress.registrationNumber}
          sent={sent}
          missingPhotos={progress.missingPhotos}
        />
      )}
      {showsReminder && (
        <p className="notice h-above" role="status">
          <HajjIcon name="info" />
          <span>
            Je hebt je nog niet bij ons aangemeld.{' '}
            <button type="button" className="btn-text btn-text--sm" onClick={remind}>
              Naar stap 1
            </button>
          </span>
        </p>
      )}
    </>
  );
}

function RegisterSlot({ data, guide }: StepBodyProps) {
  const { registrationNumber, earlierRegistrationNumbers, done } = guide.progress;
  if (registrationNumber) {
    return (
      <div className="h-reg">
        <Confirmation
          number={registrationNumber}
          earlier={earlierRegistrationNumbers}
          missingPhotos={guide.progress.missingPhotos}
        />
        <AnotherButton guide={guide} />
      </div>
    );
  }
  if (data.state !== 'open') {
    return (
      <div className="h-reg">
        <StateNotice data={data} />
      </div>
    );
  }
  return (
    <div className="h-reg">
      <div className="actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void guide.openForm()}
          disabled={!!done[REGISTER_STEP_KEY]}
        >
          Naar het formulier
        </button>
        {!done[REGISTER_STEP_KEY] && (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={guide.alreadyRegistered}
          >
            Ik heb mij al bij jullie aangemeld
          </button>
        )}
      </div>
    </div>
  );
}

function StepAction({ step, guide }: StepBodyProps) {
  const { cta } = step;
  if (cta?.target === 'url' && cta.url) {
    return (
      <a
        className="btn btn--primary"
        href={cta.url}
        target="_blank"
        rel="noopener"
        data-hajj-event="step_link_click"
        data-hajj-step={step.key}
      >
        {cta.label}
        <HajjIcon name="external" />
      </a>
    );
  }
  if (cta?.target === 'photo_tool' && step.key !== PHOTOS_STEP_KEY) {
    return (
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => guide.moveTo({ type: 'goto', stepKey: PHOTOS_STEP_KEY })}
      >
        <HajjIcon name="camera" />
        {cta.label}
      </button>
    );
  }
  return null;
}

function StepActions(props: StepBodyProps) {
  const { data, step } = props;
  const question = `Ik heb een vraag over stap ${step.number}: ${step.title}`;
  const helpUrl = whatsappLink(data.whatsappNumber, question);
  return (
    <div className="actions">
      <StepAction {...props} />
      {step.videoUrl && (
        <a className="btn btn--secondary" href={step.videoUrl} target="_blank" rel="noopener">
          Bekijk de uitlegvideo
          <HajjIcon name="external" />
        </a>
      )}
      {helpUrl && (
        <a
          className="btn btn--secondary"
          href={helpUrl}
          target="_blank"
          rel="noopener"
          data-hajj-event="whatsapp_click"
          data-hajj-target="step_help"
          data-hajj-step={step.key}
        >
          <HajjIcon name="wa" />
          Hulp via WhatsApp
        </a>
      )}
    </div>
  );
}

function nextLabelOf({ data, step, guide }: StepBodyProps): string {
  const isWaiting = step.number === 1 && data.state === 'not_yet_open';
  if (isWaiting && !guide.progress.registrationNumber) {
    return 'Volgende stap bekijken';
  }
  const isLast = step.number === data.steps.length;
  return step.nextLabel ?? (isLast ? 'Gelukt, ik ben klaar' : 'Gelukt, volgende stap');
}

function StepNavigation(props: StepBodyProps) {
  const { guide, step } = props;
  return (
    <footer className="h-card__nav">
      {step.number > 1 && (
        <button
          type="button"
          className="btn btn--secondary btn--lg"
          onClick={() => guide.moveTo({ type: 'previous' })}
        >
          <HajjIcon name="chevron-left" />
          Vorige
        </button>
      )}
      <button type="button" className="btn btn--lg btn--primary" onClick={guide.complete}>
        <HajjIcon name="check" />
        {nextLabelOf(props)}
      </button>
    </footer>
  );
}

function StepIntro({ step }: { step: HajjPageStep }) {
  const isFirst = step.number === 1;
  const intro = isFirst ? step.intro.replace('hieronder', 'bovenaan deze pagina') : step.intro;
  return (
    <p className="h-card__intro">
      <ChipText text={intro} />
    </p>
  );
}

export function StepBody(props: StepBodyProps) {
  const { data, step, guide, devicePhotos } = props;
  const isFirst = step.number === 1;
  const isUnregistered = isFirst && !guide.progress.registrationNumber;
  const isOpen = data.state === 'open';
  return (
    <div className="h-stop__body">
      <NotesAbove {...props} />
      <header className="h-card__head">
        <StepBadges step={step} />
        {(!isUnregistered || isOpen) && <StepIntro step={step} />}
      </header>
      {isFirst && <RegisterSlot {...props} />}
      <StepColumns step={step} guide={guide} />
      {step.key === PHOTOS_STEP_KEY && (
        <DevicePhotos
          announced={guide.progress.companionCount ?? 0}
          maximum={data.maxCompanions}
          devicePhotos={devicePhotos}
        />
      )}
      <StepActions {...props} />
      {!(isUnregistered && isOpen) && <StepNavigation {...props} />}
    </div>
  );
}
