import { useTranslations } from 'next-intl';

import { GOLD_CHECKBOX, PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { hajjFieldId } from '@/lib/utils/hajj-registration-ui';

import ChoiceField from './ChoiceField';
import TextField from './TextField';

import type { HajjRegistrationController } from '@/hooks/useHajjRegistration';
import type { HajjFormAnswers } from '@/lib/services/hajj-registration-form/registration-form-answers';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';

// Card #763: the fields of the optional season features, in a card of their own under the personal
// fields. Nothing renders for a season with every feature off.

interface FeatureAnswersFieldsProps {
  controller: HajjRegistrationController;
  features: HajjSeasonFeatures;
}

type Translate = ReturnType<typeof useTranslations>;

function useBoundText(controller: HajjRegistrationController) {
  const { form, errors, setAnswer } = controller;
  return (
    key:
      | 'contact_relation'
      | 'contact_first_name'
      | 'contact_last_name'
      | 'nationality'
      | 'passport_expiry_date',
  ) => ({
    path: key,
    value: form.answers[key],
    error: errors[key],
    onChange: (next: string) => setAnswer(key, next),
  });
}

function ForSomeoneElse({ controller }: { controller: HajjRegistrationController }) {
  const translate = useTranslations('hajj.public.registration.extras');
  const bind = useBoundText(controller);
  const { form, errors, setAnswer } = controller;
  return (
    <>
      <ChoiceField
        path="registered_for"
        legend={translate('registeredFor')}
        value={form.answers.registered_for}
        options={[
          { value: 'self', label: translate('self') },
          { value: 'other', label: translate('other') },
        ]}
        error={errors.registered_for}
        onChange={(value) => setAnswer('registered_for', value === 'other' ? 'other' : 'self')}
      />
      {form.answers.registered_for === 'other' && (
        <>
          <p className="text-[15px]">{translate('contactNote')}</p>
          <TextField
            {...bind('contact_first_name')}
            label={translate('contactFirst')}
            autoComplete="given-name"
            direction="auto"
          />
          <TextField
            {...bind('contact_last_name')}
            label={translate('contactLast')}
            autoComplete="family-name"
            direction="auto"
          />
          <TextField
            {...bind('contact_relation')}
            label={translate('relation')}
            hint={translate('relationHint')}
            autoComplete="off"
            direction="auto"
          />
        </>
      )}
    </>
  );
}

function nusukOptions(translate: Translate) {
  return [
    { value: 'no', label: translate('nusukNo') },
    { value: 'yes', label: translate('nusukYes') },
    { value: 'busy', label: translate('nusukBusy') },
  ];
}

function wheelchairOptions(translate: Translate) {
  return [
    { value: 'no', label: translate('wheelchairNo') },
    { value: 'far', label: translate('wheelchairFar') },
    { value: 'always', label: translate('wheelchairAlways') },
  ];
}

function ChoiceQuestions({ controller, features }: FeatureAnswersFieldsProps) {
  const translate = useTranslations('hajj.public.registration.extras');
  const { form, errors, setAnswer } = controller;
  const asked = (question: string) => features.questions.some((name) => name === question);
  return (
    <>
      {asked('nusuk') && (
        <ChoiceField
          path="nusuk_status"
          legend={translate('nusuk')}
          value={form.answers.nusuk_status}
          options={nusukOptions(translate)}
          error={errors.nusuk_status}
          onChange={(value) => setAnswer('nusuk_status', value as HajjFormAnswers['nusuk_status'])}
        />
      )}
      {asked('wheelchair') && (
        <ChoiceField
          path="wheelchair"
          legend={translate('wheelchair')}
          value={form.answers.wheelchair}
          options={wheelchairOptions(translate)}
          error={errors.wheelchair}
          onChange={(value) => setAnswer('wheelchair', value as HajjFormAnswers['wheelchair'])}
        />
      )}
    </>
  );
}

function PassportQuestions({ controller, features }: FeatureAnswersFieldsProps) {
  const translate = useTranslations('hajj.public.registration.extras');
  const bind = useBoundText(controller);
  const asked = (question: string) => features.questions.some((name) => name === question);
  return (
    <>
      {asked('nationality') && (
        <TextField
          {...bind('nationality')}
          label={translate('nationality')}
          autoComplete="country"
          autoCapitalize="characters"
          maxLength={2}
          direction="ltr"
        />
      )}
      {asked('valid_until') && (
        <TextField
          {...bind('passport_expiry_date')}
          label={translate('validUntil')}
          placeholder="2030-12-31"
          autoComplete="off"
          direction="ltr"
        />
      )}
      {asked('call_me') && (
        <AnswerCheckbox
          controller={controller}
          answer="call_me"
          label={translate('callMe')}
          hint={translate('callMeHint')}
        />
      )}
    </>
  );
}

interface AnswerCheckboxProps {
  controller: HajjRegistrationController;
  answer: 'call_me' | 'news_mail' | 'news_wa';
  label: string;
  hint?: string;
}

function AnswerCheckbox({ controller, answer, label, hint }: AnswerCheckboxProps) {
  const id = hajjFieldId(answer);
  return (
    <label htmlFor={id} className="flex items-start gap-3 text-[16px]">
      <input
        id={id}
        type="checkbox"
        checked={controller.form.answers[answer]}
        onChange={(event) => controller.setAnswer(answer, event.target.checked)}
        className={GOLD_CHECKBOX}
      />
      <span>
        {label}
        {hint && <span className="block text-sm">{hint}</span>}
      </span>
    </label>
  );
}

function PriceUpdates({ controller }: { controller: HajjRegistrationController }) {
  const translate = useTranslations('hajj.public.registration.extras');
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">{translate('updatesTitle')}</legend>
      <AnswerCheckbox controller={controller} answer="news_mail" label={translate('newsMail')} />
      <AnswerCheckbox controller={controller} answer="news_wa" label={translate('newsWa')} />
    </fieldset>
  );
}

export default function FeatureAnswersFields({ controller, features }: FeatureAnswersFieldsProps) {
  if (!features.other && !features.updates && features.questions.length === 0) {
    return null;
  }
  return (
    <div className={`${PANEL_CARD} flex flex-col gap-6`}>
      {features.other && <ForSomeoneElse controller={controller} />}
      <ChoiceQuestions controller={controller} features={features} />
      <PassportQuestions controller={controller} features={features} />
      {features.updates && <PriceUpdates controller={controller} />}
    </div>
  );
}
