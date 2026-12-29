'use client';

import { useLocale, useTranslations } from 'next-intl';

import { formatNumber } from '@/lib/i18n/format';
import { toEnabledLocale } from '@/lib/i18n/locale-registry';
import { useLeftToRight } from '@/hooks/useMoney';

import type { BookingExtra, BookingRoomType } from '@/components/booking/DesktopBookingView';

interface MobilePricingBarProps {
  selectedRooms: Record<string, number>;
  selectedExtras: Record<string, number>;
  roomtypes: BookingRoomType[];
  extras: BookingExtra[];
  buttonColor: string | null;
}

// Whole euros: "€ 3.000" (nl), "€3,000" (en), "3,000 €" (ar).
const WHOLE_EUROS: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
};

function calculateRoomsAmount(
  selectedRooms: Record<string, number>,
  roomtypes: BookingRoomType[],
): number {
  return Object.entries(selectedRooms).reduce((sum, [key, quantity]) => {
    const roomIndex = parseInt(key.replace('room-', ''), 10);
    const room = roomtypes[roomIndex];
    const price = room?.price_per_person ?? 0;
    return sum + price * quantity;
  }, 0);
}

function calculateExtrasAmount(
  selectedExtras: Record<string, number>,
  extras: BookingExtra[],
): number {
  const activeExtras = extras.filter((extra) => extra.is_active !== false);
  const seen = new Map<string, { extra: BookingExtra; originalIndex: number }>();

  activeExtras.forEach((extra, idx) => {
    const identifier = (extra.code || extra.id || extra.name || `unnamed-${idx}`) as string;
    if (!seen.has(identifier)) {
      seen.set(identifier, { extra, originalIndex: idx });
    }
  });

  return Object.entries(selectedExtras).reduce((sum, [key, quantity]) => {
    const match = key.match(/^extra-(\d+)-(.+)$/);
    if (!match) {
      return sum;
    }
    const entry = seen.get(match[2]);
    if (!entry) {
      return sum;
    }
    const price = entry.extra.unit_price ?? entry.extra.price_per_person ?? 0;
    return sum + price * quantity;
  }, 0);
}

export default function MobilePricingBar({
  selectedRooms,
  selectedExtras,
  roomtypes,
  extras,
  buttonColor,
}: MobilePricingBarProps) {
  const translate = useTranslations('public.booking');
  const locale = toEnabledLocale(useLocale());
  const isolate = useLeftToRight();
  const total =
    calculateRoomsAmount(selectedRooms, roomtypes) + calculateExtrasAmount(selectedExtras, extras);

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white px-4 py-3 shadow-lg">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs text-gray-500">{translate('summary.total')}</span>
          <div className="text-lg font-bold" style={{ color: buttonColor || '#b8860b' }}>
            {isolate(formatNumber(total, locale, WHOLE_EUROS))}
          </div>
        </div>
      </div>
    </div>
  );
}
