import { REQUIREMENT_OPTIONS } from '@/lib/services/hajj-seasons/hajj-season-form-values';

import { HajjSelectField, HajjTextField } from './HajjFormField';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';

// The public form counts the main booker too: a maximum of 10 leaves 9 co-travellers.
function maxPersonsHelp(maxPersons: string): string {
  const persons = Number(maxPersons);
  const companions = Number.isInteger(persons) && persons >= 1 ? persons - 1 : null;
  const example =
    companions === null
      ? ''
      : ` Bij ${persons} kan men met maximaal ${companions} medereizigers aanmelden.`;
  return `De hoofdboeker telt mee.${example}`;
}

export default function HajjSeasonRulesFields({ values, errors, onChange }: SeasonFieldGroupProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <HajjSelectField
        id="season-passport"
        label="Paspoortkopie"
        value={values.passportCopyRequirement}
        options={REQUIREMENT_OPTIONS}
        onChange={(passportCopyRequirement) => onChange({ passportCopyRequirement })}
        errors={errors.passportCopyRequirement}
      />
      <HajjSelectField
        id="season-photo"
        label="Pasfoto"
        value={values.photoRequirement}
        options={REQUIREMENT_OPTIONS}
        onChange={(photoRequirement) => onChange({ photoRequirement })}
        errors={errors.photoRequirement}
      />
      <HajjTextField
        id="season-max-persons"
        label="Maximaal aantal personen per aanmelding"
        type="number"
        value={values.maxPersons}
        onChange={(maxPersons) => onChange({ maxPersons })}
        errors={errors.maxPersons}
        help={maxPersonsHelp(values.maxPersons)}
      />
    </div>
  );
}
