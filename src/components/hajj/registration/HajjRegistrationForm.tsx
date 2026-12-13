'use client';

import { useState } from 'react';

import { clearDevicePhotos } from '@/lib/hajj-photo/device-photo-store';
import { bindField } from '@/lib/services/hajj-registration-form/field-binding';
import { hajjRegistrationStorageKey } from '@/lib/services/hajj-registration-form/registration-form-state';
import { PANEL_CARD, PRIMARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { FIELD_WARNING, LINK_BUTTON } from '@/lib/utils/hajj-registration-ui';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';
import { HajjText, useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { type HajjRegistrationController, useHajjRegistration } from '@/hooks/useHajjRegistration';
import { useHajjRegistrationForm } from '@/hooks/useHajjRegistrationForm';

import ChoiceField from './ChoiceField';
import CompanionStepper from './CompanionStepper';
import ConsentField from './ConsentField';
import ErrorSummary from './ErrorSummary';
import FormIntro from './FormIntro';
import Honeypot from './Honeypot';
import MainBookerDocuments from './MainBookerDocuments';
import SubmitFeedback from './SubmitFeedback';
import TextField from './TextField';

import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';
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

function Notices({ messages }: { messages: Array<string | null> }) {
  const visible = messages.filter((message): message is string => !!message);
  return visible.map((message) => (
    <p key={message} role="status" className={FIELD_WARNING}>
      {message}
    </p>
  ));
}

type Bind = (field: Parameters<typeof bindField>[1]) => ReturnType<typeof bindField>;

function NameFields({ bind }: { bind: Bind }) {
  const copy = useHajjCopy();
  return (
    <>
      <TextField
        {...bind('first_name')}
        label="Voornaam"
        placeholder={copy('Voer uw voornaam in', 'Je voornaam')}
        autoComplete="given-name"
      />
      <TextField
        {...bind('last_name')}
        label="Achternaam"
        placeholder={copy('Voer uw achternaam in', 'Je achternaam')}
        autoComplete="family-name"
      />
    </>
  );
}

function ContactFields({ bind }: { bind: Bind }) {
  const copy = useHajjCopy();
  return (
    <>
      <TextField
        {...bind('email')}
        label="E-mailadres"
        placeholder={copy('Voer uw e-mailadres in', 'Je e-mailadres')}
        type="email"
        autoComplete="email"
        inputMode="email"
      />
      <TextField
        {...bind('phone')}
        label="Telefoonnummer"
        placeholder={copy('Voer uw telefoonnummer in', 'Je telefoonnummer')}
        type="tel"
        autoComplete="tel"
        inputMode="tel"
      />
      <TextField
        {...bind('passport_number')}
        label="Paspoortnummer"
        placeholder={copy('Voer uw paspoortnummer in', 'Je paspoortnummer')}
        autoComplete="off"
        autoCapitalize="characters"
        hint={copy('Zoals het in uw paspoort staat.', 'Zoals het in je paspoort staat.')}
        maxLength={30}
      />
    </>
  );
}

// The fields in one white card, as the booking page's "Gegevens Hoofdboeker".
function PersonalFields({ controller, config }: FormPartProps) {
  const bind: Bind = (field) => bindField(controller, field);
  const { form, errors, setField } = controller;
  return (
    <div className={`${PANEL_CARD} flex flex-col gap-6`}>
      <NameFields bind={bind} />
      <ChoiceField
        path="gender"
        legend="Geslacht"
        value={form.gender}
        options={GENDER_OPTIONS}
        error={errors.gender}
        onChange={(value) => setField('gender', value === 'female' ? 'female' : 'male')}
      />
      <ContactFields bind={bind} />
      <CompanionField controller={controller} maximum={maxCompanionsOf(config)} />
    </div>
  );
}

function CompanionField({
  controller,
  maximum,
}: {
  controller: HajjRegistrationController;
  maximum: number;
}) {
  if (maximum <= 0) {
    return null;
  }
  return (
    <CompanionStepper
      value={controller.form.companion_count}
      maximum={maximum}
      error={controller.errors.companion_count}
      onChange={controller.setCompanionCount}
    />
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
  const copy = useHajjCopy();
  const confirmAndClear = () => {
    if (
      window.confirm(
        copy(
          'Wilt u alle ingevulde gegevens en de foto’s op dit apparaat wissen?',
          'Wil je alle ingevulde gegevens en de foto’s op dit apparaat wissen?',
        ),
      )
    ) {
      onClear();
    }
  };
  return (
    <p className="text-sm text-[var(--hajj-muted)]">
      <HajjText
        formal="Wat u invult, bewaren wij tot het versturen alleen op dit apparaat."
        informal="Tot je de aanmelding verstuurt, bewaren we je ingevulde gegevens alleen op dit apparaat."
      />{' '}
      <button type="button" className={LINK_BUTTON} onClick={confirmAndClear}>
        Gegevens wissen
      </button>
    </p>
  );
}

interface HajjRegistrationFormProps {
  config: HajjRegistrationFormConfig;
  onRegistered: (registration: DeviceRegistration) => void;
}

/** The short Hajj pre-registration of the main booker. Typed data survives a reload. */
export default function HajjRegistrationForm({ config, onRegistered }: HajjRegistrationFormProps) {
  const copy = useHajjCopy();
  const state = useHajjRegistrationForm(
    hajjRegistrationStorageKey(config.orgSlug, config.seasonSlug),
  );
  const controller = useHajjRegistration(config, state, onRegistered);
  const [honeypot, setHoneypot] = useState('');
  if (!state.isRestored) {
    return <p role="status">Het formulier wordt geladen…</p>;
  }
  // The step title ("Aanmelden bij <org>") names the form; it comes right under the step intro.
  return (
    <form
      noValidate
      aria-labelledby="guide-step-title"
      onSubmit={(event) => {
        event.preventDefault();
        void controller.submit(honeypot);
      }}
      className="relative flex flex-col gap-8"
    >
      <FormIntro />
      <Notices
        messages={[
          state.photosExpired
            ? copy(
                PHOTOS_EXPIRED_NOTICE,
                'Je ingevulde gegevens staan nog klaar, maar je foto’s zijn verlopen. Voeg ze opnieuw toe.',
              )
            : null,
          controller.uploads.notice,
        ]}
      />
      <ErrorSummary errors={controller.errors} attempt={controller.failedAttempts} />
      <PersonalFields controller={controller} config={config} />
      <MainBookerDocuments controller={controller} config={config} />
      <Honeypot value={honeypot} onChange={setHoneypot} />
      <SendPart controller={controller} config={config} />
      <ClearDataLine
        onClear={() => {
          state.clear();
          void clearDevicePhotos(config);
        }}
      />
    </form>
  );
}
