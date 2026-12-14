import { useTranslations } from 'next-intl';

import { HajjTextField } from './HajjFormField';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';

export default function HajjSeasonWindowFields({
  values,
  errors,
  onChange,
}: SeasonFieldGroupProps) {
  const translate = useTranslations('hajj.seasonForm');
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <HajjTextField
          id="season-opens"
          label={translate('fields.opens')}
          type="datetime-local"
          value={values.registrationOpensAt}
          onChange={(registrationOpensAt) => onChange({ registrationOpensAt })}
          errors={errors.registrationOpensAt}
        />
        <HajjTextField
          id="season-closes"
          label={translate('fields.closes')}
          type="datetime-local"
          value={values.registrationClosesAt}
          onChange={(registrationClosesAt) => onChange({ registrationClosesAt })}
          errors={errors.registrationClosesAt}
        />
      </div>
      <p className="mt-2 text-sm text-gray-500">{translate('help.window')}</p>
    </div>
  );
}
