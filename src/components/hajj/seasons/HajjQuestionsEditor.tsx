'use client';

import { useTranslations } from 'next-intl';

import { HAJJ_CONTENT_LIMITS } from '@/lib/validations/hajj-season-content.schema';

import { HajjSelectField, HajjTextField } from './HajjFormField';
import HajjListEditor from './HajjListEditor';

import type { HajjSeasonContentInput } from '@/lib/validations/hajj-season-content.schema';

type Question = HajjSeasonContentInput['questions'][number];

// The id is what the answers are stored under: made once, never shown, never changed.
function newQuestionId(): string {
  return `q${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
}

function QuestionFields({
  question,
  update,
  id,
}: {
  question: Question;
  update: (patch: Partial<Question>) => void;
  id: string;
}) {
  const translate = useTranslations('hajj.seasonForm.content.questions');
  return (
    <>
      <HajjTextField
        id={`${id}-label`}
        label={translate('label')}
        value={question.label}
        onChange={(label) => update({ label })}
      />
      <HajjSelectField
        id={`${id}-kind`}
        label={translate('kind')}
        value={question.kind}
        onChange={(kind) => update({ kind: kind === 'yes_no' ? 'yes_no' : 'text' })}
        options={[
          { value: 'text', label: translate('kindText') },
          { value: 'yes_no', label: translate('kindYesNo') },
        ]}
      />
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={question.required}
          onChange={(event) => update({ required: event.target.checked })}
          className="h-4 w-4 accent-yellow-500"
        />
        {translate('required')}
      </label>
    </>
  );
}

export default function HajjQuestionsEditor({
  questions,
  onChange,
}: {
  questions: Question[];
  onChange: (questions: Question[]) => void;
}) {
  const translate = useTranslations('hajj.seasonForm.content.questions');
  return (
    <HajjListEditor
      idPrefix="question"
      items={questions}
      maxItems={HAJJ_CONTENT_LIMITS.questions}
      addLabel={translate('add')}
      itemTitle={(number) => translate('item', { number })}
      createItem={() => ({
        id: newQuestionId(),
        label: '',
        kind: 'text' as const,
        required: false,
      })}
      onChange={onChange}
      renderItem={(question, update, id) => (
        <QuestionFields question={question} update={update} id={id} />
      )}
    />
  );
}
