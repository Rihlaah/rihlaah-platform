'use client';

import type { BookingExtra, BookingRoomType } from '@/components/booking/DesktopBookingView';

interface MobilePricingBarProps {
  selectedRooms: Record<string, number>;
  selectedExtras: Record<string, number>;
  roomtypes: BookingRoomType[];
  extras: BookingExtra[];
  buttonColor: string | null;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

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
  const total =
    calculateRoomsAmount(selectedRooms, roomtypes) + calculateExtrasAmount(selectedExtras, extras);

  return (
    <div className="fixed right-0 bottom-0 left-0 z-50 border-t border-gray-200 bg-white px-4 py-3 shadow-lg">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs text-gray-500">Totaal</span>
          <div className="text-lg font-bold" style={{ color: buttonColor || '#b8860b' }}>
            {formatCurrency(total)}
          </div>
        </div>
      </div>
    </div>
  );
}
