import { useLocale, useTranslations } from 'next-intl';

import { toEnabledLocale } from '@/lib/i18n/locale-registry';
import { proposedFirstNight } from '@/lib/utils/hotel-night';
import { formatDateOnly } from '@/lib/utils/time-zone/date-only';
import { useLeftToRight } from '@/hooks/useMoney';

import { outboundLandingOf, type TripCreationData } from './wizard-logistics';

// Card #854: the first hotel night of each city on the wizard's timeline.

const DAY_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };

function useDayLabel(): (date: string) => string {
  const locale = toEnabledLocale(useLocale());
  return (date) => formatDateOnly(date, DAY_FORMAT, locale);
}

interface FirstNightFieldProps {
  data: TripCreationData;
  /** The organization's limit as HH:MM. */
  limit: string;
  /** An empty date takes the proposal over again. */
  onChoose: (date: string) => void;
}

// The first city: the proposed date with its reason, which the organizer can replace.
function ChosenFirstNight({ data, limit, onChoose }: FirstNightFieldProps) {
  const translate = useTranslations('trips.create.firstNight');
  const isolate = useLeftToRight();
  const dayLabel = useDayLabel();
  const landing = outboundLandingOf(data);
  const proposal = proposedFirstNight(landing, limit);
  const choice = data.firstNightChoice;
  const reason = { day: dayLabel(landing.date), time: isolate(landing.time) };
  return (
    <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-4">
      <label htmlFor="first-night-date" className="mb-2 block text-lg text-gray-700">
        {translate('label')}
      </label>
      <input
        id="first-night-date"
        type="date"
        value={choice || data.cities[0].first_night_date}
        onChange={(e) => onChoose(e.target.value)}
        className="rounded-lg border border-yellow-400 bg-white px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      />
      <p className="mt-2 text-base text-gray-600">
        {translate('reason', { ...reason, limit: isolate(limit) })}
      </p>
      {choice && choice !== proposal && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-base text-gray-700">
          <span>{translate('chosen', { day: dayLabel(proposal) })}</span>
          <button
            type="button"
            onClick={() => onChoose('')}
            className="rounded-lg border border-yellow-400 bg-white px-3 py-2 transition-colors hover:bg-yellow-100"
          >
            {translate('useProposal')}
          </button>
        </div>
      )}
    </div>
  );
}

// A later city starts on the previous check-out; say so when the guests only arrive the next day.
function FollowingFirstNight({ date }: { date: string }) {
  const translate = useTranslations('trips.create.firstNight');
  const dayLabel = useDayLabel();
  return (
    <p className="mt-4 text-base text-gray-600">
      {translate('following', { day: dayLabel(date) })}
    </p>
  );
}

export function CityFirstNight(props: FirstNightFieldProps & { cityIndex: number }) {
  const { data, cityIndex } = props;
  const city = data.cities[cityIndex];
  if (!city.first_night_date || !outboundLandingOf(data).time) {
    return null;
  }
  if (cityIndex === 0) {
    return <ChosenFirstNight {...props} />;
  }
  return city.first_night_date === city.check_in_date ? null : (
    <FollowingFirstNight date={city.first_night_date} />
  );
}
