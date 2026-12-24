'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { Check, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

import {
  canAddExtra,
  canSelectUpgrade,
  type ExtraPersons,
  upgradeToggleDelta,
} from '@/lib/booking-extras/extra-limits';
import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import ExtraSelectCheckbox from '@/components/booking/ExtraSelectCheckbox';
import UpgradeWholeBookingNote from '@/components/booking/UpgradeWholeBookingNote';

import type { EventType } from '@/hooks/useBookingAnalytics';

interface Extra {
  code?: string;
  id?: string;
  name?: string;
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
  image_url?: string | null;
  price_per_person?: number;
  unit_price?: number;
  price_type?: 'per_person' | 'per_booking';
  is_active?: boolean;
  category?: string | null;
  max_per_person?: number | null;
  [key: string]: unknown;
}

interface ExtrasSectionProps {
  extras: Extra[];
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  selectedExtras: Record<string, number>;
  updateExtra: (code: string, delta: number) => void;
  /** Card #795: the travellers; caps how many of an extra can be chosen. */
  persons: ExtraPersons;
  isVolgeboekt?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

interface ExtraCardProps {
  extra: Extra;
  extraKey: string;
  currentCount: number;
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  updateExtra: (code: string, delta: number) => void;
  persons: ExtraPersons;
  isVolgeboekt: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

interface ExtraCounterProps {
  extraKey: string;
  currentCount: number;
  textColor?: string | null;
  backgroundColor?: string | null;
  updateExtra: (code: string, delta: number) => void;
  isAtMaximum: boolean;
  isVolgeboekt: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

interface ExtraImageProps {
  imageUrl?: string | null;
  name?: string;
}

interface ExtraFeatureListProps {
  textFields: (string | null | undefined)[];
  textColor?: string | null;
  buttonColor?: string | null;
}

interface ExtraInfoProps {
  extra: Extra;
  textFields: (string | null | undefined)[];
  textColor?: string | null;
  buttonColor?: string | null;
}

interface ExtraPriceActionProps {
  price: number;
  priceType?: 'per_person' | 'per_booking';
  textColor?: string | null;
  control: React.ReactNode;
}

function ExtraImage({ imageUrl, name }: ExtraImageProps) {
  const translate = useTranslations('public.booking.extras');
  return (
    <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-2xl bg-gray-100 md:w-48">
      {imageUrl ? (
        <Image src={imageUrl} alt={name || translate('photoAlt')} fill className="object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center text-gray-300">
          <Sparkles className="h-10 w-10" />
        </div>
      )}
    </div>
  );
}

function ExtraFeatureList({ textFields, textColor, buttonColor }: ExtraFeatureListProps) {
  return (
    <div className="flex flex-col gap-3">
      {textFields.map(
        (text, index) =>
          text && (
            <div key={index} className="flex items-start gap-3">
              <Check
                className="mt-0.5 h-5 w-5 shrink-0"
                style={{ color: buttonColor || textColor || '#000' }}
              />
              <span className="text-lg leading-tight" style={{ color: textColor || '#000' }}>
                {text}
              </span>
            </div>
          ),
      )}
    </div>
  );
}

function ExtraInfo({ extra, textFields, textColor, buttonColor }: ExtraInfoProps) {
  return (
    <div className="grow pt-2">
      <h3 className="mb-4 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        <bdi>{extra.name}</bdi>
      </h3>
      <ExtraFeatureList textFields={textFields} textColor={textColor} buttonColor={buttonColor} />
      <UpgradeWholeBookingNote
        extra={extra}
        className="mt-3 text-sm font-medium"
        style={{ color: textColor || '#000' }}
      />
    </div>
  );
}

function ExtraCounterButtons({
  textColor,
  isVolgeboekt,
  isAtMaximum,
  isDecrementDisabled,
  onIncrement,
  onDecrement,
}: {
  textColor?: string | null;
  isVolgeboekt: boolean;
  isAtMaximum: boolean;
  isDecrementDisabled: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  const iconStyle = { color: textColor || '#000' };

  return (
    <div className="flex flex-col gap-1">
      <button
        onClick={onIncrement}
        className={`transition-opacity hover:opacity-60 ${isVolgeboekt || isAtMaximum ? 'cursor-not-allowed opacity-50' : ''}`}
        type="button"
        disabled={isVolgeboekt || isAtMaximum}
      >
        <ChevronUp className="h-5 w-5" style={iconStyle} />
      </button>
      <button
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

function ExtraCounter({
  extraKey,
  currentCount,
  textColor,
  backgroundColor,
  updateExtra,
  isAtMaximum,
  isVolgeboekt,
  trackEvent,
}: ExtraCounterProps) {
  const handleIncrement = () => {
    updateExtra(extraKey, 1);
    if (trackEvent) {
      trackEvent('interaction_extras', { extraKey, delta: 1 }).catch(() => {});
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
      <ExtraCounterButtons
        textColor={textColor}
        isVolgeboekt={isVolgeboekt}
        isAtMaximum={isAtMaximum}
        isDecrementDisabled={isDecrementDisabled}
        onIncrement={handleIncrement}
        onDecrement={() => updateExtra(extraKey, -1)}
      />
    </div>
  );
}

function ExtraPriceAction({ price, priceType, textColor, control }: ExtraPriceActionProps) {
  const translate = useTranslations('public.booking.extras');
  const priceLabel = priceType === 'per_booking' ? translate('perBooking') : translate('perPerson');

  return (
    <div className="flex w-full flex-row items-end justify-between ps-4 md:w-auto md:flex-col">
      <div className="mb-0 text-end md:mb-4">
        <div className="text-2xl font-bold" style={{ color: textColor || '#000' }}>
          {translate('price', { price: Math.round(price) })}
        </div>
        <div className="text-sm opacity-60" style={{ color: textColor || '#000' }}>
          {priceLabel}
        </div>
      </div>
      {control}
    </div>
  );
}

interface UpgradeToggleProps {
  extra: Extra;
  extraKey: string;
  currentCount: number;
  persons: ExtraPersons;
  textColor?: string | null;
  buttonColor?: string | null;
  backgroundColor?: string | null;
  updateExtra: (code: string, delta: number) => void;
  isVolgeboekt: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

// Card #811: a hotel upgrade is for the whole booking, so it is a checkbox, not a counter.
function UpgradeToggle(props: UpgradeToggleProps) {
  const { extraKey, currentCount, persons, updateExtra, trackEvent } = props;
  const handleChange = () => {
    updateExtra(extraKey, upgradeToggleDelta(currentCount, persons));
    if (currentCount === 0 && trackEvent) {
      trackEvent('interaction_extras', { extraKey, delta: 1 }).catch(() => {});
    }
  };
  return (
    <div
      className="rounded-2xl px-5 py-3"
      style={{ backgroundColor: props.backgroundColor || '#f3f4f6' }}
    >
      <ExtraSelectCheckbox
        name={props.extra.name ?? ''}
        checked={currentCount > 0}
        disabled={props.isVolgeboekt || !canSelectUpgrade(persons)}
        onChange={handleChange}
        textColor={props.textColor}
        accentColor={props.buttonColor}
      />
    </div>
  );
}

function ExtraControl(props: ExtraCardProps) {
  const { extra, extraKey, currentCount, persons } = props;
  if (isUpgradeExtra(extra)) {
    return <UpgradeToggle {...props} />;
  }
  return (
    <ExtraCounter
      extraKey={extraKey}
      currentCount={currentCount}
      textColor={props.textColor}
      backgroundColor={props.backgroundColor}
      updateExtra={props.updateExtra}
      isAtMaximum={!canAddExtra(extra, currentCount, persons)}
      isVolgeboekt={props.isVolgeboekt}
      trackEvent={props.trackEvent}
    />
  );
}

function ExtraCard(props: ExtraCardProps) {
  const { extra, extraKey, textColor, secondaryColor, buttonColor } = props;
  const price = extra.price_per_person || extra.unit_price || 0;
  const textFields = [extra.text_field_1, extra.text_field_2, extra.text_field_3];

  return (
    <div
      key={extraKey}
      className="mb-6 flex flex-col gap-6 rounded-4xl border border-gray-100/50 p-6 shadow-sm md:flex-row"
      style={{ backgroundColor: secondaryColor || '#fff' }}
    >
      <ExtraImage imageUrl={extra.image_url} name={extra.name} />
      <ExtraInfo
        extra={extra}
        textFields={textFields}
        textColor={textColor}
        buttonColor={buttonColor}
      />
      <ExtraPriceAction
        price={price}
        priceType={extra.price_type}
        textColor={textColor}
        control={<ExtraControl {...props} />}
      />
    </div>
  );
}

function deduplicateExtras(extras: Extra[]): { extra: Extra; originalIndex: number }[] {
  const activeExtras = extras.filter((extra) => extra.is_active !== false);
  const seen = new Map<string, { extra: Extra; originalIndex: number }>();

  activeExtras.forEach((extra, index) => {
    const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`;
    if (!seen.has(identifier)) {
      seen.set(identifier, { extra, originalIndex: index });
    }
  });

  return Array.from(seen.values());
}

export default function ExtrasSection({
  extras,
  textColor,
  secondaryColor,
  backgroundColor,
  buttonColor,
  selectedExtras,
  updateExtra,
  persons,
  isVolgeboekt = false,
  trackEvent,
}: ExtrasSectionProps) {
  const translate = useTranslations('public.booking.extras');
  const uniqueExtras = deduplicateExtras(extras);

  if (uniqueExtras.length === 0) {
    return null;
  }

  return (
    <div>
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        {translate('title')}
      </h2>
      <div className="flex flex-col gap-6">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
          const currentCount = selectedExtras[extraKey] || 0;

          return (
            <ExtraCard
              key={extraKey}
              extra={extra}
              extraKey={extraKey}
              currentCount={currentCount}
              textColor={textColor}
              secondaryColor={secondaryColor}
              backgroundColor={backgroundColor}
              buttonColor={buttonColor}
              updateExtra={updateExtra}
              persons={persons}
              isVolgeboekt={isVolgeboekt}
              trackEvent={trackEvent}
            />
          );
        })}
      </div>
    </div>
  );
}
