import { HajjTextField } from './HajjFormField';
import HajjPartnerNamesField from './HajjPartnerNamesField';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';

const EMPTY_HIDES_HELP = 'Leeg laten verbergt dit onderdeel op de pagina.';

export default function HajjSeasonContactFields({
  values,
  errors,
  onChange,
}: SeasonFieldGroupProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <HajjTextField
        id="season-whatsapp"
        label="WhatsApp-nummer"
        type="tel"
        value={values.whatsappNumber}
        onChange={(whatsappNumber) => onChange({ whatsappNumber })}
        errors={errors.whatsappNumber}
        help="Met landcode, bijvoorbeeld +31612345678. Leeg laten verbergt de WhatsApp-knop."
      />
      <HajjTextField
        id="season-community"
        label="WhatsApp-communitylink"
        type="url"
        value={values.communityUrl}
        onChange={(communityUrl) => onChange({ communityUrl })}
        errors={errors.communityUrl}
        help={`Begint met https://. ${EMPTY_HIDES_HELP}`}
      />
      <HajjTextField
        id="season-privacy"
        label="Privacy-URL"
        type="url"
        value={values.privacyUrl}
        onChange={(privacyUrl) => onChange({ privacyUrl })}
        errors={errors.privacyUrl}
        help="Begint met https://. Leeg laten gebruikt de privacyverklaring van Rihlaah."
      />
      <HajjPartnerNamesField
        names={values.saudiPartnerNames}
        errors={errors.saudiPartnerNames}
        onChange={(saudiPartnerNames) => onChange({ saudiPartnerNames })}
      />
    </div>
  );
}
