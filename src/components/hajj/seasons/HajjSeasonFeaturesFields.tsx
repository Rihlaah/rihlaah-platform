import { useTranslations } from 'next-intl';

import {
  HAJJ_FEATURE_QUESTIONS,
  HAJJ_FEATURE_SWITCHES,
  type HajjFeatureQuestion,
  type HajjFeatureSwitch,
  type HajjSeasonFeatures,
} from '@/lib/types/hajj-season-features';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';

// Card #763: the optional features of a season, one switch each. All off = the original page.

interface SwitchProps {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function FeatureSwitch({ id, label, help, checked, onChange }: SwitchProps) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 accent-yellow-500"
      />
      <label htmlFor={id} className="flex flex-col">
        <span className="text-sm font-medium text-gray-900">{label}</span>
        <span className="text-sm text-gray-500">{help}</span>
      </label>
    </div>
  );
}

function toggled<T>(list: readonly T[], item: T, on: boolean): T[] {
  return on ? [...list, item] : list.filter((existing) => existing !== item);
}

export default function HajjSeasonFeaturesFields({ values, onChange }: SeasonFieldGroupProps) {
  const translate = useTranslations('hajj.seasonForm.features');
  const features = values.features;
  const change = (patch: Partial<HajjSeasonFeatures>) =>
    onChange({ features: { ...features, ...patch } });
  const setSwitch = (name: HajjFeatureSwitch, on: boolean) => change({ [name]: on });
  const setQuestion = (name: HajjFeatureQuestion, on: boolean) =>
    change({
      questions: HAJJ_FEATURE_QUESTIONS.filter((question) =>
        toggled(features.questions, name, on).includes(question),
      ),
    });
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-gray-600">{translate('intro')}</p>
      {HAJJ_FEATURE_SWITCHES.map((name) => (
        <FeatureSwitch
          key={name}
          id={`season-feature-${name}`}
          label={translate(`${name}.label`)}
          help={translate(`${name}.help`)}
          checked={features[name]}
          onChange={(on) => setSwitch(name, on)}
        />
      ))}
      <FeatureSwitch
        id="season-feature-questions"
        label={translate('questions.label')}
        help={translate('questions.help')}
        checked={features.questions.length > 0}
        onChange={(on) => change({ questions: on ? [...HAJJ_FEATURE_QUESTIONS] : [] })}
      />
      {features.questions.length > 0 && (
        <fieldset className="ms-7 flex flex-col gap-2">
          {HAJJ_FEATURE_QUESTIONS.map((name) => (
            <label key={name} className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="checkbox"
                checked={features.questions.includes(name)}
                onChange={(event) => setQuestion(name, event.target.checked)}
                className="h-4 w-4 accent-yellow-500"
              />
              {translate(`questionList.${name}`)}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
