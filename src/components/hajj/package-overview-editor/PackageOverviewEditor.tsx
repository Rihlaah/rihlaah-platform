'use client';

import { useTranslations } from 'next-intl';

import { formatNumber } from '@/lib/i18n/format';
import { toOverviewFormValues } from '@/lib/services/hajj-overview-editor/overview-form-values';
import { HAJJ_ROOM_TYPES } from '@/lib/validations/hajj-package.schema';
import { useHajjPackageOverview } from '@/hooks/queries/useHajjPackageOverview';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useOverviewCatalog } from '@/hooks/useOverviewCatalog';

import OverviewForm from './OverviewForm';

import type { HajjPackage } from '@/lib/services/hajj-packages/hajj-package-types';

// The hotels, flights and prices of one package, in the place of its row. A failed load only
// affects this part: the package itself can still be edited.

interface EditorProps {
  seasonId: string;
  item: HajjPackage;
  onClose: () => void;
}

const BUTTON_CLASS =
  'rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50';

function LoadFailure({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  const translate = useTranslations('hajjSeasons.packages.overview');
  return (
    <div className="flex flex-col gap-3">
      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
        {translate('loadError')}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BUTTON_CLASS} onClick={onRetry}>
          {translate('retry')}
        </button>
        <button type="button" className={BUTTON_CLASS} onClick={onClose}>
          {translate('close')}
        </button>
      </div>
    </div>
  );
}

// An amount as the reader types it, without grouping: "37903,18", "41513,20", "6208".
function useAmountText() {
  const locale = useAppLocale();
  return (amount: number) =>
    formatNumber(amount, locale, {
      useGrouping: false,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    });
}

function EditorContent({ seasonId, item, onClose }: EditorProps) {
  const translate = useTranslations('hajjSeasons.packages.overview');
  const overview = useHajjPackageOverview(seasonId, item.id);
  const catalog = useOverviewCatalog();
  const amountText = useAmountText();
  if (overview.isError || catalog.isError) {
    const retry = () => {
      catalog.retry();
      void overview.refetch();
    };
    return <LoadFailure onRetry={retry} onClose={onClose} />;
  }
  if (!overview.data || !catalog.data) {
    return <p className="text-gray-500">{translate('loading')}</p>;
  }
  return (
    <OverviewForm
      seasonId={seasonId}
      packageId={item.id}
      roomTypes={HAJJ_ROOM_TYPES.filter((type) => item.roomTypes.includes(type)).reverse()}
      initialValues={toOverviewFormValues(overview.data.overview, amountText)}
      catalog={catalog.data}
      onClose={onClose}
    />
  );
}

export default function PackageOverviewEditor(props: EditorProps) {
  const translate = useTranslations('hajjSeasons.packages.overview');
  const titleId = `overview-${props.item.id}-title`;
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-lg border border-gray-200 bg-white p-5"
    >
      <h2 id={titleId} className="text-lg font-semibold text-gray-900">
        {translate('title', { name: props.item.name })}
      </h2>
      <p className="text-sm text-gray-600">
        {translate('intro')} {translate('visibility')}
      </p>
      <EditorContent {...props} />
    </section>
  );
}
