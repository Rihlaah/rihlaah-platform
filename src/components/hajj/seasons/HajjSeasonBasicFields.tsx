import { useTranslations } from 'next-intl';

import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';

import { HajjTextField } from './HajjFormField';

import type { HajjFieldErrors } from './HajjFormField';
import type { HajjSeasonFormValues } from '@/lib/services/hajj-seasons/hajj-season-types';

export interface SeasonFieldGroupProps {
  values: HajjSeasonFormValues;
  errors: HajjFieldErrors;
  onChange: (patch: Partial<HajjSeasonFormValues>) => void;
}

// The name as the public page shows it (Dutch month name): a preview, not translated.
function PublicName({ values }: { values: HajjSeasonFormValues }) {
  const translate = useTranslations('hajj.seasonForm.help');
  if (values.label.trim() === '') {
    return null;
  }
  const name = seasonDisplayLabel(values.label.trim(), values.expectedStartDate || null);
  return translate.rich('publicName', {
    name,
    strong: (chunks) => <strong>{chunks}</strong>,
  });
}

export default function HajjSeasonBasicFields({ values, errors, onChange }: SeasonFieldGroupProps) {
  const translate = useTranslations('hajj.seasonForm.fields');
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <HajjTextField
          id="season-label"
          label={translate('label')}
          value={values.label}
          onChange={(label) => onChange({ label })}
          errors={errors.label}
          help={<PublicName values={values} />}
        />
      </div>
      <HajjTextField
        id="season-hijri-year"
        label={translate('hijriYear')}
        type="number"
        value={values.hijriYear}
        onChange={(hijriYear) => onChange({ hijriYear })}
        errors={errors.hijriYear}
      />
      <div />
      <HajjTextField
        id="season-start"
        label={translate('expectedStart')}
        type="date"
        value={values.expectedStartDate}
        onChange={(expectedStartDate) => onChange({ expectedStartDate })}
        errors={errors.expectedStartDate}
      />
      <HajjTextField
        id="season-end"
        label={translate('expectedEnd')}
        type="date"
        value={values.expectedEndDate}
        onChange={(expectedEndDate) => onChange({ expectedEndDate })}
        errors={errors.expectedEndDate}
      />
    </div>
  );
}
