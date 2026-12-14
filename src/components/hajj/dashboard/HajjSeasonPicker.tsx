'use client';

import { useTranslations } from 'next-intl';

import type { HajjDashboardSeason } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjSeasonPickerProps {
  seasons: HajjDashboardSeason[];
  selectedSlug: string;
  onSelect: (slug: string) => void;
}

/** With one season its name is plain text; with more, a select to switch. */
export default function HajjSeasonPicker({
  seasons,
  selectedSlug,
  onSelect,
}: HajjSeasonPickerProps) {
  const translate = useTranslations('hajj.dashboard');
  if (seasons.length <= 1) {
    return <p className="text-lg font-medium text-gray-900">{seasons[0]?.name}</p>;
  }
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="hajj-season" className="text-sm font-medium text-gray-700">
        {translate('season')}
      </label>
      <select
        id="hajj-season"
        value={selectedSlug}
        onChange={(event) => onSelect(event.target.value)}
        className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        {seasons.map((season) => (
          <option key={season.id} value={season.slug}>
            {season.name}
          </option>
        ))}
      </select>
    </div>
  );
}
