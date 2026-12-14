'use client';

import React from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { formatNumber } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { BookingRoomType } from '@/components/booking/DesktopBookingView';
import type { EventType } from '@/hooks/useBookingAnalytics';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TrackEventFn = (eventType: EventType, metadata?: Record<string, any>) => Promise<void>;

interface MobileRoomsStepProps {
  roomtypes: BookingRoomType[];
  selectedRooms: Record<string, number>;
  updateRoom: (roomTypeId: string, delta: number) => void;
  trackEvent: TrackEventFn;
  isSoldOut: boolean;
  backgroundColor: string;
  buttonColor: string | null;
}

interface RoomCardProps {
  room: BookingRoomType;
  currentCount: number;
  onUpdateRoom: (delta: number) => void;
  onIncrement: () => void;
  isSoldOut: boolean;
  backgroundColor: string;
  buttonColor: string | null;
}

interface RoomFeaturesListProps {
  descriptions: string[];
  buttonColor: string | null;
}

interface VerticalCounterProps {
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  isSoldOut: boolean;
  backgroundColor: string;
}

function CheckIcon({ buttonColor }: { buttonColor: string | null }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-2.5 w-2.5"
      style={{ color: buttonColor || '#b8860b' }}
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ChevronUpIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function ImagePlaceholderIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

function formatPrice(price: number, locale: EnabledLocale): string {
  return formatNumber(price, locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function getDescriptions(room: BookingRoomType): string[] {
  const rawDescriptions = [
    room.description_1 as string | undefined,
    room.description_2 as string | undefined,
    room.description_3 as string | undefined,
  ];

  return rawDescriptions.filter((desc): desc is string => Boolean(desc));
}

function RoomImage({ room }: { room: BookingRoomType }) {
  const translate = useTranslations('public.booking.rooms');
  const imageUrl = room.image_url as string | undefined;
  const roomName = room.room_type || translate('photoAlt');

  return (
    <div className="relative w-24 shrink-0 bg-gray-50">
      {imageUrl ? (
        <Image src={imageUrl} alt={roomName} fill className="object-cover" sizes="96px" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-gray-300">
          <ImagePlaceholderIcon />
        </div>
      )}
    </div>
  );
}

function RoomFeaturesList({ descriptions, buttonColor }: RoomFeaturesListProps) {
  return (
    <div className="mb-2 flex flex-col gap-1">
      {descriptions.map((desc, index) => (
        <div key={index} className="flex items-start gap-1.5">
          <div className="mt-[3px] shrink-0">
            <CheckIcon buttonColor={buttonColor} />
          </div>
          <span className="text-[10px] leading-tight text-gray-500">{desc}</span>
        </div>
      ))}
    </div>
  );
}

function VerticalCounter({
  value,
  onIncrement,
  onDecrement,
  isSoldOut,
  backgroundColor,
}: VerticalCounterProps) {
  const translate = useTranslations('public.booking.mobile');
  const soldOutClass = isSoldOut ? 'opacity-50' : '';
  const incrementClass = isSoldOut ? 'cursor-not-allowed opacity-50' : '';

  return (
    <div className="flex w-16 shrink-0 items-center justify-center bg-white py-2 pe-2">
      <div
        className={`flex h-full min-h-[90px] w-12 flex-col items-center justify-between overflow-hidden rounded-xl border border-gray-100/50 shadow-sm ${soldOutClass}`}
        style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
      >
        <button
          onClick={onIncrement}
          className={`flex h-1/3 min-h-[30px] w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 active:bg-black/5 ${incrementClass}`}
          type="button"
          disabled={isSoldOut}
          aria-label={translate('more')}
        >
          <ChevronUpIcon />
        </button>

        <div className="flex flex-1 items-center justify-center text-base font-bold text-gray-900">
          {value}
        </div>

        <button
          onClick={onDecrement}
          className="flex h-1/3 min-h-[30px] w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 active:bg-black/5 disabled:opacity-30"
          type="button"
          disabled={isSoldOut || value <= 0}
          aria-label={translate('less')}
        >
          <ChevronDownIcon />
        </button>
      </div>
    </div>
  );
}

function RoomCard({
  room,
  currentCount,
  onUpdateRoom,
  onIncrement,
  isSoldOut,
  backgroundColor,
  buttonColor,
}: RoomCardProps) {
  const translate = useTranslations('public.booking');
  const locale = useAppLocale();
  const price = room.price_per_person || 0;
  const descriptions = getDescriptions(room);

  return (
    <div className="mx-4 mb-4 flex min-h-[112px] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <RoomImage room={room} />

      <div className="flex min-w-0 flex-1 flex-col justify-center p-3">
        <div className="mb-1.5 truncate text-sm font-bold">
          <bdi>{room.room_type}</bdi>
        </div>
        <RoomFeaturesList descriptions={descriptions} buttonColor={buttonColor} />
        <div className="mt-auto pt-1 text-sm font-bold">
          {translate('rooms.price', { price: formatPrice(price, locale) })}{' '}
          <span className="text-[10px] font-normal text-gray-400">
            {translate('mobile.perPerson')}
          </span>
        </div>
      </div>

      <VerticalCounter
        value={currentCount}
        onIncrement={onIncrement}
        onDecrement={() => onUpdateRoom(-1)}
        isSoldOut={isSoldOut}
        backgroundColor={backgroundColor}
      />
    </div>
  );
}

export default function MobileRoomsStep({
  roomtypes,
  selectedRooms,
  updateRoom,
  trackEvent,
  isSoldOut,
  backgroundColor,
  buttonColor,
}: MobileRoomsStepProps) {
  const translate = useTranslations('public.booking.rooms');
  const bookableRooms = roomtypes.filter((room) => room.is_bookable !== false);

  if (bookableRooms.length === 0) {
    return null;
  }

  function handleIncrement(roomTypeCountId: string, roomType: string | undefined) {
    updateRoom(roomTypeCountId, 1);
    trackEvent('interaction_rooms', {
      roomTypeCountId,
      roomType,
      delta: 1,
    }).catch(() => {});
  }

  return (
    <div className="mb-6">
      <h2 className="mt-6 mb-3 px-4 text-lg font-bold">{translate('title')}</h2>
      <div className="space-y-4">
        {bookableRooms.map((room) => {
          const roomTypeCountId = room.id;
          const currentCount = selectedRooms[roomTypeCountId] || 0;

          return (
            <RoomCard
              key={roomTypeCountId}
              room={room}
              currentCount={currentCount}
              onUpdateRoom={(delta) => updateRoom(roomTypeCountId, delta)}
              onIncrement={() => handleIncrement(roomTypeCountId, room.room_type)}
              isSoldOut={isSoldOut}
              backgroundColor={backgroundColor}
              buttonColor={buttonColor}
            />
          );
        })}
      </div>
    </div>
  );
}
