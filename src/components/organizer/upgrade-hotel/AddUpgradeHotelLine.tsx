'use client';

import { useTranslations } from 'next-intl';

/** "+ Upgradehotel toevoegen" within a city (card #801); without `onAdd` it is locked. */
export default function AddUpgradeHotelLine({ onAdd }: { onAdd?: () => void }) {
  const translate = useTranslations('trips.upgradeHotel');
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={!onAdd}
      className="mt-4 w-full rounded-lg border border-dashed border-yellow-400 p-2 text-center font-bold text-yellow-700 hover:bg-yellow-50 disabled:cursor-not-allowed disabled:border-gray-300 disabled:bg-gray-100 disabled:text-gray-500"
    >
      + {translate('add')}
    </button>
  );
}
