import { useTranslations } from 'next-intl';

import { HAJJ_SEASON_REQUIREMENTS } from '@/lib/validations/hajj-season.schema';

import { HajjSelectField, HajjTextField } from './HajjFormField';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';
import type { Translate } from '@/lib/i18n/translate';

// The public form counts the main booker too: a maximum of 10 leaves 9 co-travellers.
function maxPersonsHelp(maxPersons: string, translate: Translate): string {
  const persons = Number(maxPersons);
  if (!Number.isInteger(persons) || persons < 1) {
    return translate('maxPersons');
  }
  return translate('maxPersonsExample', { persons, companions: persons - 1 });
}

export default function HajjSeasonRulesFields({ values, errors, onChange }: SeasonFieldGroupProps) {
  const translate = useTranslations('hajj.seasonForm');
  const help = useTranslations('hajj.seasonForm.help');
  const options = HAJJ_SEASON_REQUIREMENTS.map((value) => ({
    value,
    label: translate(`requirements.${value}`),
  }));
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <HajjSelectField
        id="season-passport"
        label={translate('fields.passportCopy')}
        value={values.passportCopyRequirement}
        options={options}
        onChange={(passportCopyRequirement) => onChange({ passportCopyRequirement })}
        errors={errors.passportCopyRequirement}
      />
      <HajjSelectField
        id="season-photo"
        label={translate('fields.photo')}
        value={values.photoRequirement}
        options={options}
        onChange={(photoRequirement) => onChange({ photoRequirement })}
        errors={errors.photoRequirement}
      />
      <HajjTextField
        id="season-max-persons"
        label={translate('fields.maxPersons')}
        type="number"
        value={values.maxPersons}
        onChange={(maxPersons) => onChange({ maxPersons })}
        errors={errors.maxPersons}
        help={maxPersonsHelp(values.maxPersons, help)}
      />
    </div>
  );
}
