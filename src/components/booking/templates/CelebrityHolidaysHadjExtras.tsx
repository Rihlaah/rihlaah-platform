'use client';

import Image from 'next/image';

import {
  canAddExtra,
  canSelectUpgrade,
  type ExtraPersons,
  upgradeToggleDelta,
} from '@/lib/booking-extras/extra-limits';
import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import UpgradeWholeBookingNote from '@/components/booking/UpgradeWholeBookingNote';

import {
  CHH_CARD_SHADOW,
  CHH_COLORS,
  resolveExtraFallbackImage,
} from './CelebrityHolidaysHadjTheme';
import {
  CheckLine,
  formatEuro,
  GoldCheckbox,
  SectionHeading,
  Stepper,
} from './CelebrityHolidaysHadjUi';

import type { EventType } from '@/hooks/useBookingAnalytics';

import {
  buildUniqueExtrasMap,
  type ExtraItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

interface CelebrityHolidaysHadjExtrasProps {
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  updateExtra: (key: string, delta: number) => void;
  /** Card #795: the travellers; caps how many of an extra can be chosen. */
  persons: ExtraPersons;
  isSoldOut: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

function extraImage(extra: ExtraItem): string | null {
  return extra.image_url ?? resolveExtraFallbackImage(extra.name);
}

function extraDescriptionLines(extra: ExtraItem): string[] {
  return [extra.text_field_1, extra.text_field_2, extra.text_field_3].filter(
    (line): line is string => !!line,
  );
}

function isCheckboxControl(extra: ExtraItem, price: number): boolean {
  return price === 0 || extra.price_type === 'per_booking';
}

function buildExtraKey(extra: ExtraItem, originalIndex: number): string {
  return `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
}

// 159x179 image with a 30px radius on the reference (card #219).
function ExtraCardImage({ extra }: { extra: ExtraItem }) {
  const image = extraImage(extra);
  if (!image) {
    return null;
  }
  return (
    <div className="relative h-[180px] w-full shrink-0 overflow-hidden rounded-[30px] sm:h-[179px] sm:w-[159px]">
      <Image
        src={image}
        alt={extra.name || 'Extra'}
        fill
        sizes="(max-width: 640px) 100vw, 159px"
        className="object-cover"
      />
    </div>
  );
}

function ExtraCardInfo({ extra }: { extra: ExtraItem }) {
  return (
    <div className="flex-1 pt-[15px]">
      <h3
        className="text-[20px] leading-[1.1] font-bold md:text-[24px]"
        style={{ color: CHH_COLORS.dark }}
      >
        {extra.name}
      </h3>
      <div className="mt-5 space-y-3">
        {extraDescriptionLines(extra).map((line) => (
          <CheckLine key={line} text={line} />
        ))}
      </div>
      <UpgradeWholeBookingNote
        extra={extra}
        className="mt-3 text-[16px]"
        style={{ color: CHH_COLORS.muted }}
      />
    </div>
  );
}

function ExtraCardPrice({ price, perBooking }: { price: number; perBooking: boolean }) {
  return (
    <div className="text-right">
      <div className="text-[23px] leading-[1.1] font-bold" style={{ color: CHH_COLORS.dark }}>
        € {formatEuro(price)}
      </div>
      <div className="text-[18px] leading-[27px]" style={{ color: CHH_COLORS.muted }}>
        {perBooking ? 'Per boeking' : 'Per persoon'}
      </div>
    </div>
  );
}

// "Selecteer" + custom checkbox (card #220); the label reads "Geselecteerd"
// once ticked, exactly like the reference.
function ExtraCheckboxControl({
  count,
  onSelect,
  onClear,
  disabled = false,
}: {
  count: number;
  onSelect: () => void;
  onClear: () => void;
  disabled?: boolean;
}) {
  const label = count > 0 ? 'Geselecteerd' : 'Selecteer';
  return (
    <div className="flex items-center">
      <span className="text-[18px] leading-[18px]" style={{ color: CHH_COLORS.muted }}>
        {label}
      </span>
      <span className="ml-2 flex">
        <GoldCheckbox
          checked={count > 0}
          onChange={(value) => (value ? onSelect() : onClear())}
          label={label}
          disabled={disabled}
        />
      </span>
    </div>
  );
}

function trackExtraIncrement(
  trackEvent: CelebrityHolidaysHadjExtrasProps['trackEvent'],
  extraKey: string,
): void {
  if (trackEvent) {
    trackEvent('interaction_extras', { extraKey, delta: 1 }).catch(() => {});
  }
}

interface ExtraCardControlProps {
  extra: ExtraItem;
  price: number;
  extraKey: string;
  count: number;
  updateExtra: (key: string, delta: number) => void;
  persons: ExtraPersons;
  isSoldOut: boolean;
  trackEvent?: CelebrityHolidaysHadjExtrasProps['trackEvent'];
}

// Card #811: the box of a hotel upgrade selects every person with a bed, not one.
function UpgradeCheckboxControl(props: ExtraCardControlProps) {
  const { extraKey, count, updateExtra, persons, isSoldOut, trackEvent } = props;
  const toggle = () => {
    updateExtra(extraKey, upgradeToggleDelta(count, persons));
    if (count === 0) {
      trackExtraIncrement(trackEvent, extraKey);
    }
  };
  return (
    <ExtraCheckboxControl
      count={count}
      onSelect={toggle}
      onClear={toggle}
      disabled={isSoldOut || !canSelectUpgrade(persons)}
    />
  );
}

function ExtraCardControl(props: ExtraCardControlProps) {
  const { extra, price, extraKey, count, updateExtra, persons, isSoldOut, trackEvent } = props;
  if (isUpgradeExtra(extra)) {
    return <UpgradeCheckboxControl {...props} />;
  }
  if (isCheckboxControl(extra, price)) {
    return (
      <ExtraCheckboxControl
        count={count}
        onSelect={() => {
          updateExtra(extraKey, 1);
          trackExtraIncrement(trackEvent, extraKey);
        }}
        onClear={() => updateExtra(extraKey, -count)}
      />
    );
  }
  return (
    <Stepper
      value={count}
      onIncrement={() => {
        updateExtra(extraKey, 1);
        trackExtraIncrement(trackEvent, extraKey);
      }}
      onDecrement={() => updateExtra(extraKey, -1)}
      atMaximum={!canAddExtra(extra, count, persons)}
      disabled={isSoldOut}
    />
  );
}

function ExtraCard({
  extra,
  extraKey,
  count,
  updateExtra,
  persons,
  isSoldOut,
  trackEvent,
}: {
  extra: ExtraItem;
  extraKey: string;
  count: number;
  updateExtra: (key: string, delta: number) => void;
  persons: ExtraPersons;
  isSoldOut: boolean;
  trackEvent?: CelebrityHolidaysHadjExtrasProps['trackEvent'];
}) {
  const price = extra.price_per_person || extra.unit_price || 0;

  // Reference extras card (card #219): white, 10px radius, loop shadow,
  // 20px padding; the 13px right border turns gold once selected (#218).
  return (
    <div
      className="flex flex-col gap-5 rounded-[10px] border-r-[13px] bg-white p-5 sm:flex-row"
      style={{
        boxShadow: CHH_CARD_SHADOW,
        borderColor: count > 0 ? CHH_COLORS.gold : 'transparent',
      }}
    >
      <ExtraCardImage extra={extra} />
      <ExtraCardInfo extra={extra} />
      <div className="flex items-center justify-between gap-4 sm:w-[191px] sm:flex-col sm:items-end sm:gap-[34px] sm:py-[15px]">
        <ExtraCardPrice price={price} perBooking={extra.price_type === 'per_booking'} />
        <ExtraCardControl
          extra={extra}
          price={price}
          extraKey={extraKey}
          count={count}
          updateExtra={updateExtra}
          persons={persons}
          isSoldOut={isSoldOut}
          trackEvent={trackEvent}
        />
      </div>
    </div>
  );
}

export default function CelebrityHolidaysHadjExtras(props: CelebrityHolidaysHadjExtrasProps) {
  const uniqueExtras = buildUniqueExtrasMap(props.extras);

  return (
    <section>
      <SectionHeading spacing={40}>3. Extra&apos;s</SectionHeading>
      <div className="space-y-5">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          const extraKey = buildExtraKey(extra, originalIndex);
          return (
            <ExtraCard
              key={extraKey}
              extra={extra}
              extraKey={extraKey}
              count={props.selectedExtras[extraKey] || 0}
              updateExtra={props.updateExtra}
              persons={props.persons}
              isSoldOut={props.isSoldOut}
              trackEvent={props.trackEvent}
            />
          );
        })}
      </div>
    </section>
  );
}
