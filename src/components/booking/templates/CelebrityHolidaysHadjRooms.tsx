'use client';

import Image from 'next/image';

import { CHH_CARD_SHADOW, CHH_COLORS, CHH_ROOM_FALLBACKS } from './CelebrityHolidaysHadjTheme';
import {
  CheckLine,
  formatEuro,
  formatRoomTypeName,
  GreenStar,
  SectionHeading,
  Stepper,
} from './CelebrityHolidaysHadjUi';

import type { RoomTypeItem } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import type { EventType } from '@/hooks/useBookingAnalytics';

interface CelebrityHolidaysHadjRoomsProps {
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  handleRoomChange: (roomId: string, delta: number) => void;
  isSoldOut: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

function roomImage(room: RoomTypeItem, index: number): string {
  return room.image_url || CHH_ROOM_FALLBACKS[index % CHH_ROOM_FALLBACKS.length];
}

function roomDescriptionLines(room: RoomTypeItem): string[] {
  return [room.description_1, room.description_2].filter((line): line is string => !!line);
}

interface RoomCardProps {
  room: RoomTypeItem;
  index: number;
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  isSoldOut: boolean;
}

// The star line text is the room's field 3 ("4 sterren"); empty keeps today's text.
const DEFAULT_STAR_TEXT = '5 sterren';

function roomStarText(room: RoomTypeItem): string {
  return room.description_3?.trim() || DEFAULT_STAR_TEXT;
}

// Star row 18px (the star glyph is 20px wide like live's Font Awesome one, card #757), room title 25px / 700 (card #216's "1 Persoonskamer"),
// then 16px check lines 12px apart.
function RoomCardInfo({ room }: { room: RoomTypeItem }) {
  return (
    <div className="flex-1 pt-[15px]">
      <div className="flex items-center">
        <GreenStar className="-my-[3px] mr-[7px] -ml-[3px] h-6 w-6" />
        <span className="text-[18px] leading-none font-medium" style={{ color: CHH_COLORS.dark }}>
          {roomStarText(room)}
        </span>
      </div>
      <h3
        className="mt-[15px] text-[20px] leading-[1.1] font-bold md:text-[25px]"
        style={{ color: CHH_COLORS.dark }}
      >
        {formatRoomTypeName(room.room_type)}
      </h3>
      <div className="mt-5 space-y-3">
        {roomDescriptionLines(room).map((line) => (
          <CheckLine key={line} text={line} />
        ))}
      </div>
    </div>
  );
}

// Price column: 25px / 700 price without thousands separator (card #217)
// over an 18px muted "Per persoon", the spinner 35px further down.
function RoomCardActions({ room, value, onIncrement, onDecrement, isSoldOut }: RoomCardProps) {
  return (
    <div className="flex items-center justify-between gap-4 sm:w-[212px] sm:flex-col sm:items-end sm:gap-[35px] sm:pt-[15px]">
      <div className="text-right">
        <div className="text-[25px] leading-[1.1] font-bold" style={{ color: CHH_COLORS.dark }}>
          € {formatEuro(room.price_per_person || 0)}
        </div>
        <div className="text-[18px] leading-[27px]" style={{ color: CHH_COLORS.muted }}>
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

// Loop-item card (spec §8.2): white, 10px radius, loop shadow, 16px padding,
// 177x179 image with a 30px radius, 20px column gap. The 13px right border
// turns gold while the room is selected (card #218).
function RoomCard(props: RoomCardProps) {
  const { room, index, value } = props;
  return (
    <div
      className="flex flex-col gap-5 rounded-[10px] border-r-[13px] bg-white p-4 sm:flex-row"
      style={{
        boxShadow: CHH_CARD_SHADOW,
        borderColor: value > 0 ? CHH_COLORS.gold : 'transparent',
      }}
    >
      <div className="relative h-[180px] w-full shrink-0 overflow-hidden rounded-[30px] sm:h-[179px] sm:w-[177px]">
        <Image
          src={roomImage(room, index)}
          alt={formatRoomTypeName(room.room_type)}
          fill
          sizes="(max-width: 640px) 100vw, 177px"
          className="object-cover"
        />
      </div>
      <RoomCardInfo room={room} />
      <RoomCardActions {...props} />
    </div>
  );
}

function buildRoomIncrementHandler(props: CelebrityHolidaysHadjRoomsProps, room: RoomTypeItem) {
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

export default function CelebrityHolidaysHadjRooms(props: CelebrityHolidaysHadjRoomsProps) {
  return (
    <section>
      <SectionHeading spacing={40}>2. Selecteer kamer</SectionHeading>
      <div className="space-y-5">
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
