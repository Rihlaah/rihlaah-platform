'use client';

import { useState } from 'react';

import { bindField } from '@/lib/services/hajj-registration-form/field-binding';
import { hajjRegistrationStorageKey } from '@/lib/services/hajj-registration-form/registration-form-state';
import { PRIMARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING, GRID_TWO, LINK_BUTTON } from '@/lib/utils/hajj-registration-ui';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';
import { type HajjRegistrationController, useHajjRegistration } from '@/hooks/useHajjRegistration';
import { useHajjRegistrationForm } from '@/hooks/useHajjRegistrationForm';

import ChoiceField from './ChoiceField';
import CompanionStepper from './CompanionStepper';
import ConsentField from './ConsentField';
import ErrorSummary from './ErrorSummary';
import Honeypot from './Honeypot';
import MainBookerDocuments from './MainBookerDocuments';
import SubmitFeedback from './SubmitFeedback';
import TextField from './TextField';

import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

const PHOTOS_EXPIRED_NOTICE =
  'Uw ingevulde gegevens staan nog klaar, maar uw foto’s waren verlopen. Voeg ze opnieuw toe.';
const GENDER_OPTIONS = [
  { value: 'male', label: 'Man' },
  { value: 'female', label: 'Vrouw' },
];

interface FormPartProps {
  controller: HajjRegistrationController;
  config: HajjRegistrationFormConfig;
}

function FormHeading() {
  return (
    <div>
      <h4
        id="hajj-registration-title"
        className={`text-[22px] leading-tight ${HEADING_WEIGHT} text-[var(--hajj-ink)] md:text-[26px]`}
      >
        Uw aanmelding
      </h4>
      <p className="mt-2 text-[15px]">
        Vul uw naam in zoals in uw paspoort. Alle vragen zijn verplicht, tenzij er optioneel staat.
      </p>
    </div>
  );
}

function Notices({ messages }: { messages: Array<string | null> }) {
  const visible = messages.filter((message): message is string => !!message);
  return visible.map((message) => (
    <p key={message} role="status" className={FIELD_WARNING}>
      {message}
    </p>
  ));
}

function PersonalFields({ controller }: { controller: HajjRegistrationController }) {
  const bind = (field: Parameters<typeof bindField>[1]) => bindField(controller, field);
  const { form, errors, setField } = controller;
  return (
    <>
      <div className={GRID_TWO}>
        <TextField {...bind('first_name')} label="Voornaam" autoComplete="given-name" />
        <TextField {...bind('last_name')} label="Achternaam" autoComplete="family-name" />
      </div>
      <ChoiceField
        path="gender"
        legend="Geslacht"
        value={form.gender}
        options={GENDER_OPTIONS}
        error={errors.gender}
        onChange={(value) => setField('gender', value === 'female' ? 'female' : 'male')}
      />
      <div className={GRID_TWO}>
        <TextField
          {...bind('email')}
          label="E-mailadres"
          type="email"
          autoComplete="email"
          inputMode="email"
          hint="Hier sturen wij de bevestiging naartoe."
        />
        <TextField
          {...bind('phone')}
          label="Telefoonnummer"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
        />
      </div>
      <TextField
        {...bind('passport_number')}
        label="Paspoortnummer"
        autoComplete="off"
        autoCapitalize="characters"
        hint="Zoals het in uw paspoort staat."
        maxLength={30}
      />
    </>
  );
}

function SendPart({ controller, config }: FormPartProps) {
  const { form, errors, setField, submission } = controller;
  return (
    <>
      <ConsentField
        checked={form.consent}
        error={errors.consent}
        organizationName={config.organizationName}
        privacyUrl={config.privacyUrl}
        onChange={(checked) => setField('consent', checked)}
      />
      <SubmitFeedback error={submission.error} config={config} />
      {config.isPreview && (
        <p className="text-[15px] font-medium">
          Dit is een voorbeeld: versturen kan pas als het seizoen is gepubliceerd.
        </p>
      )}
      <button
        type="submit"
        className={`${PRIMARY_BUTTON} self-start disabled:cursor-not-allowed disabled:opacity-60`}
        disabled={submission.isSubmitting || config.isPreview}
        aria-busy={submission.isSubmitting || undefined}
      >
        {submission.isSubmitting ? 'Bezig met versturen…' : 'Aanmelding versturen'}
      </button>
    </>
  );
}

function ClearDataLine({ onClear }: { onClear: () => void }) {
  const confirmAndClear = () => {
    if (window.confirm('Wilt u alle ingevulde gegevens wissen?')) {
      onClear();
    }
  };
  return (
    <p className="text-sm text-[var(--hajj-muted)]">
      Wat u invult, bewaren wij tot het versturen alleen op dit apparaat.{' '}
      <button type="button" className={LINK_BUTTON} onClick={confirmAndClear}>
        Gegevens wissen
      </button>
    </p>
  );
}

interface HajjRegistrationFormProps {
  config: HajjRegistrationFormConfig;
  onRegistered: (registrationNumber: string) => void;
}

/** The short Hajj pre-registration of the main booker. Typed data survives a reload. */
export default function HajjRegistrationForm({ config, onRegistered }: HajjRegistrationFormProps) {
  const state = useHajjRegistrationForm(
    hajjRegistrationStorageKey(config.orgSlug, config.seasonSlug),
  );
  const controller = useHajjRegistration(config, state, onRegistered);
  const [honeypot, setHoneypot] = useState('');
  if (!state.isRestored) {
    return <p role="status">Het formulier wordt geladen…</p>;
  }
  const maximum = maxCompanionsOf(config);
  return (
    <form
      noValidate
      aria-labelledby="hajj-registration-title"
      onSubmit={(event) => {
        event.preventDefault();
        void controller.submit(honeypot);
      }}
      className="relative flex flex-col gap-6 border-t border-[var(--hajj-line)] pt-6"
    >
      <FormHeading />
      <Notices
        messages={[state.photosExpired ? PHOTOS_EXPIRED_NOTICE : null, controller.uploads.notice]}
      />
      <ErrorSummary errors={controller.errors} attempt={controller.failedAttempts} />
      <PersonalFields controller={controller} />
      {maximum > 0 && (
        <CompanionStepper
          value={controller.form.companion_count}
          maximum={maximum}
          error={controller.errors.companion_count}
          onChange={controller.setCompanionCount}
        />
      )}
      <MainBookerDocuments controller={controller} config={config} />
      <Honeypot value={honeypot} onChange={setHoneypot} />
      <SendPart controller={controller} config={config} />
      <ClearDataLine onClear={state.clear} />
    </form>
  );
}
