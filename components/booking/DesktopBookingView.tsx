import Image from 'next/image';

import TabNavigation from '@/app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation';

export interface DesktopBookingViewProps {
  // Trip data
  trip: {
    id: string;
    reisnaam: string;
    startdatum: string;
    einddatum: string;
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
  modalConfig: any;

  // TabNavigation props
  longInfo: string | null;
  faq: any;
  flights: any[];
  accommodations: any[];
  transport: any[];
  activities: any[];
  personsConfig: any;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentProviders: any;
  roomtypes: any[];
  extras: any[];
  tripId: string;
  organisationId: string;
}

export default function DesktopBookingView({
  trip,
  formattedStartDate,
  formattedEndDate,
  durationDays,
  headerImageUrl,
  secondaryColor,
  textColor,
  backgroundColor,
  buttonColor,
  headerBackgroundColor,
  minPrice,
  formattedPrice,
  modalConfig,
  longInfo,
  faq,
  flights,
  accommodations,
  transport,
  activities,
  personsConfig,
  depositEnabled,
  depositPercentage,
  paymentProviders,
  roomtypes,
  extras,
  tripId,
  organisationId,
  isSoldOut = false,
}: DesktopBookingViewProps) {
  return (
    <>
      {/* OVERLAPPING SECTIE */}
      <div className="relative z-30 px-4 pt-8 pb-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-5">
          {/* 1. Omslagfoto (LINKS) - 60% breedte */}
          <div className="group relative h-[720px] overflow-hidden rounded-[32px] border border-gray-100/50 bg-white shadow-sm lg:col-span-3">
            {headerImageUrl ? (
              <Image
                src={headerImageUrl}
                alt="Omslagfoto"
                fill
                className="object-cover transition-transform duration-700 group-hover:scale-105"
                priority
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gray-200 text-gray-400">
                Geen afbeelding
              </div>
            )}
          </div>

          {/* 2. Reisinformatie Modal (RECHTS) - 40% breedte */}
          <div
            className="relative flex h-[720px] flex-col items-start justify-start overflow-hidden rounded-[32px] border border-gray-100/50 p-8 text-left shadow-sm transition-transform hover:scale-[1.01] lg:col-span-2"
            style={{ backgroundColor: secondaryColor || '#fff' }}
          >
            {/* 1. HEADER INFO (Titel, Datum, Dagen) */}
            <div className="relative z-10 mt-4 flex w-full shrink-0 flex-col gap-2">
              <h1 className="text-3xl leading-tight font-bold" style={{ color: textColor }}>
                {trip.reisnaam}
              </h1>

              <p className="text-lg font-medium" style={{ color: textColor }}>
                {formattedStartDate} t/m {formattedEndDate}
              </p>

              <p className="text-base opacity-80" style={{ color: textColor }}>
                ({durationDays} dagen)
              </p>
            </div>

            {/* 2. PRIJS LABEL BLOK (Promotie & Prijs) */}
            {minPrice > 0 && (
              <div
                className="relative z-10 mt-12 flex w-full shrink-0 items-start justify-between rounded-2xl p-6 shadow-sm"
                style={{ backgroundColor: backgroundColor }}
              >
                {/* LINKS: Promotie Label */}
                <div
                  className={`max-w-[55%] text-2xl leading-tight font-bold ${isSoldOut ? 'text-red-500' : ''}`}
                  style={isSoldOut ? {} : { color: buttonColor || textColor }}
                >
                  {isSoldOut
                    ? 'Uitverkocht'
                    : (modalConfig as any)?.promotion_label || 'Unieke reis'}
                </div>

                {/* RECHTS: Prijs Info */}
                <div className="flex shrink-0 flex-col items-end text-right">
                  <span
                    className="mb-0 text-lg font-bold opacity-80"
                    style={{ color: buttonColor || textColor }}
                  >
                    vanaf p.p.
                  </span>
                  <span className="text-4xl font-bold" style={{ color: buttonColor || textColor }}>
                    € {formattedPrice}
                  </span>
                </div>
              </div>
            )}

            {/* 3. FEATURES LIJST (Onderaan) */}
            <div className="relative z-10 mt-8 flex w-full flex-col gap-3 overflow-y-auto">
              {[1, 2, 3, 4, 5].map((num) => {
                // Data ophalen uit modalConfig
                const text = (modalConfig as any)?.[`text_field_${num}`];

                // Alleen tonen als er tekst is
                if (!text) {return null;}

                return (
                  <div key={num} className="flex items-start gap-3">
                    {/* Check Icon */}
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
                    {/* Tekst Veld */}
                    <span className="text-xl leading-snug" style={{ color: textColor }}>
                      {text}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigatie en Content */}
      <TabNavigation
        buttonColor={buttonColor}
        longInfo={longInfo}
        faq={faq}
        textColor={textColor}
        startDate={trip.startdatum}
        endDate={trip.einddatum}
        headerBackgroundColor={headerBackgroundColor}
        backgroundColor={backgroundColor}
        secondaryColor={secondaryColor}
        flights={flights}
        accommodations={accommodations}
        transport={transport}
        activities={activities}
        personsConfig={personsConfig}
        tripName={trip.reisnaam}
        durationDays={durationDays}
        depositEnabled={depositEnabled}
        depositPercentage={depositPercentage}
        paymentProviders={paymentProviders}
        roomtypes={roomtypes}
        extras={extras}
        tripId={tripId}
        organisationId={organisationId}
        isVolgeboekt={isSoldOut}
      />
    </>
  );
}
