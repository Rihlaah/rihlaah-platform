'use client';

import Image from 'next/image';

import { DT_COLORS, resolveExtraFallbackImage } from './DemoTravelTheme';
import { CheckLine, formatEuro, SectionHeading, Stepper, ToggleSwitch } from './DemoTravelUi';

import type { EventType } from '@/hooks/useBookingAnalytics';

import {
  buildUniqueExtrasMap,
  type ExtraItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

interface DemoTravelExtrasProps {
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  updateExtra: (key: string, delta: number) => void;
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

function isToggleControl(extra: ExtraItem, price: number): boolean {
  return price === 0 || extra.price_type === 'per_booking';
}

function buildExtraKey(extra: ExtraItem, originalIndex: number): string {
  return `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
}

function ExtraCardImage({ extra }: { extra: ExtraItem }) {
  const image = extraImage(extra);
  if (!image) {
    return null;
  }
  return (
    <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-xl sm:h-28 sm:w-28">
      <Image
        src={image}
        alt={extra.name || 'Extra'}
        fill
        sizes="(max-width: 640px) 100vw, 112px"
        className="object-cover"
      />
    </div>
  );
}

function ExtraCardInfo({ extra }: { extra: ExtraItem }) {
  return (
    <div className="flex-1">
      <div className="text-lg font-bold" style={{ color: DT_COLORS.dark }}>
        {extra.name}
      </div>
      <div className="mt-2 space-y-1.5">
        {extraDescriptionLines(extra).map((line) => (
          <CheckLine key={line} text={line} />
        ))}
      </div>
    </div>
  );
}

function ExtraCardPrice({ price, perBooking }: { price: number; perBooking: boolean }) {
  return (
    <div className="text-right">
      <div className="text-xl font-bold" style={{ color: DT_COLORS.dark }}>
        € {formatEuro(price)}
      </div>
      <div className="text-[16px] opacity-60" style={{ color: DT_COLORS.dark }}>
        {perBooking ? 'Per boeking' : 'Per persoon'}
      </div>
    </div>
  );
}

function ExtraToggleControl({
  count,
  onSelect,
  onClear,
}: {
  count: number;
  onSelect: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm font-medium" style={{ color: DT_COLORS.dark }}>
        Selecteer
      </span>
      <ToggleSwitch
        checked={count > 0}
        onChange={(value) => (value ? onSelect() : onClear())}
        label="Selecteer"
      />
    </div>
  );
}

function trackExtraIncrement(
  trackEvent: DemoTravelExtrasProps['trackEvent'],
  extraKey: string,
): void {
  if (trackEvent) {
    trackEvent('interaction_extras', { extraKey, delta: 1 }).catch(() => {});
  }
}

function ExtraCardControl({
  extra,
  price,
  extraKey,
  count,
  updateExtra,
  isSoldOut,
  trackEvent,
}: {
  extra: ExtraItem;
  price: number;
  extraKey: string;
  count: number;
  updateExtra: (key: string, delta: number) => void;
  isSoldOut: boolean;
  trackEvent?: DemoTravelExtrasProps['trackEvent'];
}) {
  if (isToggleControl(extra, price)) {
    return (
      <ExtraToggleControl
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
      disabled={isSoldOut}
    />
  );
}

function ExtraCard({
  extra,
  extraKey,
  count,
  updateExtra,
  isSoldOut,
  trackEvent,
}: {
  extra: ExtraItem;
  extraKey: string;
  count: number;
  updateExtra: (key: string, delta: number) => void;
  isSoldOut: boolean;
  trackEvent?: DemoTravelExtrasProps['trackEvent'];
}) {
  const price = extra.price_per_person || extra.unit_price || 0;

  // Same loop-item card treatment as the room cards (spec §8.2): white,
  // radius 10px, box-shadow 0px 0px 93px 10px rgba(0,0,0,0.051), padding 16px.
  return (
    <div
      className="flex flex-col gap-4 rounded-[10px] bg-white p-4 sm:flex-row sm:items-center"
      style={{ boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)' }}
    >
      <ExtraCardImage extra={extra} />
      <ExtraCardInfo extra={extra} />
      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
        <ExtraCardPrice price={price} perBooking={extra.price_type === 'per_booking'} />
        <ExtraCardControl
          extra={extra}
          price={price}
          extraKey={extraKey}
          count={count}
          updateExtra={updateExtra}
          isSoldOut={isSoldOut}
          trackEvent={trackEvent}
        />
      </div>
    </div>
  );
}

export default function DemoTravelExtras(props: DemoTravelExtrasProps) {
  const uniqueExtras = buildUniqueExtrasMap(props.extras);

  return (
    <section>
      <SectionHeading>3. Extra&apos;s</SectionHeading>
      <div className="space-y-4">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          const extraKey = buildExtraKey(extra, originalIndex);
          return (
            <ExtraCard
              key={extraKey}
              extra={extra}
              extraKey={extraKey}
              count={props.selectedExtras[extraKey] || 0}
              updateExtra={props.updateExtra}
              isSoldOut={props.isSoldOut}
              trackEvent={props.trackEvent}
            />
          );
        })}
      </div>
    </section>
  );
}
