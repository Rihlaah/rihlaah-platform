'use client';

import { useTranslations } from 'next-intl';

import HajjAddRegistration from '@/components/hajj/registration-add/HajjAddRegistration';
import PageTitle from '@/components/layout/PageTitle';

import HajjExportButton from './HajjExportButton';
import HajjSeasonPicker from './HajjSeasonPicker';

import type {
  HajjDashboardSeason,
  HajjRegistrationListResult,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjListState } from '@/lib/utils/hajj-dashboard-paths';

interface HajjListHeaderProps {
  data: HajjRegistrationListResult;
  state: Required<HajjListState>;
  onSelectSeason: (slug: string) => void;
}

function useSummary({ counts, season }: HajjRegistrationListResult): string | undefined {
  const translate = useTranslations('hajj.dashboard');
  if (!season) {
    return undefined;
  }
  const summary = translate('summary', {
    active: counts.active?.registrations ?? 0,
    total: counts.all?.registrations ?? 0,
    travellers: counts.active?.travellers ?? 0,
  });
  return `${season.name} · ${summary}`;
}

function Actions(props: HajjListHeaderProps & { season: HajjDashboardSeason }) {
  const { data, state, season, onSelectSeason } = props;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <HajjSeasonPicker
        seasons={data.seasons}
        selectedSlug={season.slug}
        onSelect={onSelectSeason}
      />
      <HajjExportButton
        seasonSlug={season.slug}
        search={state.search}
        view={state.view}
        total={data.total}
      />
      <HajjAddRegistration seasonSlug={season.slug} />
    </div>
  );
}

/** Card #764: the title of the list with its season, the export and "add". */
export default function HajjListHeader(props: HajjListHeaderProps) {
  const translate = useTranslations('hajj.dashboard');
  const { season } = props.data;
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <PageTitle className="!mb-0" title={translate('title')} subtitle={useSummary(props.data)} />
      {season && <Actions {...props} season={season} />}
    </div>
  );
}
