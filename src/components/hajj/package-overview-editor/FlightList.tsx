'use client';

import { useTranslations } from 'next-intl';

import {
  emptyFlightValues,
  type OverviewFlightValues,
} from '@/lib/services/hajj-overview-editor/overview-form-values';
import { errorsBelow } from '@/lib/utils/field-errors';
import { OVERVIEW_MAX_FLIGHTS } from '@/lib/validations/hajj-package-overview.schema';
import HajjListEditor from '@/components/hajj/seasons/HajjListEditor';

import FlightFields from './FlightFields';
import ListSection from './ListSection';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { OverviewCatalog } from '@/hooks/useOverviewCatalog';
import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

interface FlightListProps {
  flights: OverviewFlightValues[];
  catalog: OverviewCatalog;
  roomTypes: HajjRoomType[];
  errors: HajjFieldErrors;
  onChange: (flights: OverviewFlightValues[]) => void;
}

export default function FlightList(props: FlightListProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.flights');
  const { flights, catalog, roomTypes, errors, onChange } = props;
  return (
    <ListSection title={translate('title')} help={translate('help')} errors={errors.flights}>
      <HajjListEditor<OverviewFlightValues>
        idPrefix="overview-flight"
        items={flights}
        maxItems={OVERVIEW_MAX_FLIGHTS}
        addLabel={translate('add')}
        itemTitle={(number) => translate('item', { number })}
        createItem={emptyFlightValues}
        onChange={onChange}
        renderItem={(flight, update, id) => (
          <FlightFields
            id={id}
            flight={flight}
            catalog={catalog}
            roomTypes={roomTypes}
            errors={errorsBelow(errors, `flights.${flights.indexOf(flight)}`)}
            onChange={update}
          />
        )}
      />
    </ListSection>
  );
}
