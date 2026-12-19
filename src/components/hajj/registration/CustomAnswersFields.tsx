import { useTranslations } from 'next-intl';

import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';

import ChoiceField from './ChoiceField';
import TextField from './TextField';

import type { HajjRegistrationController } from '@/hooks/useHajjRegistration';
import type { HajjCustomQuestion } from '@/lib/types/hajj';

// The questions the organiser added to this season, in a card of their own. Nothing renders
// without questions. The answers go into the registration under `custom_answers`.

interface CustomAnswersFieldsProps {
  controller: HajjRegistrationController;
  questions: HajjCustomQuestion[];
}

function yesNoValue(answer: string | boolean | undefined): string {
  if (typeof answer !== 'boolean') {
    return '';
  }
  return answer ? 'yes' : 'no';
}

function Question({
  controller,
  question,
}: {
  controller: HajjRegistrationController;
  question: HajjCustomQuestion;
}) {
  const translate = useTranslations('hajj.public.registration.extras');
  const { form, errors, setAnswer } = controller;
  const path = `custom_answers.${question.id}`;
  const answer = form.answers.custom[question.id];
  const label = question.required ? question.label : `${question.label} (${translate('optional')})`;
  const give = (next: string | boolean) =>
    setAnswer('custom', { ...form.answers.custom, [question.id]: next });
  if (question.kind === 'yes_no') {
    return (
      <ChoiceField
        path={path}
        legend={label}
        value={yesNoValue(answer)}
        options={[
          { value: 'yes', label: translate('yes') },
          { value: 'no', label: translate('no') },
        ]}
        error={errors[path]}
        onChange={(value) => give(value === 'yes')}
      />
    );
  }
  return (
    <TextField
      path={path}
      label={label}
      value={typeof answer === 'string' ? answer : ''}
      error={errors[path]}
      maxLength={500}
      autoComplete="off"
      direction="auto"
      onChange={give}
    />
  );
}

export default function CustomAnswersFields({ controller, questions }: CustomAnswersFieldsProps) {
  if (questions.length === 0) {
    return null;
  }
  return (
    <div className={`${PANEL_CARD} flex flex-col gap-6`}>
      {questions.map((question) => (
        <Question key={question.id} controller={controller} question={question} />
      ))}
    </div>
  );
}
