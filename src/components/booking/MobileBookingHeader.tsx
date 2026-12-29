'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

interface ModalConfig {
  promotion_label?: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  text_field_4?: string;
  text_field_5?: string;
  [key: string]: string | undefined;
}

interface MobileBookingHeaderProps {
  trip: { trip_name: string };
  formattedStartDate: string;
  formattedEndDate: string;
  headerImageUrl: string | null;
  buttonColor: string | null;
  backgroundColor: string;
  modalConfig: ModalConfig | null;
  isSoldOut: boolean;
  minPrice: number;
  formattedPrice: string;
}

interface TripImageProps {
  headerImageUrl: string | null;
}

interface FeaturesListProps {
  features: string[];
  buttonColor: string | null;
}

interface PriceBlockProps {
  backgroundColor: string;
  buttonColor: string | null;
  isSoldOut: boolean;
  promotionLabel: string;
  formattedPrice: string;
}

function extractFeatures(modalConfig: ModalConfig | null): string[] {
  return [1, 2, 3, 4, 5]
    .map((num) => modalConfig?.[`text_field_${num}`])
    .filter((text): text is string => Boolean(text));
}

function TripImage({ headerImageUrl }: TripImageProps) {
  const translate = useTranslations('public.booking.hero');
  if (headerImageUrl) {
    return (
      <Image
        src={headerImageUrl}
        alt={translate('coverAlt')}
        fill
        className="rounded-[22px] object-cover"
        priority
        sizes="(max-width: 768px) 50vw, 33vw"
      />
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-200 text-gray-400">
      {translate('noImage')}
    </div>
  );
}

function CheckIcon({ color }: { color: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      style={{ color }}
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function FeaturesList({ features, buttonColor }: FeaturesListProps) {
  return (
    <div className="space-y-1">
      {features.map((text, index) => (
        <div key={index} className="flex items-start gap-1.5">
          <div className="mt-0.5 shrink-0">
            <CheckIcon color={buttonColor || '#000'} />
          </div>
          <span className="line-clamp-1 text-xs text-gray-700">{text}</span>
        </div>
      ))}
    </div>
  );
}

function PriceBlock({
  backgroundColor,
  buttonColor,
  isSoldOut,
  promotionLabel,
  formattedPrice,
}: PriceBlockProps) {
  const translate = useTranslations('public.booking.hero');
  const accentColor = buttonColor || '#b8860b';

  return (
    <div
      className="mt-auto flex items-center justify-between rounded-xl p-2"
      style={{ backgroundColor: backgroundColor || '#fdf8f6' }}
    >
      <div
        className={`me-1 text-[10px] leading-tight font-bold tracking-wide uppercase ${isSoldOut ? 'text-red-500' : ''}`}
        style={isSoldOut ? {} : { color: accentColor }}
      >
        {isSoldOut ? translate('soldOut') : promotionLabel}
      </div>
      <div className="flex flex-col justify-center text-end">
        <span
          className="mb-0.5 text-[9px] leading-none"
          style={{ color: accentColor, opacity: 0.8 }}
        >
          {translate('priceFrom')}
        </span>
        <div className="flex items-baseline justify-end gap-0.5" style={{ color: accentColor }}>
          <span className="text-lg font-bold">
            {translate('priceValue', { price: formattedPrice })}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function MobileBookingHeader({
  trip,
  formattedStartDate,
  formattedEndDate,
  headerImageUrl,
  buttonColor,
  backgroundColor,
  modalConfig,
  isSoldOut,
  minPrice,
  formattedPrice,
}: MobileBookingHeaderProps) {
  const translate = useTranslations('public.booking.hero');
  const mobileTranslate = useTranslations('public.booking.mobile');
  const features = extractFeatures(modalConfig);
  const promotionLabel = modalConfig?.promotion_label || mobileTranslate('defaultPromotion');

  return (
    <div className="px-4 py-4">
      <div className="grid h-[280px] grid-cols-2 gap-3">
        <div className="relative z-10 h-full w-full overflow-hidden rounded-[22px] bg-white shadow-sm">
          <TripImage headerImageUrl={headerImageUrl} />
        </div>

        <div className="flex h-full flex-col justify-between overflow-hidden rounded-[22px] bg-white p-3 shadow-md">
          <div>
            <h1 className="mb-1 text-lg leading-tight font-bold">
              <bdi>{trip.trip_name}</bdi>
            </h1>
            <p className="mb-2 text-xs text-gray-500">
              {translate('dateRange', { start: formattedStartDate, end: formattedEndDate })}
            </p>
            <FeaturesList features={features} buttonColor={buttonColor} />
          </div>

          {minPrice > 0 && (
            <PriceBlock
              backgroundColor={backgroundColor}
              buttonColor={buttonColor}
              isSoldOut={isSoldOut}
              promotionLabel={promotionLabel}
              formattedPrice={formattedPrice}
            />
          )}
        </div>
      </div>
    </div>
  );
}
