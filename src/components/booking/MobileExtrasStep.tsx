'use client';

import React from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import {
  canAddExtra,
  canSelectUpgrade,
  type ExtraPersons,
  upgradeToggleDelta,
} from '@/lib/booking-extras/extra-limits';
import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { formatNumber } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import ExtraSelectCheckbox from '@/components/booking/ExtraSelectCheckbox';
import UpgradeWholeBookingNote from '@/components/booking/UpgradeWholeBookingNote';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { BookingExtra } from '@/components/booking/DesktopBookingView';

interface MobileExtrasStepProps {
  extras: BookingExtra[];
  selectedExtras: Record<string, number>;
  updateExtra: (code: string, delta: number) => void;
  /** Card #795: the travellers; caps how many of an extra can be chosen. */
  persons: ExtraPersons;
  isSoldOut: boolean;
  backgroundColor: string;
  buttonColor: string | null;
}

interface ExtraCardProps {
  extra: BookingExtra;
  currentCount: number;
  persons: ExtraPersons;
  onUpdate: (delta: number) => void;
  isSoldOut: boolean;
  backgroundColor: string;
  buttonColor: string | null;
}

interface ExtraFeaturesListProps {
  features: string[];
  buttonColor: string | null;
}

interface VerticalCounterProps {
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  isAtMaximum: boolean;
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

function SparklesPlaceholderIcon() {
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
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
      <path d="M5 3v4" />
      <path d="M9 3v4" />
      <path d="M3 5h4" />
      <path d="M3 9h4" />
    </svg>
  );
}

function formatPrice(price: number, locale: EnabledLocale): string {
  return formatNumber(price, locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function getExtraFeatures(extra: BookingExtra): string[] {
  const rawFeatures = [
    extra['text_field_1'] as string | undefined,
    extra['text_field_2'] as string | undefined,
    extra['text_field_3'] as string | undefined,
  ];

  return rawFeatures.filter((feature): feature is string => Boolean(feature));
}

function getExtraPrice(extra: BookingExtra): number {
  return (extra['price_per_person'] as number) || (extra['unit_price'] as number) || 0;
}

function getExtraPriceType(extra: BookingExtra): string {
  return (extra['price_type'] as string) || 'per_person';
}

function ExtraImage({ extra }: { extra: BookingExtra }) {
  const translate = useTranslations('public.booking.extras');
  const imageUrl = extra['image_url'] as string | undefined;
  const extraName = (extra.name as string) || translate('photoAlt');

  return (
    <div className="relative w-24 shrink-0 bg-gray-50">
      {imageUrl ? (
        <Image src={imageUrl} alt={extraName} fill className="object-cover" sizes="96px" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-gray-300">
          <SparklesPlaceholderIcon />
        </div>
      )}
    </div>
  );
}

function ExtraFeaturesList({ features, buttonColor }: ExtraFeaturesListProps) {
  return (
    <div className="mb-2 flex flex-col gap-1">
      {features.map((text, index) => (
        <div key={index} className="flex items-start gap-1.5">
          <div className="mt-[3px] shrink-0">
            <CheckIcon buttonColor={buttonColor} />
          </div>
          <span className="text-[10px] leading-tight text-gray-500">{text}</span>
        </div>
      ))}
    </div>
  );
}

function VerticalCounter({
  value,
  onIncrement,
  onDecrement,
  isAtMaximum,
  isSoldOut,
  backgroundColor,
}: VerticalCounterProps) {
  const translate = useTranslations('public.booking.mobile');
  const soldOutClass = isSoldOut ? 'opacity-50' : '';
  const incrementClass = isSoldOut || isAtMaximum ? 'cursor-not-allowed opacity-50' : '';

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
          disabled={isSoldOut || isAtMaximum}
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

// Card #811: a hotel upgrade is for the whole booking, so it is a checkbox, not a counter.
function UpgradeToggle({
  extra,
  currentCount,
  persons,
  onUpdate,
  isSoldOut,
  buttonColor,
}: Omit<ExtraCardProps, 'backgroundColor'>) {
  return (
    <div className="flex w-20 shrink-0 items-center justify-center bg-white px-1 py-2">
      <ExtraSelectCheckbox
        stacked
        name={String(extra.name ?? '')}
        checked={currentCount > 0}
        disabled={isSoldOut || !canSelectUpgrade(persons)}
        onChange={() => onUpdate(upgradeToggleDelta(currentCount, persons))}
        accentColor={buttonColor}
      />
    </div>
  );
}

function ExtraControl(props: ExtraCardProps) {
  if (isUpgradeExtra(props.extra)) {
    return <UpgradeToggle {...props} />;
  }
  return (
    <VerticalCounter
      value={props.currentCount}
      onIncrement={() => props.onUpdate(1)}
      onDecrement={() => props.onUpdate(-1)}
      isAtMaximum={!canAddExtra(props.extra, props.currentCount, props.persons)}
      isSoldOut={props.isSoldOut}
      backgroundColor={props.backgroundColor}
    />
  );
}

function ExtraCard(props: ExtraCardProps) {
  const { extra, buttonColor } = props;
  const translate = useTranslations('public.booking');
  const locale = useAppLocale();
  const price = getExtraPrice(extra);
  const priceType = getExtraPriceType(extra);
  const features = getExtraFeatures(extra);

  return (
    <div className="mx-4 mb-4 flex min-h-[112px] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <ExtraImage extra={extra} />

      <div className="flex min-w-0 flex-1 flex-col justify-center p-3">
        <div className="mb-1.5 text-sm font-bold break-words">
          <bdi>{extra.name}</bdi>
        </div>
        <ExtraFeaturesList features={features} buttonColor={buttonColor} />
        <UpgradeWholeBookingNote extra={extra} className="mb-1 text-[10px] font-medium" />
        <div className="mt-auto pt-1 text-sm font-bold">
          {translate('extras.price', { price: formatPrice(price, locale) })}{' '}
          <span className="text-[10px] font-normal text-gray-400">
            {translate(priceType === 'per_booking' ? 'mobile.perBooking' : 'mobile.perPerson')}
          </span>
        </div>
      </div>

      <ExtraControl {...props} />
    </div>
  );
}

function buildUniqueExtras(extras: BookingExtra[]) {
  const activeExtras = extras.filter((extra) => extra.is_active !== false);
  const seen = new Map<string, { extra: BookingExtra; originalIndex: number }>();

  activeExtras.forEach((extra, index) => {
    const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`;
    if (!seen.has(identifier as string)) {
      seen.set(identifier as string, { extra, originalIndex: index });
    }
  });

  return Array.from(seen.values());
}

function buildExtraKey(extra: BookingExtra, originalIndex: number): string {
  return `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
}

export default function MobileExtrasStep({
  extras,
  selectedExtras,
  updateExtra,
  persons,
  isSoldOut,
  backgroundColor,
  buttonColor,
}: MobileExtrasStepProps) {
  const translate = useTranslations('public.booking.extras');
  const uniqueExtras = buildUniqueExtras(extras);

  if (uniqueExtras.length === 0) {
    return null;
  }

  return (
    <div className="mb-6">
      <h2 className="mt-6 mb-3 px-4 text-lg font-bold">{translate('title')}</h2>
      <div className="space-y-4">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          const extraKey = buildExtraKey(extra, originalIndex);
          const currentCount = selectedExtras[extraKey] || 0;

          return (
            <ExtraCard
              key={extraKey}
              extra={extra}
              currentCount={currentCount}
              persons={persons}
              onUpdate={(delta) => updateExtra(extraKey, delta)}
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
