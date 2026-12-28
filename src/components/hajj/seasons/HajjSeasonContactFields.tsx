import { useTranslations } from 'next-intl';

import { HajjTextField } from './HajjFormField';
import HajjPartnerNamesField from './HajjPartnerNamesField';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';

export default function HajjSeasonContactFields({
  values,
  errors,
  onChange,
}: SeasonFieldGroupProps) {
  const translate = useTranslations('hajj.seasonForm');
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <HajjTextField
        id="season-whatsapp"
        label={translate('fields.whatsapp')}
        type="tel"
        value={values.whatsappNumber}
        onChange={(whatsappNumber) => onChange({ whatsappNumber })}
        errors={errors.whatsappNumber}
        help={translate('help.whatsapp')}
      />
      <HajjTextField
        id="season-community"
        label={translate('fields.community')}
        type="url"
        value={values.communityUrl}
        onChange={(communityUrl) => onChange({ communityUrl })}
        errors={errors.communityUrl}
        help={translate('help.community')}
      />
      <HajjTextField
        id="season-privacy"
        label={translate('fields.privacy')}
        type="url"
        value={values.privacyUrl}
        onChange={(privacyUrl) => onChange({ privacyUrl })}
        errors={errors.privacyUrl}
        help={translate('help.privacy')}
      />
      <HajjPartnerNamesField
        names={values.saudiPartnerNames}
        errors={errors.saudiPartnerNames}
        onChange={(saudiPartnerNames) => onChange({ saudiPartnerNames })}
      />
    </div>
  );
}
