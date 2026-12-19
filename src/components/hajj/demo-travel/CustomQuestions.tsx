'use client';

// The organiser's own questions of the season, in the markup of the registration form.

import { FieldError, useFormController } from './FormFields';

import type { HajjCustomQuestionItem } from '@/lib/services/hajj-demo-travel/hajj-page-types';

function TextQuestion({ question }: { question: HajjCustomQuestionItem }) {
  const { values, change } = useFormController();
  const answer = values.custom[question.id];
  return (
    <div className="field-group">
      <label className="field" data-f={`custom_${question.id}`}>
        <span className="field__label">
          {question.label}
          {!question.required && <span className="opt"> (optioneel)</span>}
        </span>
        <input
          className="field__input"
          id={`f-custom_${question.id}`}
          name={`custom_${question.id}`}
          maxLength={500}
          value={typeof answer === 'string' ? answer : ''}
          onChange={(event) =>
            change('custom', { ...values.custom, [question.id]: event.target.value })
          }
        />
      </label>
    </div>
  );
}

const YES_NO: Array<[boolean, string]> = [
  [true, 'Ja'],
  [false, 'Nee'],
];

function YesNoQuestion({ question }: { question: HajjCustomQuestionItem }) {
  const { values, change } = useFormController();
  const answer = values.custom[question.id];
  return (
    <fieldset className="fieldset field-group--wide" data-f={`custom_${question.id}`}>
      <legend className="fieldset__legend">
        {question.label}
        {!question.required && <span className="opt"> (optioneel)</span>}
      </legend>
      <div className="choice-row x-row-2">
        {YES_NO.map(([value, label]) => (
          <label key={label} className="choice choice--row">
            <input
              className="choice__input"
              type="radio"
              name={`custom_${question.id}`}
              checked={answer === value}
              onChange={() => change('custom', { ...values.custom, [question.id]: value })}
            />
            <span className="choice__body">
              <span className="choice__title">{label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CustomQuestions({ questions }: { questions: HajjCustomQuestionItem[] }) {
  const { errors } = useFormController();
  return (
    <section className="h-sec" data-in="1" id="f-custom" data-f="custom">
      <h4 className="h-sec__title">Vragen van de organisatie</h4>
      <div className="form-grid">
        {questions.map((question) =>
          question.kind === 'yes_no' ? (
            <YesNoQuestion key={question.id} question={question} />
          ) : (
            <TextQuestion key={question.id} question={question} />
          ),
        )}
      </div>
      <FieldError id="e-custom" message={errors.custom} />
    </section>
  );
}
