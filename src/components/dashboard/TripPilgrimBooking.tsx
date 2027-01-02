'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import type { PilgrimWithGroup } from '@/lib/types/pilgrim';

type TripPilgrimBookingFields = Pick<
  PilgrimWithGroup,
  'booking_pilgrim_id' | 'booking_number' | 'booking_id' | 'is_staff'
>;

function bookingHref(bookingId: string): string {
  return `/dashboard/organisator/boekingen/${bookingId}`;
}

function BookingLink({ pilgrim, label }: { pilgrim: TripPilgrimBookingFields; label: string }) {
  if (!pilgrim.booking_id) {
    return <span>{label}</span>;
  }
  return (
    <Link
      href={bookingHref(pilgrim.booking_id)}
      onClick={(event) => event.stopPropagation()}
      className="text-yellow-700 underline hover:text-yellow-800"
    >
      {label}
    </Link>
  );
}

/**
 * Booking column: the booking a pilgrim is on the trip through. Without one, a grey
 * "Reismedewerker" for staff and "zonder boeking" for anyone else.
 */
export function TripPilgrimBookingCell({ pilgrim }: { pilgrim: TripPilgrimBookingFields }) {
  const translate = useTranslations('trips.detail.pilgrims');
  if (!pilgrim.booking_pilgrim_id) {
    const label = pilgrim.is_staff ? translate('travelStaff') : translate('withoutBooking');
    return <span className="text-gray-500">{label}</span>;
  }
  return (
    <BookingLink pilgrim={pilgrim} label={pilgrim.booking_number ?? translate('bookingFallback')} />
  );
}

interface TripPilgrimRemoveActionProps {
  pilgrim: TripPilgrimBookingFields;
  isRemoving: boolean;
  onRemove: () => void;
}

const TOOLTIP_HALF_WIDTH = 144;
const TOOLTIP_GAP = 8;

/** Where the tooltip floats: above the button, kept inside the window. */
function floatingTooltipStyle(anchor: DOMRect): React.CSSProperties {
  const center = anchor.left + anchor.width / 2;
  const maxLeft = window.innerWidth - TOOLTIP_HALF_WIDTH;
  return {
    position: 'fixed',
    top: anchor.top - TOOLTIP_GAP,
    left: Math.max(TOOLTIP_HALF_WIDTH, Math.min(center, maxLeft)),
    transform: 'translate(-50%, -100%)',
  };
}

/**
 * The tooltip is fixed to the window, not to the table cell: the pilgrim table scrolls
 * (overflow-x-auto) and would clip a tooltip that sticks out above its row.
 */
function useFloatingTooltip() {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (!anchor) {
      return undefined;
    }
    const close = () => setAnchor(null);
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [anchor]);
  const show = (event: React.SyntheticEvent<HTMLElement>) =>
    setAnchor(event.currentTarget.getBoundingClientRect());
  const hide = () => setAnchor(null);
  return { anchor, show, hide };
}

/**
 * #650: a booked pilgrim's "Verwijder" is greyed out and explains itself in a tooltip on
 * hover, focus or tap (no line under every button).
 */
function BookedRemoveButton() {
  const translate = useTranslations('trips.detail.pilgrims');
  const tooltipId = useId();
  const { anchor, show, hide } = useFloatingTooltip();
  return (
    <>
      <button
        type="button"
        aria-disabled={true}
        aria-describedby={tooltipId}
        onClick={(event) => {
          event.stopPropagation();
          if (anchor) {
            hide();
          } else {
            show(event);
          }
        }}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className="cursor-not-allowed rounded-lg border border-red-500 px-4 py-1.5 text-base text-red-700 opacity-50"
      >
        {translate('remove')}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        style={anchor ? floatingTooltipStyle(anchor) : undefined}
        className={`pointer-events-none z-50 w-72 rounded bg-gray-800 px-2 py-1 text-start text-xs whitespace-normal text-white ${anchor ? 'block' : 'hidden'}`}
      >
        {translate('bookedTooltip')}
      </span>
    </>
  );
}

/** "Verwijder": greyed out with a tooltip for a booked pilgrim. */
export function TripPilgrimRemoveAction({
  pilgrim,
  isRemoving,
  onRemove,
}: TripPilgrimRemoveActionProps) {
  const translate = useTranslations('trips.detail.pilgrims');
  if (pilgrim.booking_pilgrim_id) {
    return <BookedRemoveButton />;
  }
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onRemove();
      }}
      disabled={isRemoving}
      className="rounded-lg border border-red-500 px-4 py-1.5 text-base text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isRemoving ? translate('removing') : translate('remove')}
    </button>
  );
}
