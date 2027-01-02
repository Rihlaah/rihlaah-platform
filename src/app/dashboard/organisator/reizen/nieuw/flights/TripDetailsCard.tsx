import { useTranslations } from 'next-intl';

import TripTypeField from '@/components/hajj/trips/TripTypeField';

import { withTripType } from '../domain/stays';
import { guideNameOf, useOrganizationGuides } from '../hooks/use-organization-guides';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';
import { FIELD } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';

import type { TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from '../hooks/use-trip-wizard';

interface TripDetailsCardProps {
  trip: TripCreationData;
  update: UpdateTrip;
  organizationId: string;
}

/** The proposed name, the trip type and the lead begeleider. */
export function TripDetailsCard({ trip, update, organizationId }: TripDetailsCardProps) {
  const translateName = useTranslations('trips.create.tripName');
  const translateGuide = useTranslations('trips.create.guide');
  const guides = useOrganizationGuides(organizationId);
  const guideOptions = [
    { value: '', label: translateGuide('later') },
    ...guides.map((guide) => ({ value: guide.id, label: guideNameOf(guide) })),
  ];
  const rename = (name: string) =>
    update((data) => ({ ...data, trip_name: name, trip_name_edited: true }));
  // An emptied name takes the proposal over again.
  const finishName = () =>
    update((data) => (data.trip_name.trim() ? data : { ...data, trip_name_edited: false }));

  return (
    <WizardCard>
      <Field label={translateName('label')} help={translateName('help')}>
        {(ids) => (
          <input
            {...ids}
            type="text"
            value={trip.trip_name}
            onChange={(event) => rename(event.target.value)}
            onBlur={finishName}
            className={FIELD}
          />
        )}
      </Field>
      <div className="mt-5 grid items-start gap-6 md:grid-cols-2">
        <TripTypeField
          value={trip.trip_type}
          onChange={(type) => update((data) => withTripType(data, type))}
        />
        <SelectField
          label={translateGuide('label')}
          help={translateGuide('help')}
          value={trip.lead_guide_id}
          options={guideOptions}
          onChange={(guideId) => update((data) => ({ ...data, lead_guide_id: guideId }))}
          isPersonal
        />
      </div>
    </WizardCard>
  );
}
