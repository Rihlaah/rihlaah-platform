'use client';

import Image from 'next/image';

import { DT_COLORS, DT_ROOM_FALLBACKS } from './DemoTravelTheme';
import { CheckLine, formatEuro, GreenStar, SectionHeading, Stepper } from './DemoTravelUi';

import type { RoomTypeItem } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import type { EventType } from '@/hooks/useBookingAnalytics';

interface DemoTravelRoomsProps {
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  handleRoomChange: (roomId: string, delta: number) => void;
  isSoldOut: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

function roomImage(room: RoomTypeItem, index: number): string {
  return room.image_url || DT_ROOM_FALLBACKS[index % DT_ROOM_FALLBACKS.length];
}

function roomDescriptionLines(room: RoomTypeItem): string[] {
  return [room.description_1, room.description_2, room.description_3].filter(
    (line): line is string => !!line,
  );
}

interface RoomCardProps {
  room: RoomTypeItem;
  index: number;
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  isSoldOut: boolean;
}

function RoomCardInfo({ room }: { room: RoomTypeItem }) {
  return (
    <div className="flex-1">
      <div className="flex items-center gap-1.5">
        <GreenStar className="h-[18px] w-[18px]" />
        <span className="text-[18px] font-medium" style={{ color: DT_COLORS.dark }}>
          5 sterren
        </span>
      </div>
      {/* Room title: 25px / weight 700 (spec §8.2) */}
      <div className="mt-1 text-[25px] font-bold" style={{ color: DT_COLORS.dark }}>
        {room.room_type}
      </div>
      <div className="mt-2 space-y-1.5">
        {roomDescriptionLines(room).map((line) => (
          <CheckLine key={line} text={line} />
        ))}
      </div>
    </div>
  );
}

function RoomCardActions({ room, value, onIncrement, onDecrement, isSoldOut }: RoomCardProps) {
  return (
    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
      <div className="text-right">
        <div className="text-xl font-bold" style={{ color: DT_COLORS.dark }}>
          € {formatEuro(room.price_per_person || 0)}
        </div>
        <div className="text-[16px] opacity-60" style={{ color: DT_COLORS.dark }}>
          Per persoon
        </div>
      </div>
      <Stepper
        value={value}
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        disabled={isSoldOut}
      />
    </div>
  );
}

// Loop-item card container (spec §8.2): white, radius 10px, box-shadow
// 0px 0px 93px 10px rgba(0,0,0,0.051), padding 16px. Room image 180x179,
// object-cover, radius 30px.
function RoomCard(props: RoomCardProps) {
  const { room, index } = props;
  return (
    <div
      className="flex flex-col gap-4 rounded-[10px] bg-white p-4 sm:flex-row sm:items-center"
      style={{ boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)' }}
    >
      <div className="relative h-[180px] w-full shrink-0 overflow-hidden rounded-[30px] sm:h-[179px] sm:w-[180px]">
        <Image
          src={roomImage(room, index)}
          alt={room.room_type || 'Kamer'}
          fill
          sizes="(max-width: 640px) 100vw, 180px"
          className="object-cover"
        />
      </div>
      <RoomCardInfo room={room} />
      <RoomCardActions {...props} />
    </div>
  );
}

function buildRoomIncrementHandler(props: DemoTravelRoomsProps, room: RoomTypeItem) {
  return () => {
    props.handleRoomChange(room.id, 1);
    if (props.trackEvent) {
      props
        .trackEvent('interaction_rooms', {
          roomTypeCountId: room.id,
          roomType: room.room_type,
          delta: 1,
        })
        .catch(() => {});
    }
  };
}

export default function DemoTravelRooms(props: DemoTravelRoomsProps) {
  return (
    <section>
      <SectionHeading>2. Selecteer kamer</SectionHeading>
      <div className="space-y-4">
        {props.roomtypes.map((room, index) => (
          <RoomCard
            key={room.id}
            room={room}
            index={index}
            value={props.selectedRooms[room.id] || 0}
            onIncrement={buildRoomIncrementHandler(props, room)}
            onDecrement={() => props.handleRoomChange(room.id, -1)}
            isSoldOut={props.isSoldOut}
          />
        ))}
      </div>
    </section>
  );
}
