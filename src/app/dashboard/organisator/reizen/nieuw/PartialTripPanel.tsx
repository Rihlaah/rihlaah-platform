import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { tripPath } from './hooks/use-trip-creation';
import { LINK_BUTTON, PRIMARY_BUTTON } from './ui/styles';

interface PartialTripPanelProps {
  tripId: string;
  isSaving: boolean;
  onRetry: () => void;
  /** The organizer completes the trip on its own page. */
  onOpenTrip: () => void;
}

/** The trip exists but a part of it was not saved: go on, never start over (card #853). */
export function PartialTripPanel({ tripId, isSaving, onRetry, onOpenTrip }: PartialTripPanelProps) {
  const translate = useTranslations('trips.create.partial');
  const translateNav = useTranslations('trips.create.nav');
  return (
    <section
      role="alert"
      className="mt-6 rounded-xl border border-orange-300 bg-orange-50 p-4 sm:p-6"
    >
      <h2 className="text-lg font-bold text-orange-900">{translate('title')}</h2>
      <p className="mt-1 mb-4 text-gray-900">{translate('text')}</p>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={onRetry} disabled={isSaving} className={PRIMARY_BUTTON}>
          {isSaving ? translateNav('creating') : translate('retry')}
        </button>
        <Link href={tripPath(tripId)} onClick={onOpenTrip} className={LINK_BUTTON}>
          {translate('open')}
        </Link>
      </div>
    </section>
  );
}
