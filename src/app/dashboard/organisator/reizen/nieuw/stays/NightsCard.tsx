import { useTranslations } from 'next-intl';

import { useLeftToRight } from '@/hooks/useMoney';

import { neededNights, nightBlocksOf, nightsDifference } from '../domain/night-count';
import { countsNightBefore, outboundLandingOf } from '../domain/wizard-logistics';
import { CHECKBOX } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';
import { NightsWarning } from './NightsWarning';

import type { NightBlock } from '../domain/night-count';
import type { TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from '../hooks/use-trip-wizard';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

interface NightsCardProps {
  trip: TripCreationData;
  settings: TripScheduleSettings;
  update: UpdateTrip;
}

const CITY_COLORS = ['bg-yellow-400', 'bg-yellow-700'];

function colorOf({ cityIndex, isExtra }: NightBlock): string {
  if (cityIndex === null) {
    return 'bg-gray-200';
  }
  return isExtra ? 'bg-red-500' : CITY_COLORS[cityIndex % CITY_COLORS.length];
}

/** One block per night in the colour of its city; the text next to it says the same. */
function NightsBar({ blocks }: { blocks: NightBlock[] }) {
  return (
    <div aria-hidden="true" className="mt-4 flex gap-1" data-testid="nights-bar">
      {blocks.map((block, night) => (
        <span key={night} className={`h-3 min-w-0 flex-1 rounded-sm ${colorOf(block)}`} />
      ))}
    </div>
  );
}

// Card #854: the organization's limit decides until the organizer does. Going back to what the
// limit says takes the proposal over again, so it follows a changed flight.
function NightBeforeChoice({ trip, settings, update }: NightsCardProps) {
  const translate = useTranslations('trips.create.stays');
  const isolate = useLeftToRight();
  const { time } = outboundLandingOf(trip);
  const choose = (isCounted: boolean) =>
    update((data) => {
      const automatic = { ...data, countNightBefore: undefined };
      const isProposal = countsNightBefore(automatic, settings) === isCounted;
      return isProposal ? automatic : { ...data, countNightBefore: isCounted };
    });
  return (
    <label className="mt-5 flex items-center gap-3 text-gray-900">
      <input
        type="checkbox"
        checked={countsNightBefore(trip, settings)}
        onChange={(event) => choose(event.target.checked)}
        className={CHECKBOX}
      />
      <span>{translate('countNightBefore', { time: isolate(time) })}</span>
    </label>
  );
}

/** How many nights the flights ask for and which of them have a city. */
export function NightsCard({ trip, settings, update }: NightsCardProps) {
  const translate = useTranslations('trips.create.stays');
  const needed = neededNights(trip, settings);
  if (needed === null) {
    return null;
  }
  return (
    <WizardCard>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-gray-900">
          {translate('nightsToDivide', { count: needed })}
        </h2>
        <NightsWarning data={trip} settings={settings} className="font-bold" />
        {nightsDifference(trip, settings) === 0 && (
          <p className="font-bold text-green-800">{translate('allDivided')}</p>
        )}
      </div>
      <NightsBar blocks={nightBlocksOf(trip, needed)} />
      <NightBeforeChoice trip={trip} settings={settings} update={update} />
    </WizardCard>
  );
}
