'use client';

// Demo Travel checkout template: step 1 of the checkout (persons, rooms, extras) in the site's markup.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import {
  canAddExtra,
  canSelectUpgrade,
  countExtraPersons,
  upgradeToggleDelta,
} from '@/lib/booking-extras/extra-limits';
import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';
import { buildExtraSelectionKey } from '@/lib/utils/booking-extra-key';
import {
  extraFeatures,
  formatEuroWhole,
  personAgeLabel,
} from '@/lib/utils/demo-travel-checkout-display';
// Exported, non-JSX room-name helper ("2-persoons" -> "2 Persoonskamer");
// shared on purpose so both templates name rooms identically.
import { formatRoomTypeName } from '@/components/booking/templates/CelebrityHolidaysHadjUi';
import UpgradeWholeBookingNote from '@/components/booking/UpgradeWholeBookingNote';

import { Icon } from './DemoTravelsIcons';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { ReactNode } from 'react';

import {
  buildUniqueExtrasMap,
  type ExtraItem,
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

// A pill counter with round minus and plus buttons.
function Stepper(props: {
  label: string;
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  atMaximum?: boolean;
}) {
  return (
    <div className="stepper" role="group" aria-label={props.label}>
      <button
        className="stepper__btn"
        type="button"
        aria-label="Minder"
        disabled={props.value === 0}
        onClick={props.onDecrement}
      >
        <Icon name="minus" />
      </button>
      <span className="stepper__value">{props.value}</span>
      <button
        className="stepper__btn"
        type="button"
        aria-label="Meer"
        disabled={props.atMaximum}
        onClick={props.onIncrement}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}

function FeatureList({ features }: { features: string[] }) {
  if (features.length === 0) {
    return null;
  }
  return (
    <ul className="option__features">
      {features.map((feature) => (
        <li key={feature} className="option__feature">
          <Icon name="check" />
          <span>{feature}</span>
        </li>
      ))}
    </ul>
  );
}

// A selectable tile: title, features, price and a control. A quantity above 0 shows a gold ring and a check badge.
function OptionTile(props: {
  title: string;
  features: string[];
  price: string;
  priceUnit: string;
  selected: boolean;
  helper?: string;
  inline?: boolean;
  note?: ReactNode;
  children: ReactNode;
}) {
  const classes = [
    'option',
    props.inline ? 'option--inline' : '',
    props.selected ? 'is-active' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <li className={classes}>
      <span className="option__badge" aria-hidden="true">
        <Icon name="check" />
      </span>
      <div className="option__info">
        <div className="option__head">
          <h3 className="option__title">{props.title}</h3>
        </div>
        <FeatureList features={props.features} />
        {props.note}
      </div>
      <p className="option__price">
        <span className="option__price-value">{props.price}</span>
        <span className="option__price-unit">{props.priceUnit}</span>
      </p>
      <div className="option__control">
        {props.helper && <span className="option__helper">{props.helper}</span>}
        {props.children}
      </div>
    </li>
  );
}

function FormTile({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="form-tile" aria-labelledby={id}>
      <h2 className="form-tile__title h3" id={id}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function PersonsTile(props: DemoTravelsSelectionProps) {
  const persons = activePersonTypes(props.personTypes);
  if (persons.length === 0) {
    return null;
  }
  return (
    <FormTile id="tile-persons" title="1. Aantal personen">
      <ul className="rows">
        {persons.map((person) => (
          <li key={person.name} className="row">
            <div>
              <span className="row__label">{person.name}</span>
              <span className="row__sub">{personAgeLabel(person)}</span>
            </div>
            <Stepper
              label={person.name}
              value={props.travelers[person.name] || 0}
              onDecrement={() => props.updateTraveler(person.name, -1)}
              onIncrement={() => {
                props.updateTraveler(person.name, 1);
                track(props.trackEvent, 'interaction_persons', {
                  personType: person.name,
                  delta: 1,
                });
              }}
            />
          </li>
        ))}
      </ul>
    </FormTile>
  );
}

function RoomOption({ room, ...props }: { room: RoomTypeItem } & DemoTravelsSelectionProps) {
  const name = formatRoomTypeName(room.room_type);
  const count = props.selectedRooms[room.id] || 0;
  return (
    <OptionTile
      title={name}
      features={[room.description_1, room.description_2, room.description_3].filter(
        (text): text is string => !!text,
      )}
      price={formatEuroWhole(room.price_per_person || 0)}
      priceUnit="Per persoon"
      selected={count > 0}
      helper="Aantal personen in dit kamertype"
    >
      <Stepper
        label={name}
        value={count}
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
    </OptionTile>
  );
}

function RoomsTile(props: DemoTravelsSelectionProps) {
  if (props.roomtypes.length === 0) {
    return null;
  }
  return (
    <FormTile id="tile-rooms" title="2. Kamerkeuze">
      <ul className="options">
        {props.roomtypes.map((room) => (
          <RoomOption key={room.id} {...props} room={room} />
        ))}
      </ul>
    </FormTile>
  );
}

function BookingSwitch(props: {
  name: string;
  selected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  /** What the switch says once it is on; "Selecteer" when absent. */
  selectedLabel?: string;
}) {
  const label = props.selected && props.selectedLabel ? props.selectedLabel : 'Selecteer';
  return (
    <label className="switch">
      <span className="switch__label">{label}</span>
      <input
        className="switch__input"
        type="checkbox"
        aria-label={`Selecteer ${props.name}`}
        checked={props.selected}
        disabled={props.disabled}
        onChange={props.onToggle}
      />
    </label>
  );
}

interface ExtraControlProps {
  extra: ExtraItem;
  extraKey: string;
  isToggle: boolean;
  selection: DemoTravelsSelectionProps;
}

// Card #811: the switch of a hotel upgrade selects every person with a bed, not one.
function UpgradeSwitch({ extra, extraKey, selection }: ExtraControlProps) {
  const persons = countExtraPersons(selection.travelers, selection.personTypes);
  const count = selection.selectedExtras[extraKey] || 0;
  const toggle = () => {
    selection.updateExtra(extraKey, upgradeToggleDelta(count, persons));
    if (count === 0) {
      track(selection.trackEvent, 'interaction_extras', { extraKey, delta: 1 });
    }
  };
  return (
    <BookingSwitch
      name={extra.name || 'Extra'}
      selected={count > 0}
      selectedLabel="Geselecteerd"
      onToggle={toggle}
      disabled={selection.isSoldOut || !canSelectUpgrade(persons)}
    />
  );
}

function ExtraControl(props: ExtraControlProps) {
  const { extraKey, selection } = props;
  if (isUpgradeExtra(props.extra)) {
    return <UpgradeSwitch {...props} />;
  }
  const name = props.extra.name || 'Extra';
  const count = selection.selectedExtras[extraKey] || 0;
  const increment = () => {
    selection.updateExtra(extraKey, 1);
    track(selection.trackEvent, 'interaction_extras', { extraKey, delta: 1 });
  };
  if (props.isToggle) {
    const clear = () => selection.updateExtra(extraKey, -count);
    return (
      <BookingSwitch name={name} selected={count > 0} onToggle={count > 0 ? clear : increment} />
    );
  }
  return (
    <Stepper
      label={name}
      value={count}
      onDecrement={() => selection.updateExtra(extraKey, -1)}
      onIncrement={increment}
      atMaximum={
        !canAddExtra(
          props.extra,
          count,
          countExtraPersons(selection.travelers, selection.personTypes),
        )
      }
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
    <OptionTile
      inline
      title={extra.name || 'Extra'}
      features={extraFeatures(extra)}
      price={formatEuroWhole(price)}
      priceUnit={isPerBooking ? 'Per boeking' : 'Per persoon'}
      selected={(props.selection.selectedExtras[props.extraKey] || 0) > 0}
      note={<UpgradeWholeBookingNote extra={extra} className="option__note" />}
    >
      <ExtraControl {...props} isToggle={isPerBooking || price === 0} />
    </OptionTile>
  );
}

function ExtrasTile(props: DemoTravelsSelectionProps) {
  const uniqueExtras = buildUniqueExtrasMap(props.extras);
  if (uniqueExtras.length === 0) {
    return null;
  }
  return (
    <FormTile id="tile-extras" title="3. Extra's">
      <ul className="options">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          const extraKey = buildExtraSelectionKey(extra, originalIndex);
          return <ExtraOption key={extraKey} extra={extra} extraKey={extraKey} selection={props} />;
        })}
      </ul>
    </FormTile>
  );
}

function SoldOutNotice() {
  return (
    <div className="status status--empty" role="status">
      <span className="status__icon">
        <Icon name="info" className="icon--lg" />
      </span>
      <p className="status__text">Deze reis is volgeboekt.</p>
    </div>
  );
}

// Step 1: persons, rooms and extras tiles (each hidden when the trip offers none), or a calm
// sold-out notice instead of the steppers.
export default function DemoTravelsSelectionSections(props: DemoTravelsSelectionProps) {
  if (props.isSoldOut) {
    return <SoldOutNotice />;
  }
  return (
    <>
      <PersonsTile {...props} />
      <RoomsTile {...props} />
      <ExtrasTile {...props} />
    </>
  );
}
