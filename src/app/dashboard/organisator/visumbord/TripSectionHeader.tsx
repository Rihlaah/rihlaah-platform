'use client';

import { useTranslations } from 'next-intl';

import { ChevronDown, ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react';

import { formatPilgrimCount } from '@/lib/visa/visa-board-copy';
import {
  daysUntil,
  formatDateNl,
  formatDaysUntilDeparture,
  URGENCY_WINDOW_DAYS,
} from '@/lib/visa/visa-dates';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useVisaText } from '@/hooks/useVisaText';

import type { VisaBoardTrip } from '@/lib/types/visa-board';

interface TripSectionHeaderProps {
  trip: VisaBoardTrip;
  isUrgent: boolean;
  isExpanded: boolean;
  onToggle: () => void;
}

const PERCENT = 100;

function UrgencyBanner({ trip }: { trip: VisaBoardTrip }) {
  const text = useVisaText();
  const openCount = trip.counts.to_request + trip.counts.requested;
  return (
    <p className="flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
      <TriangleAlert aria-hidden className="h-3.5 w-3.5 shrink-0 text-amber-600" />
      {text.translate('trip.urgent', {
        days: URGENCY_WINDOW_DAYS,
        pilgrims: formatPilgrimCount(openCount, text),
      })}
    </p>
  );
}

function SummaryLine({ trip }: { trip: VisaBoardTrip }) {
  const translate = useTranslations('bookings.visa');
  const percent = Math.round(trip.approvedShare * PERCENT);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-700">
      <p data-testid="trip-summary">
        {translate.rich('trip.summary', {
          toRequest: trip.counts.to_request,
          requested: trip.counts.requested,
          approved: trip.counts.approved,
          count: (chunks) => <strong>{chunks}</strong>,
        })}
      </p>
      <div
        role="progressbar"
        aria-label={translate('trip.shareLabel')}
        aria-valuemin={0}
        aria-valuemax={PERCENT}
        aria-valuenow={percent}
        className="h-1.5 w-40 overflow-hidden rounded-full bg-gray-200"
      >
        <div className="h-full rounded-full bg-green-500" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs text-gray-500">{translate('trip.shareText', { percent })}</span>
    </div>
  );
}

/** Trip name, dates, departure chip, urgency banner and the always-visible summary. */
export default function TripSectionHeader({
  trip,
  isUrgent,
  isExpanded,
  onToggle,
}: TripSectionHeaderProps) {
  const text = useVisaText();
  const { translate } = text;
  const locale = useAppLocale();
  const CollapsedChevron = locale === 'ar' ? ChevronLeft : ChevronRight;
  const Chevron = isExpanded ? ChevronDown : CollapsedChevron;
  return (
    <header>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={`trip-board-${trip.tripId}`}
          aria-label={translate('trip.toggleLabel', {
            action: translate(isExpanded ? 'trip.collapse' : 'trip.expand'),
            trip: trip.tripName,
          })}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50"
        >
          <Chevron aria-hidden className="h-4 w-4" />
        </button>
        <h2 className="text-lg font-semibold text-gray-900">
          <bdi>{trip.tripName}</bdi>
        </h2>
        <span className="text-sm text-gray-500">
          <bdi>{formatDateNl(trip.startDate, locale)}</bdi> –{' '}
          <bdi>{formatDateNl(trip.endDate, locale)}</bdi>
        </span>
        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
          {formatDaysUntilDeparture(daysUntil(trip.startDate), text)}
        </span>
        {isUrgent && (
          <div className="sm:ms-auto">
            <UrgencyBanner trip={trip} />
          </div>
        )}
      </div>
      <SummaryLine trip={trip} />
    </header>
  );
}
