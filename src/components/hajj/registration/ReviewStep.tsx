'use client';

import { useState } from 'react';

import {
  CARD,
  FIELD_ERROR,
  FIELD_INPUT,
  FIELD_LABEL,
  hajjErrorId,
  hajjFieldId,
  STEP_HEADING,
} from '@/lib/utils/hajj-registration-ui';
import { HAJJ_REMARKS_MAX_LENGTH } from '@/lib/validations/hajj-registration.schema';

import ErrorSummary from './ErrorSummary';
import ReviewSummary from './ReviewSummary';
import SubmitFeedback from './SubmitFeedback';
import WizardActions from './WizardActions';

import type { HajjWizardController } from '@/hooks/useHajjWizard';
import type { HajjWizardConfig } from '@/lib/services/hajj-registration-form/wizard-config';
import type { RefObject } from 'react';

interface ReviewStepProps {
  controller: HajjWizardController;
  config: HajjWizardConfig;
  headingRef?: RefObject<HTMLHeadingElement | null>;
}

// Never filled in by people: hidden from sight, from the keyboard and from screen readers.
function Honeypot({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
      <label htmlFor="hajj-website">Website</label>
      <input
        id="hajj-website"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function RemarksField({ controller }: { controller: HajjWizardController }) {
  const { form, errors, setField } = controller;
  return (
    <div>
      <label htmlFor={hajjFieldId('remarks')} className={FIELD_LABEL}>
        Opmerkingen <span className="font-normal text-[var(--hajj-muted)]">(optioneel)</span>
      </label>
      <textarea
        id={hajjFieldId('remarks')}
        rows={4}
        maxLength={HAJJ_REMARKS_MAX_LENGTH}
        value={form.remarks}
        onChange={(event) => setField('remarks', event.target.value)}
        aria-invalid={errors.remarks ? true : undefined}
        className={`${FIELD_INPUT} min-h-28`}
      />
      {errors.remarks && (
        <p id={hajjErrorId('remarks')} className={FIELD_ERROR}>
          {errors.remarks}
        </p>
      )}
    </div>
  );
}

function ConsentField({ controller, config }: ReviewStepProps) {
  const { form, errors, setField } = controller;
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-[15px] text-[var(--hajj-ink)]">
        <input
          id={hajjFieldId('consent')}
          type="checkbox"
          checked={form.consent}
          onChange={(event) => setField('consent', event.target.checked)}
          aria-invalid={errors.consent ? true : undefined}
          aria-describedby={errors.consent ? hajjErrorId('consent') : undefined}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--hajj-ink)]"
        />
        <span>
          Ik geef {config.organizationName} toestemming om deze gegevens en documenten te gebruiken
          voor de aanmelding voor de hadj. Lees het{' '}
          <a
            href={config.privacyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            privacybeleid
          </a>
          .
        </span>
      </label>
      {errors.consent && (
        <p id={hajjErrorId('consent')} className={FIELD_ERROR}>
          {errors.consent}
        </p>
      )}
    </div>
  );
}

export default function ReviewStep({ controller, config, headingRef }: ReviewStepProps) {
  const [honeypot, setHoneypot] = useState('');
  const { submission } = controller;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void controller.submit(honeypot);
      }}
      className="relative flex flex-col gap-6"
    >
      <h2 ref={headingRef} tabIndex={-1} className={STEP_HEADING}>
        Controleren en versturen
      </h2>
      <p className="text-base leading-relaxed">
        Kijk alles nog één keer na. Klopt er iets niet? Kies dan Wijzigen.
      </p>
      <ErrorSummary errors={controller.errors} />
      <ReviewSummary controller={controller} config={config} />
      <div className={`${CARD} flex flex-col gap-5`}>
        <RemarksField controller={controller} />
        <ConsentField controller={controller} config={config} />
        <Honeypot value={honeypot} onChange={setHoneypot} />
      </div>
      <SubmitFeedback error={submission.error} config={config} />
      {config.isPreview && (
        <p className="text-[15px] font-medium">
          Dit is een voorbeeld: versturen kan pas als het seizoen is gepubliceerd.
        </p>
      )}
      <WizardActions
        onBack={controller.goBack}
        nextLabel="Aanmelding versturen"
        isBusy={submission.isSubmitting}
        disabled={config.isPreview}
      />
    </form>
  );
}
