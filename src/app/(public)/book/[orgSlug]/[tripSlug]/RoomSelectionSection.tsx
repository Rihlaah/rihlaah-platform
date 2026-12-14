'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { Check, ChevronDown, ChevronUp, ImageIcon } from 'lucide-react';

import type { EventType } from '@/hooks/useBookingAnalytics';

interface RoomType {
  id: string;
  room_type?: string;
  price_per_person?: number;
  is_bookable?: boolean;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
}

interface ThemeColors {
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
}

interface RoomSelectionSectionProps extends ThemeColors {
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  updateRoom: (roomTypeCountId: string, delta: number) => void;
  isVolgeboekt?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

interface RoomCardProps extends ThemeColors {
  room: RoomType;
  currentCount: number;
  isVolgeboekt: boolean;
  updateRoom: (roomTypeCountId: string, delta: number) => void;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

interface RoomCardCounterProps extends ThemeColors {
  roomTypeCountId: string;
  roomType?: string;
  currentCount: number;
  isVolgeboekt: boolean;
  updateRoom: (roomTypeCountId: string, delta: number) => void;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

function RoomCardImage({ room }: { room: RoomType }) {
  const translate = useTranslations('public.booking.rooms');
  return (
    <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-2xl bg-gray-100 md:w-48">
      {room.image_url ? (
        <Image
          src={room.image_url}
          alt={room.room_type || translate('photoAlt')}
          fill
          className="object-cover"
        />
      ) : (
        <div className="flex h-full items-center justify-center text-gray-300">
          <ImageIcon className="h-12 w-12" />
        </div>
      )}
    </div>
  );
}

function RoomCardDescriptions({
  descriptions,
  textColor,
  buttonColor,
}: {
  descriptions: (string | null | undefined)[];
  textColor?: string | null;
  buttonColor?: string | null;
}) {
  return (
    <div className="flex flex-col gap-2">
      {descriptions.map(
        (desc, i) =>
          desc && (
            <div key={i} className="flex items-center gap-3">
              <Check
                className="h-5 w-5 shrink-0"
                style={{ color: buttonColor || textColor || '#000' }}
              />
              <span className="text-lg" style={{ color: textColor || '#000' }}>
                {desc}
              </span>
            </div>
          ),
      )}
    </div>
  );
}

function RoomCounterButtons({
  roomType,
  textColor,
  isVolgeboekt,
  isDecrementDisabled,
  onIncrement,
  onDecrement,
}: {
  roomType: string;
  textColor?: string | null;
  isVolgeboekt: boolean;
  isDecrementDisabled: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  const translate = useTranslations('public.booking.counter');
  const iconStyle = { color: textColor || '#000' };

  return (
    <div className="flex flex-col gap-1">
      <button
        aria-label={translate('increase', { name: roomType })}
        onClick={onIncrement}
        className={`transition-opacity hover:opacity-60 ${isVolgeboekt ? 'cursor-not-allowed opacity-50' : ''}`}
        type="button"
        disabled={isVolgeboekt}
      >
        <ChevronUp className="h-5 w-5" style={iconStyle} />
      </button>
      <button
        aria-label={translate('decrease', { name: roomType })}
        onClick={onDecrement}
        className="transition-opacity hover:opacity-60"
        disabled={isDecrementDisabled}
        type="button"
      >
        <ChevronDown
          className="h-5 w-5"
          style={{ ...iconStyle, opacity: isDecrementDisabled ? 0.3 : 1 }}
        />
      </button>
    </div>
  );
}

function RoomCardCounter({
  roomTypeCountId,
  roomType,
  currentCount,
  isVolgeboekt,
  updateRoom,
  trackEvent,
  textColor,
  backgroundColor,
}: RoomCardCounterProps) {
  const translate = useTranslations('public.booking.rooms');
  const handleIncrement = () => {
    updateRoom(roomTypeCountId, 1);
    if (trackEvent) {
      trackEvent('interaction_rooms', { roomTypeCountId, roomType, delta: 1 }).catch(() => {});
    }
  };

  const isDecrementDisabled = isVolgeboekt || currentCount === 0;

  return (
    <div
      className={`flex items-center gap-4 rounded-2xl px-5 py-3 ${isVolgeboekt ? 'opacity-50' : ''}`}
      style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
    >
      <span className="w-6 text-center text-2xl font-bold" style={{ color: textColor || '#000' }}>
        {currentCount}
      </span>
      <RoomCounterButtons
        roomType={roomType ?? translate('roomFallback')}
        textColor={textColor}
        isVolgeboekt={isVolgeboekt}
        isDecrementDisabled={isDecrementDisabled}
        onIncrement={handleIncrement}
        onDecrement={() => updateRoom(roomTypeCountId, -1)}
      />
    </div>
  );
}

function RoomCardPriceAction({
  pricePerPerson,
  textColor,
  children,
}: {
  pricePerPerson?: number;
  textColor?: string | null;
  children: React.ReactNode;
}) {
  const translate = useTranslations('public.booking.rooms');
  return (
    <div className="flex flex-row items-end justify-between ps-4 md:flex-col">
      <div className="mb-4 text-end">
        <div className="text-2xl font-bold" style={{ color: textColor || '#000' }}>
          {translate('price', { price: Math.round(pricePerPerson || 0) })}
        </div>
        <div className="text-sm opacity-60" style={{ color: textColor || '#000' }}>
          {translate('perPerson')}
        </div>
      </div>
      {children}
    </div>
  );
}

function RoomCard({
  room,
  currentCount,
  isVolgeboekt,
  updateRoom,
  trackEvent,
  textColor,
  secondaryColor,
  backgroundColor,
  buttonColor,
}: RoomCardProps) {
  const descriptions = [room.description_1, room.description_2, room.description_3];

  return (
    <div
      className="mb-6 flex flex-col gap-6 rounded-[32px] border border-gray-100/50 p-6 shadow-sm md:flex-row"
      style={{ backgroundColor: secondaryColor || '#fff' }}
    >
      <RoomCardImage room={room} />

      <div className="flex-grow pt-2">
        <h3 className="mb-4 text-2xl font-bold" style={{ color: textColor || '#000' }}>
          <bdi>{room.room_type}</bdi>
        </h3>
        <RoomCardDescriptions
          descriptions={descriptions}
          textColor={textColor}
          buttonColor={buttonColor}
        />
      </div>

      <RoomCardPriceAction pricePerPerson={room.price_per_person} textColor={textColor}>
        <RoomCardCounter
          roomTypeCountId={room.id}
          roomType={room.room_type}
          currentCount={currentCount}
          isVolgeboekt={isVolgeboekt}
          updateRoom={updateRoom}
          trackEvent={trackEvent}
          textColor={textColor}
          backgroundColor={backgroundColor}
        />
      </RoomCardPriceAction>
    </div>
  );
}

export default function RoomSelectionSection({
  roomtypes,
  textColor,
  secondaryColor,
  backgroundColor,
  buttonColor,
  selectedRooms,
  updateRoom,
  isVolgeboekt = false,
  trackEvent,
}: RoomSelectionSectionProps) {
  const translate = useTranslations('public.booking.rooms');
  const bookableRooms = roomtypes.filter((room) => room.is_bookable !== false);

  if (bookableRooms.length === 0) {
    return null;
  }

  return (
    <div>
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        {translate('title')}
      </h2>
      <div className="flex flex-col gap-6">
        {bookableRooms.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            currentCount={selectedRooms[room.id] || 0}
            isVolgeboekt={isVolgeboekt}
            updateRoom={updateRoom}
            trackEvent={trackEvent}
            textColor={textColor}
            secondaryColor={secondaryColor}
            backgroundColor={backgroundColor}
            buttonColor={buttonColor}
          />
        ))}
      </div>
    </div>
  );
}
