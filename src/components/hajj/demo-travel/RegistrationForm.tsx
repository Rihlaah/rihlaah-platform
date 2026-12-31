'use client';

// The registration form in the hero card, in three parts.

import { type FormEvent, type RefObject, useRef, useState } from 'react';

import { classNames } from '@/lib/services/hajj-demo-travel/class-names';

import { HajjFormProvider, useFormController } from './FormFields';
import { CheckPart, DetailsPart, PhotosPart } from './FormParts';
import { HajjIcon } from './HajjIcon';
import { UnsavedPhotoDialog } from './UnsavedPhotoDialog';

import type { DevicePhotosController } from '@/hooks/hajj-photo/useDevicePhotos';
import type { HajjFormController } from '@/hooks/useHajjForm';
import type { HajjFormPart } from '@/lib/services/hajj-demo-travel/hajj-form-values';
import type { HajjPageData, HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

const PART_NAMES = ['Gegevens', 'Foto’s', 'Controle'];
const NEXT_LABEL = ['Naar je foto’s', 'Naar controle'];

function PartSteps() {
  const { part, setPart } = useFormController();
  return (
    <ol className="steps h-parts">
      {PART_NAMES.map((name, index) => (
        <li
          key={name}
          className={index < part ? 'steps__item is-done' : 'steps__item'}
          aria-current={index === part ? 'step' : undefined}
        >
          <button
            type="button"
            className="steps__link"
            disabled={index > part}
            onClick={() => setPart(index as HajjFormPart)}
          >
            <span className="steps__mark">
              <span className="steps__num">{index + 1}</span>
              <HajjIcon name="check" className="steps__check" />
            </span>
            <span className="steps__text">
              <span className="steps__label">{name}</span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function PartButtons() {
  const { part, setPart, nextPart } = useFormController();
  if (part === 2) {
    return null;
  }
  return (
    <div className="h-form__nav">
      {part > 0 && (
        <button
          type="button"
          className="btn btn--secondary btn--lg"
          onClick={() => setPart((part - 1) as HajjFormPart)}
        >
          Vorige
        </button>
      )}
      <button type="button" className="btn btn--primary btn--lg" onClick={nextPart}>
        {NEXT_LABEL[part]}
      </button>
    </div>
  );
}

function ClearLine() {
  const { wipe, isAnother } = useFormController();
  const [asks, setAsks] = useState(false);
  const clear = () => {
    setAsks(false);
    void wipe();
  };
  if (!asks) {
    return (
      <p className="h-hint h-clear">
        <button type="button" className="btn-text btn-text--sm" onClick={() => setAsks(true)}>
          Gegevens wissen
        </button>
      </p>
    );
  }
  return (
    <p className="h-hint h-clear">
      <strong>
        {isAnother
          ? 'Wil je alle ingevulde gegevens van deze aanmelding wissen?'
          : 'Wil je alle ingevulde gegevens en de foto’s op dit apparaat wissen?'}
      </strong>{' '}
      <button type="button" className="btn-text btn-text--sm" onClick={clear}>
        Gegevens wissen
      </button>{' '}
      <button type="button" className="btn-text btn-text--sm" onClick={() => setAsks(false)}>
        Annuleren
      </button>
    </p>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <div className="banner" role="alert">
      <HajjIcon name="alert" />
      <div>
        <p>{text}</p>
      </div>
    </div>
  );
}

/** The question about a chosen photo that was not saved (card #861). */
function Question(props: {
  form: HajjFormController;
  website: RefObject<HTMLInputElement | null>;
}) {
  const { question } = props.form;
  if (!question) {
    return null;
  }
  const send = () => question.send(props.website.current?.value ?? '');
  return <UnsavedPhotoDialog onBack={question.back} onSend={send} />;
}

interface RegistrationFormProps {
  data: HajjPageData;
  form: HajjFormController;
  transport: HajjTransport;
  devicePhotos: DevicePhotosController;
  validUntilMinimum: string | null;
}

export function RegistrationForm(props: RegistrationFormProps) {
  const { data, form, transport, devicePhotos, validUntilMinimum } = props;
  const website = useRef<HTMLInputElement>(null);
  const hasStarted = useRef(false);
  const isOther = data.features.other && form.values.who === 'other';
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    form.setWebsite(website.current?.value ?? '');
    void form.submit(website.current?.value ?? '');
  };
  const onInput = () => {
    form.setWebsite(website.current?.value ?? '');
    if (!hasStarted.current) {
      hasStarted.current = true;
      transport.track?.('form_start');
    }
  };
  return (
    <HajjFormProvider value={form}>
      <form
        className={classNames('h-form h-form--a', isOther && 'is-other')}
        id="hajj-form"
        noValidate
        data-at={form.part}
        onSubmit={onSubmit}
        onInput={onInput}
        onBlur={form.leaveField}
      >
        <PartSteps />
        {form.notice && <Notice text={form.notice} />}
        <div hidden>
          <input ref={website} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        </div>
        <DetailsPart data={data} isOther={isOther} />
        <PhotosPart
          data={data}
          isOther={isOther}
          transport={transport}
          devicePhotos={devicePhotos}
          validUntilMinimum={validUntilMinimum}
        />
        <CheckPart data={data} isOther={isOther} />
        <PartButtons />
        <ClearLine />
        <Question form={form} website={website} />
      </form>
    </HajjFormProvider>
  );
}
