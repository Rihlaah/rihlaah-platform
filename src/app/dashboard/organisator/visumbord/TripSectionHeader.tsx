'use client';

import { ChevronDown, ChevronRight, TriangleAlert } from 'lucide-react';

import { formatPilgrimCount } from '@/lib/visa/visa-board-copy';
import {
  daysUntil,
  formatDateNl,
  formatDaysUntilDeparture,
  URGENCY_WINDOW_DAYS,
} from '@/lib/visa/visa-dates';

import type { VisaBoardTrip } from '@/lib/types/visa-board';

interface TripSectionHeaderProps {
  trip: VisaBoardTrip;
  isUrgent: boolean;
  isExpanded: boolean;
  onToggle: () => void;
}

const PERCENT = 100;

function UrgencyBanner({ trip }: { trip: VisaBoardTrip }) {
  const openCount = trip.counts.to_request + trip.counts.requested;
  return (
    <p className="flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
      <TriangleAlert aria-hidden className="h-3.5 w-3.5 shrink-0 text-amber-600" />
      Vertrekt binnen {URGENCY_WINDOW_DAYS} dagen — {formatPilgrimCount(openCount)} nog niet
      goedgekeurd
    </p>
  );
}

function SummaryLine({ trip }: { trip: VisaBoardTrip }) {
  const percent = Math.round(trip.approvedShare * PERCENT);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-700">
      <p data-testid="trip-summary">
        <strong>{trip.counts.to_request}</strong> aan te vragen ·{' '}
        <strong>{trip.counts.requested}</strong> aangevraagd ·{' '}
        <strong>{trip.counts.approved}</strong> goedgekeurd
      </p>
      <div
        role="progressbar"
        aria-label="Aandeel goedgekeurd"
        aria-valuemin={0}
        aria-valuemax={PERCENT}
        aria-valuenow={percent}
        className="h-1.5 w-40 overflow-hidden rounded-full bg-gray-200"
      >
        <div className="h-full rounded-full bg-green-500" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs text-gray-500">{percent}% goedgekeurd</span>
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
  const Chevron = isExpanded ? ChevronDown : ChevronRight;
  return (
    <header>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={`trip-board-${trip.tripId}`}
          aria-label={`${isExpanded ? 'Inklappen' : 'Uitklappen'}: ${trip.tripName}`}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50"
        >
          <Chevron aria-hidden className="h-4 w-4" />
        </button>
        <h2 className="text-lg font-semibold text-gray-900">{trip.tripName}</h2>
        <span className="text-sm text-gray-500">
          {formatDateNl(trip.startDate)} – {formatDateNl(trip.endDate)}
        </span>
        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
          {formatDaysUntilDeparture(daysUntil(trip.startDate))}
        </span>
        {isUrgent && (
          <div className="sm:ml-auto">
            <UrgencyBanner trip={trip} />
          </div>
        )}
      </div>
      <SummaryLine trip={trip} />
    </header>
  );
}
