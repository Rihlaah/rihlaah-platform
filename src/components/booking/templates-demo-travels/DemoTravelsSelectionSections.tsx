'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';
import { buildExtraSelectionKey } from '@/lib/utils/booking-extra-key';
// Exported, non-JSX room-name helper ("2-persoons" -> "2 Persoonskamer");
// shared on purpose so both templates name rooms identically.
import { formatRoomTypeName } from '@/components/booking/templates/CelebrityHolidaysHadjUi';

import { DTS_COLORS, DTS_FONT_FAMILIES, DTS_FONT_SIZES, DTS_RADII } from './DemoTravelsTheme';
import {
  DemoTravelsCard,
  DemoTravelsCardTitle,
  formatEuroCompact,
  GoldCheckIcon,
  Stepper,
  Toggle,
} from './DemoTravelsUi';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { ReactNode } from 'react';

import {
  buildUniqueExtrasMap,
  type ExtraItem,
  priceRuleLabel,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

type TrackEvent = (event: EventType, data?: Record<string, unknown>) => Promise<void>;

export interface DemoTravelsSelectionProps {
  personTypes: PersonTypeConfig[];
  travelers: Record<string, number>;
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  isSoldOut: boolean;
  updateTraveler: (name: string, delta: number) => void;
  handleRoomChange: (roomId: string, delta: number) => void;
  updateExtra: (key: string, delta: number) => void;
  trackEvent: TrackEvent;
}

// Analytics must never break the checkout, so a failed log is swallowed.
function track(trackEvent: TrackEvent, event: EventType, data: Record<string, unknown>) {
  trackEvent(event, data).catch(() => {});
}

const AMOUNT_FORMATTER = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 });

function SectionCard({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <DemoTravelsCard labelledBy={id} spacing="gap-[18px]">
      <DemoTravelsCardTitle id={id}>{title}</DemoTravelsCardTitle>
      {children}
    </DemoTravelsCard>
  );
}

function FeatureList({ features }: { features: string[] }) {
  if (features.length === 0) {
    return null;
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {features.map((feature) => (
        <li
          key={feature}
          className="flex items-start gap-2"
          style={{ fontSize: DTS_FONT_SIZES.small }}
        >
          <GoldCheckIcon />
          <span>{feature}</span>
        </li>
      ))}
    </ul>
  );
}

function compactLines(lines: Array<string | null | undefined>): string[] {
  return lines.filter((line): line is string => !!line);
}

function PersonRow(
  props: { person: PersonTypeConfig; isFirst: boolean } & DemoTravelsSelectionProps,
) {
  const { person } = props;
  const ruleLabel = priceRuleLabel(person.price_rule, (amount) => AMOUNT_FORMATTER.format(amount));
  return (
    <div
      className="flex items-center justify-between gap-4 py-3.5"
      style={{ borderTop: props.isFirst ? 'none' : `1px solid ${DTS_COLORS.divider}` }}
    >
      <div className="min-w-0">
        <div style={{ fontSize: DTS_FONT_SIZES.body }}>{person.name}</div>
        {compactLines([person.description, ruleLabel]).map((line) => (
          <div key={line} style={{ fontSize: DTS_FONT_SIZES.small, color: DTS_COLORS.muted }}>
            {line}
          </div>
        ))}
      </div>
      <Stepper
        label={person.name}
        value={props.travelers[person.name] || 0}
        onDecrement={() => props.updateTraveler(person.name, -1)}
        onIncrement={() => {
          props.updateTraveler(person.name, 1);
          track(props.trackEvent, 'interaction_persons', { personType: person.name, delta: 1 });
        }}
      />
    </div>
  );
}

function PersonsCard(props: DemoTravelsSelectionProps) {
  const persons = activePersonTypes(props.personTypes);
  if (persons.length === 0) {
    return null;
  }
  return (
    <SectionCard id="dts-persons" title="1. Aantal personen">
      <div className="flex flex-col">
        {persons.map((person, index) => (
          <PersonRow key={person.name} {...props} person={person} isFirst={index === 0} />
        ))}
      </div>
    </SectionCard>
  );
}

// White option card (room / extra): name + features left, price + control right.
function OptionCard(props: {
  name: string;
  features: string[];
  price: number;
  caption: string;
  control: ReactNode;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-4 bg-white p-[18px]"
      style={{ border: `1px solid ${DTS_COLORS.divider}`, borderRadius: DTS_RADII.small }}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <div style={{ fontSize: DTS_FONT_SIZES.body, fontWeight: 500 }}>{props.name}</div>
        <FeatureList features={props.features} />
      </div>
      <div className="ml-auto flex items-center gap-[22px]">
        <div className="text-right">
          <div
            style={{
              fontFamily: DTS_FONT_FAMILIES.heading,
              fontSize: DTS_FONT_SIZES.cardTitle,
              color: DTS_COLORS.navy,
            }}
          >
            {formatEuroCompact(props.price)}
          </div>
          <div style={{ fontSize: DTS_FONT_SIZES.helper, color: DTS_COLORS.muted }}>
            {props.caption}
          </div>
        </div>
        {props.control}
      </div>
    </div>
  );
}

function RoomOption({ room, ...props }: { room: RoomTypeItem } & DemoTravelsSelectionProps) {
  const name = formatRoomTypeName(room.room_type);
  return (
    <OptionCard
      name={name}
      features={compactLines([room.description_1, room.description_2, room.description_3])}
      price={room.price_per_person || 0}
      caption="Per persoon"
      control={
        <Stepper
          label={name}
          value={props.selectedRooms[room.id] || 0}
          onDecrement={() => props.handleRoomChange(room.id, -1)}
          onIncrement={() => {
            props.handleRoomChange(room.id, 1);
            track(props.trackEvent, 'interaction_rooms', {
              roomTypeCountId: room.id,
              roomType: room.room_type,
              delta: 1,
            });
          }}
        />
      }
    />
  );
}

function RoomsCard(props: DemoTravelsSelectionProps) {
  if (props.roomtypes.length === 0) {
    return null;
  }
  return (
    <SectionCard id="dts-rooms" title="2. Kamerkeuze">
      <div className="flex flex-col gap-3.5">
        {props.roomtypes.map((room) => (
          <RoomOption key={room.id} {...props} room={room} />
        ))}
      </div>
    </SectionCard>
  );
}

function ExtraControl(props: {
  extra: ExtraItem;
  extraKey: string;
  isToggle: boolean;
  selection: DemoTravelsSelectionProps;
}) {
  const { extraKey, selection } = props;
  const name = props.extra.name || 'Extra';
  const count = selection.selectedExtras[extraKey] || 0;
  const increment = () => {
    selection.updateExtra(extraKey, 1);
    track(selection.trackEvent, 'interaction_extras', { extraKey, delta: 1 });
  };
  if (props.isToggle) {
    const clear = () => selection.updateExtra(extraKey, -count);
    return <Toggle label={name} checked={count > 0} onToggle={count > 0 ? clear : increment} />;
  }
  return (
    <Stepper
      label={name}
      value={count}
      onDecrement={() => selection.updateExtra(extraKey, -1)}
      onIncrement={increment}
    />
  );
}

function ExtraOption(props: {
  extra: ExtraItem;
  extraKey: string;
  selection: DemoTravelsSelectionProps;
}) {
  const { extra } = props;
  const price = extra.price_per_person || extra.unit_price || 0;
  const isPerBooking = extra.price_type === 'per_booking';
  return (
    <OptionCard
      name={extra.name || 'Extra'}
      features={compactLines([extra.text_field_1, extra.text_field_2, extra.text_field_3])}
      price={price}
      caption={isPerBooking ? 'Per boeking' : 'Per persoon'}
      control={<ExtraControl {...props} isToggle={isPerBooking || price === 0} />}
    />
  );
}

function ExtrasCard(props: DemoTravelsSelectionProps) {
  const uniqueExtras = buildUniqueExtrasMap(props.extras);
  if (uniqueExtras.length === 0) {
    return null;
  }
  return (
    <SectionCard id="dts-extras" title="3. Extra's">
      <div className="flex flex-col gap-3.5">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          const extraKey = buildExtraSelectionKey(extra, originalIndex);
          return <ExtraOption key={extraKey} extra={extra} extraKey={extraKey} selection={props} />;
        })}
      </div>
    </SectionCard>
  );
}

function SoldOutNotice() {
  return (
    <div
      role="status"
      className="px-[18px] py-4 sm:px-[26px]"
      style={{
        background: DTS_COLORS.surfaceFrosted,
        borderRadius: DTS_RADII.medium,
        fontSize: DTS_FONT_SIZES.base,
      }}
    >
      Deze reis is volgeboekt.
    </div>
  );
}

// Step 1 of the checkout: persons, rooms and extras cards (each hidden when
// the trip offers none), or a calm sold-out notice instead of the steppers.
export default function DemoTravelsSelectionSections(props: DemoTravelsSelectionProps) {
  if (props.isSoldOut) {
    return <SoldOutNotice />;
  }
  return (
    <>
      <PersonsCard {...props} />
      <RoomsCard {...props} />
      <ExtrasCard {...props} />
    </>
  );
}
