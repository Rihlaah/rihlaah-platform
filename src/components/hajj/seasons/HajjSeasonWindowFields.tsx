import { HajjTextField } from './HajjFormField';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';

export default function HajjSeasonWindowFields({
  values,
  errors,
  onChange,
}: SeasonFieldGroupProps) {
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <HajjTextField
          id="season-opens"
          label="Aanmelding opent op"
          type="datetime-local"
          value={values.registrationOpensAt}
          onChange={(registrationOpensAt) => onChange({ registrationOpensAt })}
          errors={errors.registrationOpensAt}
        />
        <HajjTextField
          id="season-closes"
          label="Aanmelding sluit op"
          type="datetime-local"
          value={values.registrationClosesAt}
          onChange={(registrationClosesAt) => onChange({ registrationClosesAt })}
          errors={errors.registrationClosesAt}
        />
      </div>
      <p className="mt-2 text-sm text-gray-500">
        Tijden in Nederlandse tijd. Leeg betekent geen limiet: zonder openingsdatum kan men direct
        aanmelden, zonder sluitingsdatum blijft de aanmelding open.
      </p>
    </div>
  );
}
