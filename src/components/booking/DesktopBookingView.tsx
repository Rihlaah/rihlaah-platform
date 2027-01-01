import Image from 'next/image';
import { useTranslations } from 'next-intl';

import type { TripTextItem } from '@/lib/booking-settings/trip-text-items';
import type { PersonTypeConfig } from '@/lib/types/person-type';

import TabNavigation from '@/app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation';

interface ModalConfig {
  promotion_label?: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  text_field_4?: string;
  text_field_5?: string;
  [key: string]: string | undefined;
}

export interface BookingRoomType {
  id: string;
  room_type?: string;
  is_bookable?: boolean;
  price_per_person?: number;
  places?: number;
  [key: string]: unknown;
}

export interface BookingExtra {
  id?: string;
  code?: string;
  name?: string;
  is_active?: boolean;
  price_per_person?: number;
  unit_price?: number;
  category?: string | null;
  max_per_person?: number | null;
  [key: string]: unknown;
}

export interface BookingAccommodation {
  check_in_date?: string;
  first_night_date?: string | null;
  city?: string;
  hotel_name?: string;
  /** Card #802: set when an upgrade hotel can be booked for this stay. */
  upgrade_hotel_name?: string;
  [key: string]: unknown;
}

export interface PaymentProviders {
  online?: boolean;
  ideal?: boolean;
  IDEAL?: boolean;
  ideal_payment?: boolean;
  bancontact?: boolean;
  Bancontact?: boolean;
  bancontact_payment?: boolean;
  credit_card?: boolean;
  credit_debit?: boolean;
  creditcard?: boolean;
  credit__debetkaarten__eer_?: boolean;
  cash?: boolean;
  contant_betaling?: boolean;
  contante_betaling?: boolean;
  [key: string]: boolean | undefined;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface DesktopBookingViewProps {
  // Trip data
  trip: {
    id: string;
    trip_name: string;
    start_date: string;
    end_date: string;
  };
  isSoldOut?: boolean;
  formattedStartDate: string;
  formattedEndDate: string;
  durationDays: number;

  // Branding & styling
  headerImageUrl: string | null;
  secondaryColor: string;
  textColor: string;
  backgroundColor: string;
  buttonColor: string | null;
  headerBackgroundColor: string;

  // Pricing
  minPrice: number;
  formattedPrice: string;

  // Config
  modalConfig: ModalConfig;
  texts?: TripTextItem[];

  // TabNavigation props
  longInfo: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  faq: any;
  flights: Record<string, unknown>[];
  accommodations: BookingAccommodation[];
  transport: Record<string, unknown>[];
  activities: Record<string, unknown>[];
  personTypes: PersonTypeConfig[];
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentProviders: PaymentProviders;
  roomtypes: BookingRoomType[];
  extras: BookingExtra[];
  tripId: string;
  tripSlug: string;
  organizationId: string;
}

function CoverImage({ headerImageUrl }: { headerImageUrl: string | null }) {
  const translate = useTranslations('public.booking.hero');
  return (
    <div className="group relative h-[720px] overflow-hidden rounded-[32px] border border-gray-100/50 bg-white shadow-sm lg:col-span-3">
      {headerImageUrl ? (
        <Image
          src={headerImageUrl}
          alt={translate('coverAlt')}
          fill
          className="object-cover transition-transform duration-700 group-hover:scale-105"
          priority
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gray-200 text-gray-400">
          {translate('noImage')}
        </div>
      )}
    </div>
  );
}

function PromotionLabel({
  isSoldOut,
  modalConfig,
  buttonColor,
  textColor,
}: {
  isSoldOut: boolean;
  modalConfig: ModalConfig;
  buttonColor: string | null;
  textColor: string;
}) {
  const translate = useTranslations('public.booking.hero');
  return (
    <div
      className={`max-w-[55%] text-2xl leading-tight font-bold ${isSoldOut ? 'text-red-500' : ''}`}
      style={isSoldOut ? {} : { color: buttonColor || textColor }}
    >
      {isSoldOut
        ? translate('soldOut')
        : modalConfig?.promotion_label || translate('defaultPromotion')}
    </div>
  );
}

function PriceDisplay({
  buttonColor,
  textColor,
  formattedPrice,
}: {
  buttonColor: string | null;
  textColor: string;
  formattedPrice: string;
}) {
  const translate = useTranslations('public.booking.hero');
  return (
    <div className="flex shrink-0 flex-col items-end text-end">
      <span
        className="mb-0 text-lg font-bold opacity-80"
        style={{ color: buttonColor || textColor }}
      >
        {translate('priceFrom')}
      </span>
      <span className="text-4xl font-bold" style={{ color: buttonColor || textColor }}>
        {translate('priceValue', { price: formattedPrice })}
      </span>
    </div>
  );
}

function FeaturesList({
  modalConfig,
  buttonColor,
  textColor,
}: {
  modalConfig: ModalConfig;
  buttonColor: string | null;
  textColor: string;
}) {
  const fieldKeys = [1, 2, 3, 4, 5] as const;

  return (
    <div className="relative z-10 mt-8 flex w-full flex-col gap-3 overflow-y-auto">
      {fieldKeys.map((num) => {
        const text = modalConfig?.[`text_field_${num}`];
        if (!text) {
          return null;
        }

        return (
          <div key={num} className="flex items-start gap-3">
            <div className="mt-1 shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-6 w-6"
                style={{ color: buttonColor || '#000' }}
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <span className="text-xl leading-snug" style={{ color: textColor }}>
              {text}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TripDetails({
  trip,
  formattedStartDate,
  formattedEndDate,
  durationDays,
  textColor,
}: {
  trip: DesktopBookingViewProps['trip'];
  formattedStartDate: string;
  formattedEndDate: string;
  durationDays: number;
  textColor: string;
}) {
  const translate = useTranslations('public.booking.hero');
  return (
    <div className="relative z-10 mt-4 flex w-full shrink-0 flex-col gap-2">
      <h1 className="text-3xl leading-tight font-bold" style={{ color: textColor }}>
        <bdi>{trip.trip_name}</bdi>
      </h1>
      <p className="text-lg font-medium" style={{ color: textColor }}>
        {translate('dateRange', { start: formattedStartDate, end: formattedEndDate })}
      </p>
      <p className="text-base opacity-80" style={{ color: textColor }}>
        {translate('duration', { count: durationDays })}
      </p>
    </div>
  );
}

function PriceCard({
  isSoldOut,
  modalConfig,
  buttonColor,
  textColor,
  backgroundColor,
  formattedPrice,
}: {
  isSoldOut: boolean;
  modalConfig: ModalConfig;
  buttonColor: string | null;
  textColor: string;
  backgroundColor: string;
  formattedPrice: string;
}) {
  return (
    <div
      className="relative z-10 mt-12 flex w-full shrink-0 items-start justify-between rounded-2xl p-6 shadow-sm"
      style={{ backgroundColor }}
    >
      <PromotionLabel
        isSoldOut={isSoldOut}
        modalConfig={modalConfig}
        buttonColor={buttonColor}
        textColor={textColor}
      />
      <PriceDisplay
        buttonColor={buttonColor}
        textColor={textColor}
        formattedPrice={formattedPrice}
      />
    </div>
  );
}

interface TripInfoPanelProps {
  trip: DesktopBookingViewProps['trip'];
  formattedStartDate: string;
  formattedEndDate: string;
  durationDays: number;
  secondaryColor: string;
  textColor: string;
  backgroundColor: string;
  buttonColor: string | null;
  minPrice: number;
  formattedPrice: string;
  modalConfig: ModalConfig;
  isSoldOut: boolean;
}

function TripInfoPanel(props: TripInfoPanelProps) {
  return (
    <div
      className="relative flex h-[720px] flex-col items-start justify-start overflow-hidden rounded-[32px] border border-gray-100/50 p-8 text-start shadow-sm transition-transform hover:scale-[1.01] lg:col-span-2"
      style={{ backgroundColor: props.secondaryColor || '#fff' }}
    >
      <TripDetails
        trip={props.trip}
        formattedStartDate={props.formattedStartDate}
        formattedEndDate={props.formattedEndDate}
        durationDays={props.durationDays}
        textColor={props.textColor}
      />
      {props.minPrice > 0 && (
        <PriceCard
          isSoldOut={props.isSoldOut}
          modalConfig={props.modalConfig}
          buttonColor={props.buttonColor}
          textColor={props.textColor}
          backgroundColor={props.backgroundColor}
          formattedPrice={props.formattedPrice}
        />
      )}
      <FeaturesList
        modalConfig={props.modalConfig}
        buttonColor={props.buttonColor}
        textColor={props.textColor}
      />
    </div>
  );
}

function HeroSection({
  isSoldOut,
  ...rest
}: Omit<DesktopBookingViewProps, 'isSoldOut'> & { isSoldOut: boolean }) {
  return (
    <div className="relative z-30 px-4 pt-8 pb-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-5">
        <CoverImage headerImageUrl={rest.headerImageUrl} />
        <TripInfoPanel
          trip={rest.trip}
          formattedStartDate={rest.formattedStartDate}
          formattedEndDate={rest.formattedEndDate}
          durationDays={rest.durationDays}
          secondaryColor={rest.secondaryColor}
          textColor={rest.textColor}
          backgroundColor={rest.backgroundColor}
          buttonColor={rest.buttonColor}
          minPrice={rest.minPrice}
          formattedPrice={rest.formattedPrice}
          modalConfig={rest.modalConfig}
          isSoldOut={isSoldOut}
        />
      </div>
    </div>
  );
}

export default function DesktopBookingView(props: DesktopBookingViewProps) {
  const { isSoldOut = false, ...rest } = props;

  return (
    <>
      <HeroSection isSoldOut={isSoldOut} {...rest} />
      <TabNavigation
        buttonColor={rest.buttonColor}
        longInfo={rest.longInfo}
        faq={rest.faq}
        textColor={rest.textColor}
        startDate={rest.trip.start_date}
        endDate={rest.trip.end_date}
        headerBackgroundColor={rest.headerBackgroundColor}
        backgroundColor={rest.backgroundColor}
        secondaryColor={rest.secondaryColor}
        flights={rest.flights}
        accommodations={rest.accommodations}
        transport={rest.transport}
        activities={rest.activities}
        personTypes={rest.personTypes}
        tripName={rest.trip.trip_name}
        durationDays={rest.durationDays}
        depositEnabled={rest.depositEnabled}
        depositPercentage={rest.depositPercentage}
        paymentProviders={rest.paymentProviders}
        roomtypes={rest.roomtypes}
        extras={rest.extras}
        tripId={rest.tripId}
        tripSlug={rest.tripSlug}
        texts={rest.texts}
        organizationId={rest.organizationId}
        isVolgeboekt={isSoldOut}
      />
    </>
  );
}
