import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { HAJJ_SEASONS_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';

// Card #687: what the analytics page shows instead of the blocks: loading, failing, nothing yet.

export const ANALYTICS_PAGE_CLASS = 'mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8';

export function AnalyticsLoading() {
  const translate = useTranslations('hajj');
  return (
    <div role="status" aria-label={translate('loading')} className="animate-pulse space-y-6">
      <div className="h-8 w-1/4 rounded bg-gray-200" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((tile) => (
          <div key={tile} className="h-28 rounded-xl bg-gray-100" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-gray-100" />
    </div>
  );
}

export function AnalyticsError({ onRetry }: { onRetry: () => void }) {
  const translate = useTranslations('hajj.analytics.states');
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{translate('error')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-lg border border-red-300 bg-white px-4 py-2 text-base font-medium text-red-800 hover:bg-red-100"
      >
        {translate('retry')}
      </button>
    </div>
  );
}

export function AnalyticsNoSeason() {
  const translate = useTranslations('hajj.analytics.states');
  return (
    <div className="rounded-xl bg-white p-6 text-base text-gray-700 shadow-sm">
      <p>{translate('noSeason')}</p>
      <Link
        href={HAJJ_SEASONS_PATH}
        className="mt-2 inline-block font-medium text-yellow-700 underline"
      >
        {translate('createSeason')}
      </Link>
    </div>
  );
}

export function AnalyticsEmpty({ neverMeasured }: { neverMeasured: boolean }) {
  const translate = useTranslations('hajj.analytics.states');
  return (
    <div className="rounded-xl bg-white p-6 text-base text-gray-700 shadow-sm">
      <p className="font-medium text-gray-900">{translate('empty')}</p>
      {neverMeasured && <p className="mt-2 text-gray-600">{translate('neverMeasured')}</p>}
    </div>
  );
}

export function AnalyticsPeriodHint() {
  const translate = useTranslations('hajj.analytics.states');
  return (
    <p role="status" className="rounded-xl bg-white p-6 text-base text-gray-700 shadow-sm">
      {translate('periodHint')}
    </p>
  );
}
