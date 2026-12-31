'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { clearDevicePhotos } from '@/lib/hajj-photo/device-photo-store';
import { bindField } from '@/lib/services/hajj-registration-form/field-binding';
import { hajjRegistrationStorageKey } from '@/lib/services/hajj-registration-form/registration-form-state';
import { PANEL_CARD, PRIMARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { FIELD_WARNING, LINK_BUTTON } from '@/lib/utils/hajj-registration-ui';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { type HajjRegistrationController, useHajjRegistration } from '@/hooks/useHajjRegistration';
import { useHajjRegistrationForm } from '@/hooks/useHajjRegistrationForm';

import ChoiceField from './ChoiceField';
import CompanionStepper from './CompanionStepper';
import ConsentField from './ConsentField';
import CustomAnswersFields from './CustomAnswersFields';
import ErrorSummary from './ErrorSummary';
import FeatureAnswersFields from './FeatureAnswersFields';
import FormIntro from './FormIntro';
import Honeypot from './Honeypot';
import MainBookerDocuments, { photoKindsOf } from './MainBookerDocuments';
import { UnsavedQuestion, usePhotoSection } from './PhotoSection';
import SubmitFeedback from './SubmitFeedback';
import TextField from './TextField';

import type { Translate } from '@/lib/i18n/translate';
import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

interface FormPartProps {
  controller: HajjRegistrationController;
  config: HajjRegistrationFormConfig;
}

interface NoticesProps {
  controller: HajjRegistrationController;
  photosExpired: boolean;
}

function Notices({ controller, photosExpired }: NoticesProps) {
  const copy = useHajjCopy();
  const { notice } = controller.uploads;
  const messages = [
    photosExpired ? copy('registration.photosExpired') : null,
    notice ? copy(`registration.notices.${notice}`) : null,
  ];
  const visible = messages.filter((message): message is string => !!message);
  return visible.map((message) => (
    <p key={message} role="status" className={FIELD_WARNING}>
      {message}
    </p>
  ));
}

// What the visitor has to read first: the photo notices and the errors of the last send.
function Messages(props: NoticesProps & { onFollow: (path: string) => void }) {
  const { controller } = props;
  return (
    <>
      <Notices controller={controller} photosExpired={props.photosExpired} />
      <ErrorSummary
        errors={controller.errors}
        attempt={controller.failedAttempts}
        onFollow={props.onFollow}
      />
    </>
  );
}

type Bind = (field: Parameters<typeof bindField>[1]) => ReturnType<typeof bindField>;

// The lengths the text fields of celebrityhajj.nl stop at; the other forms have none.
const CELEBRITY_MAX_LENGTHS = { name: 100, email: 254, phone: 20 };
type TextLimits = Partial<typeof CELEBRITY_MAX_LENGTHS>;

function NameFields({ bind, limits }: { bind: Bind; limits: TextLimits }) {
  const copy = useHajjCopy();
  return (
    <>
      <TextField
        {...bind('first_name')}
        label={copy('registration.fields.firstName.label')}
        placeholder={copy('registration.fields.firstName.placeholder')}
        autoComplete="given-name"
        maxLength={limits.name}
        direction="auto"
      />
      <TextField
        {...bind('last_name')}
        label={copy('registration.fields.lastName.label')}
        placeholder={copy('registration.fields.lastName.placeholder')}
        autoComplete="family-name"
        maxLength={limits.name}
        direction="auto"
      />
    </>
  );
}

function ContactFields({ bind, limits }: { bind: Bind; limits: TextLimits }) {
  const copy = useHajjCopy();
  return (
    <>
      <TextField
        {...bind('email')}
        label={copy('registration.fields.email.label')}
        placeholder={copy('registration.fields.email.placeholder')}
        type="email"
        autoComplete="email"
        inputMode="email"
        maxLength={limits.email}
        direction="ltr"
      />
      <TextField
        {...bind('phone')}
        label={copy('registration.fields.phone.label')}
        placeholder={copy('registration.fields.phone.placeholder')}
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        maxLength={limits.phone}
        direction="ltr"
      />
      <TextField
        {...bind('passport_number')}
        label={copy('registration.fields.passportNumber.label')}
        placeholder={copy('registration.fields.passportNumber.placeholder')}
        autoComplete="off"
        autoCapitalize="characters"
        hint={copy('registration.fields.passportNumber.hint')}
        maxLength={30}
        direction="ltr"
      />
    </>
  );
}

// The fields in one white card, as the booking page's "Gegevens Hoofdboeker".
function PersonalFields({ controller, config }: FormPartProps) {
  const copy = useHajjCopy();
  const genders = useTranslations('options.gender');
  const bind: Bind = (field) => bindField(controller, field);
  const { form, errors, setField } = controller;
  const limits: TextLimits = config.isCelebrityStyle ? CELEBRITY_MAX_LENGTHS : {};
  return (
    <div className={`${PANEL_CARD} flex flex-col gap-6`}>
      <NameFields bind={bind} limits={limits} />
      <ChoiceField
        path="gender"
        legend={copy('registration.fields.gender.label')}
        value={form.gender}
        options={[
          { value: 'male', label: genders('male') },
          { value: 'female', label: genders('female') },
        ]}
        error={errors.gender}
        onChange={(value) => setField('gender', value === 'female' ? 'female' : 'male')}
      />
      <ContactFields bind={bind} limits={limits} />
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

// The typed answers: the personal card, the season's extra questions and the organiser's own.
function AnswerFields({ controller, config }: FormPartProps) {
  return (
    <>
      <PersonalFields controller={controller} config={config} />
      <FeatureAnswersFields controller={controller} features={config.features} />
      <CustomAnswersFields controller={controller} questions={config.customQuestions} />
    </>
  );
}

function SendPart({ controller, config }: FormPartProps) {
  const copy = useHajjCopy();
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
        <p className="text-[15px] font-medium">{copy('registration.previewNote')}</p>
      )}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-6">
        <button
          type="submit"
          className={`${PRIMARY_BUTTON} shrink-0 disabled:cursor-not-allowed disabled:opacity-60`}
          disabled={submission.isSubmitting || config.isPreview}
          aria-busy={submission.isSubmitting || undefined}
        >
          {copy(submission.isSubmitting ? 'registration.submitting' : 'registration.submit')}
        </button>
        {photoKindsOf(config).length > 0 && (
          <p className="text-[15px] text-[var(--hajj-muted)]">
            {copy('registration.documents.withoutPhotos')}
          </p>
        )}
      </div>
    </>
  );
}

interface ClearDataLineProps {
  isAnother: boolean;
  onClear: () => void;
}

function ClearDataLine({ isAnother, onClear }: ClearDataLineProps) {
  const copy = useHajjCopy();
  const confirmKey = isAnother
    ? 'registration.another.confirmClear'
    : 'registration.clearData.confirm';
  const confirmAndClear = () => {
    if (window.confirm(copy(confirmKey))) {
      onClear();
    }
  };
  return (
    <p className="text-sm text-[var(--hajj-muted)]">
      <button type="button" className={LINK_BUTTON} onClick={confirmAndClear}>
        {copy('registration.clearData.button')}
      </button>
    </p>
  );
}

/** The controller of the form, with its field messages in the voice of the page. */
function useFormController(
  input: Omit<Parameters<typeof useHajjRegistration>[0], 'translate'>,
): HajjRegistrationController {
  const copy = useHajjCopy();
  const validation: Translate = (key, values) => copy(`validation.${key}`, values);
  return useHajjRegistration({ ...input, translate: validation });
}

interface HajjRegistrationFormProps {
  config: HajjRegistrationFormConfig;
  onRegistered: (registration: DeviceRegistration) => void;
  // "Nog iemand aanmelden": the photos on this device belong to the person registered before.
  isAnother?: boolean;
  // Id of the heading that names the form; the title of guide step 1 without it.
  labelledBy?: string;
}

interface ClearAllInput {
  config: HajjRegistrationFormConfig;
  state: ReturnType<typeof useHajjRegistrationForm>;
  controller: HajjRegistrationController;
  isAnother: boolean;
}

/** "Gegevens wissen": the typed data, its potential and, for the first person, the photos here. */
function clearAll({ config, state, controller, isAnother }: ClearAllInput) {
  state.clear();
  controller.potential?.erase();
  if (!isAnother) {
    void clearDevicePhotos(config);
  }
}

/** The short Hajj pre-registration of the main booker. Typed data survives a reload. */
export default function HajjRegistrationForm({
  config,
  onRegistered,
  isAnother = false,
  labelledBy = 'guide-step-title',
}: HajjRegistrationFormProps) {
  const copy = useHajjCopy();
  const state = useHajjRegistrationForm(
    hajjRegistrationStorageKey(config.orgSlug, config.seasonSlug),
  );
  const [honeypot, setHoneypot] = useState('');
  const controller = useFormController({ config, state, onRegistered, isAnother, honeypot });
  const { block, openFor } = usePhotoSection(controller, state);
  if (!state.isRestored) {
    return <p role="status">{copy('registration.loading')}</p>;
  }
  // The step title ("Aanmelden bij <org>") names the form; it comes right under the step intro.
  return (
    <form
      noValidate
      aria-labelledby={labelledBy}
      onSubmit={(event) => {
        event.preventDefault();
        void controller.submit();
      }}
      onBlur={() => controller.potential?.flush()}
      className="relative flex flex-col gap-8"
    >
      <FormIntro />
      <Messages controller={controller} photosExpired={state.photosExpired} onFollow={openFor} />
      <AnswerFields controller={controller} config={config} />
      <MainBookerDocuments
        controller={controller}
        config={config}
        isAnother={isAnother}
        block={block}
        onStepChange={controller.unsaved.noteStep}
      />
      <Honeypot value={honeypot} onChange={setHoneypot} />
      <SendPart controller={controller} config={config} />
      <ClearDataLine
        isAnother={isAnother}
        onClear={() => clearAll({ config, state, controller, isAnother })}
      />
      <UnsavedQuestion controller={controller} block={block} />
    </form>
  );
}
