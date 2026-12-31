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

type FeatureTranslate = ReturnType<typeof useTranslations>;
type TextOf = (translate: FeatureTranslate) => string;

// Static keys, so the dynamic-keys check and the catalogs stay in step (no `${name}.label`).
const SWITCH_TEXT: Record<HajjFeatureSwitch, { label: TextOf; help: TextOf }> = {
  dates: { label: (text) => text('dates.label'), help: (text) => text('dates.help') },
  other: { label: (text) => text('other.label'), help: (text) => text('other.help') },
  updates: { label: (text) => text('updates.label'), help: (text) => text('updates.help') },
  device: { label: (text) => text('device.label'), help: (text) => text('device.help') },
  team: { label: (text) => text('team.label'), help: (text) => text('team.help') },
  packages: { label: (text) => text('packages.label'), help: (text) => text('packages.help') },
};

// Stored and returned by the API, but the public page does not show them yet.
const NOT_YET_AVAILABLE: HajjFeatureSwitch[] = ['device'];

const QUESTION_TEXT: Record<HajjFeatureQuestion, TextOf> = {
  nusuk: (text) => text('questionList.nusuk'),
  wheelchair: (text) => text('questionList.wheelchair'),
  nationality: (text) => text('questionList.nationality'),
  valid_until: (text) => text('questionList.valid_until'),
  call_me: (text) => text('questionList.call_me'),
};

interface SwitchProps {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

function FeatureSwitch({ id, label, help, checked, disabled, onChange }: SwitchProps) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 accent-yellow-500 disabled:opacity-50"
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

interface SwitchListProps {
  features: HajjSeasonFeatures;
  onSwitch: (name: HajjFeatureSwitch, on: boolean) => void;
}

function SwitchList({ features, onSwitch }: SwitchListProps) {
  const translate = useTranslations('hajj.seasonForm.features');
  return (
    <>
      {HAJJ_FEATURE_SWITCHES.map((name) => (
        <FeatureSwitch
          key={name}
          id={`season-feature-${name}`}
          label={SWITCH_TEXT[name].label(translate)}
          help={
            NOT_YET_AVAILABLE.includes(name)
              ? `${SWITCH_TEXT[name].help(translate)} ${translate('notYet')}`
              : SWITCH_TEXT[name].help(translate)
          }
          checked={features[name]}
          disabled={NOT_YET_AVAILABLE.includes(name)}
          onChange={(on) => onSwitch(name, on)}
        />
      ))}
    </>
  );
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
      <SwitchList features={features} onSwitch={setSwitch} />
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
              {QUESTION_TEXT[name](translate)}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
