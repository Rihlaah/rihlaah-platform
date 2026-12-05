'use client';

import { hajjRegistrationStorageKey } from '@/lib/services/hajj-registration-form/registration-form-state';
import { FIELD_WARNING, LINK_BUTTON } from '@/lib/utils/hajj-registration-ui';
import { useHajjRegistrationForm } from '@/hooks/useHajjRegistrationForm';
import { type HajjWizardController, useHajjWizard, useStepFocus } from '@/hooks/useHajjWizard';

import MainApplicantStep from './MainApplicantStep';
import PartyStep from './PartyStep';
import PersonStep from './PersonStep';
import ReviewStep from './ReviewStep';
import WizardProgress from './WizardProgress';

import type { HajjWizardConfig } from '@/lib/services/hajj-registration-form/wizard-config';
import type { RefObject } from 'react';

const PHOTOS_EXPIRED_NOTICE =
  'Uw ingevulde gegevens staan nog klaar, maar uw foto’s waren verlopen. Voeg ze opnieuw toe bij iedere reiziger.';

interface StepProps {
  controller: HajjWizardController;
  config: HajjWizardConfig;
  headingRef: RefObject<HTMLHeadingElement | null>;
}

function CurrentStep({ controller, config, headingRef }: StepProps) {
  switch (controller.form.step) {
    case 1:
      return <PartyStep controller={controller} config={config} headingRef={headingRef} />;
    case 2:
      return <MainApplicantStep controller={controller} headingRef={headingRef} />;
    case 3:
      return (
        <PersonStep
          key={controller.form.personIndex}
          controller={controller}
          config={config}
          headingRef={headingRef}
        />
      );
    default:
      return <ReviewStep controller={controller} config={config} headingRef={headingRef} />;
  }
}

function Notices({ messages }: { messages: Array<string | null> }) {
  const visible = messages.filter((message): message is string => !!message);
  return visible.map((message) => (
    <p key={message} role="status" className={FIELD_WARNING}>
      {message}
    </p>
  ));
}

/** The four-step Hajj pre-registration. Typed data survives a reload (localStorage). */
export default function HajjRegistrationWizard({ config }: { config: HajjWizardConfig }) {
  const state = useHajjRegistrationForm(
    hajjRegistrationStorageKey(config.orgSlug, config.seasonSlug),
  );
  const controller = useHajjWizard(config, state);
  const headingRef = useStepFocus(state.form);
  if (!state.isRestored) {
    return <p role="status">Het formulier wordt geladen…</p>;
  }
  const clearForm = () => {
    if (window.confirm('Wilt u alle ingevulde gegevens wissen?')) {
      state.clear();
    }
  };
  return (
    <div className="flex flex-col gap-6">
      <WizardProgress step={controller.form.step} />
      <Notices
        messages={[state.photosExpired ? PHOTOS_EXPIRED_NOTICE : null, controller.uploads.notice]}
      />
      <CurrentStep controller={controller} config={config} headingRef={headingRef} />
      <p className="text-sm text-[var(--hajj-muted)]">
        Wat u invult, bewaren wij tot het versturen alleen op dit apparaat.{' '}
        <button type="button" className={LINK_BUTTON} onClick={clearForm}>
          Gegevens wissen
        </button>
      </p>
    </div>
  );
}
