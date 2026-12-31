'use client';

import { useTranslations } from 'next-intl';

import {
  emptyStayValues,
  type OverviewStayValues,
} from '@/lib/services/hajj-overview-editor/overview-form-values';
import { errorsBelow } from '@/lib/utils/field-errors';
import { OVERVIEW_MAX_STAYS } from '@/lib/validations/hajj-package-overview.schema';
import HajjListEditor from '@/components/hajj/seasons/HajjListEditor';

import ListSection from './ListSection';
import StayFields from './StayFields';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { OverviewCatalog } from '@/hooks/useOverviewCatalog';

interface StayListProps {
  stays: OverviewStayValues[];
  catalog: OverviewCatalog;
  errors: HajjFieldErrors;
  onChange: (stays: OverviewStayValues[]) => void;
}

export default function StayList({ stays, catalog, errors, onChange }: StayListProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.stays');
  return (
    <ListSection title={translate('title')} help={translate('help')} errors={errors.stays}>
      <HajjListEditor<OverviewStayValues>
        idPrefix="overview-stay"
        items={stays}
        maxItems={OVERVIEW_MAX_STAYS}
        addLabel={translate('add')}
        itemTitle={(number) => translate('item', { number })}
        createItem={emptyStayValues}
        onChange={onChange}
        renderItem={(stay, update, id) => (
          <StayFields
            id={id}
            stay={stay}
            catalog={catalog}
            errors={errorsBelow(errors, `stays.${stays.indexOf(stay)}`)}
            onChange={update}
          />
        )}
      />
    </ListSection>
  );
}
