import Image from 'next/image'
import TabNavigation from '@/app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation'

export interface DesktopBookingViewProps {
  // Trip data
  trip: {
    id: string
    reisnaam: string
    startdatum: string
    einddatum: string
    is_volgeboekt?: boolean
  }
  formattedStartDate: string
  formattedEndDate: string
  durationDays: number
  
  // Branding & styling
  headerImageUrl: string | null
  secondaryColor: string
  textColor: string
  backgroundColor: string
  buttonColor: string | null
  headerBackgroundColor: string
  
  // Pricing
  minPrice: number
  formattedPrice: string
  
  // Config
  modalConfig: any
  
  // TabNavigation props
  longInfo: string | null
  faq: any
  flights: any[]
  accommodations: any[]
  transport: any[]
  activities: any[]
  personsConfig: any
  depositEnabled: boolean
  depositPercentage: number | null
  paymentProviders: any
  roomtypes: any[]
  extras: any[]
  tripId: string
  organisationId: string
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
}: DesktopBookingViewProps) {
  return (
    <>
      {/* OVERLAPPING SECTIE */}
      <div className="px-4 sm:px-6 lg:px-8 relative z-30 pt-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-stretch">
          
          {/* 1. Omslagfoto (LINKS) - 60% breedte */}
          <div className="lg:col-span-3 h-[720px] rounded-[32px] shadow-sm border border-gray-100/50 overflow-hidden relative group bg-white">
            {headerImageUrl ? (
              <Image 
                src={headerImageUrl}
                alt="Omslagfoto"
                fill
                className="object-cover transition-transform duration-700 group-hover:scale-105"
                priority
              />
            ) : (
              <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-400">
                Geen afbeelding
              </div>
            )}
          </div>

          {/* 2. Reisinformatie Modal (RECHTS) - 40% breedte */}
          <div 
            className="lg:col-span-2 h-[720px] rounded-[32px] shadow-sm border border-gray-100/50 p-8 flex flex-col justify-start items-start text-left transition-transform hover:scale-[1.01] relative overflow-hidden"
            style={{ backgroundColor: secondaryColor || '#fff' }}
          >
            {/* 1. HEADER INFO (Titel, Datum, Dagen) */}
            <div className="flex flex-col gap-2 w-full mt-4 relative z-10 shrink-0">
               <h1 
                 className="text-3xl font-bold leading-tight"
                 style={{ color: textColor }}
               >
                 {trip.reisnaam}
               </h1>
               
               <p 
                 className="text-lg font-medium"
                 style={{ color: textColor }}
               >
                 {formattedStartDate} t/m {formattedEndDate}
               </p>
               
               <p 
                 className="text-base opacity-80"
                 style={{ color: textColor }}
               >
                 ({durationDays} dagen)
               </p>
            </div>

            {/* 2. PRIJS LABEL BLOK (Promotie & Prijs) */}
            {minPrice > 0 && (
              <div 
                className="w-full rounded-2xl p-6 flex justify-between items-start mt-12 shadow-sm relative z-10 shrink-0"
                style={{ backgroundColor: backgroundColor }}
              >
                {/* LINKS: Promotie Label */}
                <div 
                  className={`font-bold text-2xl leading-tight max-w-[55%] ${trip.is_volgeboekt ? 'text-red-500' : ''}`}
                  style={trip.is_volgeboekt ? {} : { color: buttonColor || textColor }}
                >
                  {trip.is_volgeboekt ? "Uitverkocht" : ((modalConfig as any)?.promotion_label || "Unieke reis")}
                </div>

                {/* RECHTS: Prijs Info */}
                <div className="text-right flex flex-col items-end shrink-0">
                   <span 
                     className="text-lg font-bold opacity-80 mb-0"
                     style={{ color: buttonColor || textColor }}
                   >
                     vanaf p.p.
                   </span>
                   <span 
                     className="text-4xl font-bold"
                     style={{ color: buttonColor || textColor }}
                   >
                     € {formattedPrice}
                   </span>
                </div>
              </div>
            )}

            {/* 3. FEATURES LIJST (Onderaan) */}
            <div className="flex flex-col gap-3 mt-8 w-full relative z-10 overflow-y-auto">
              {[1, 2, 3, 4, 5].map((num) => {
                // Data ophalen uit modalConfig
                const text = (modalConfig as any)?.[`text_field_${num}`];
                
                // Alleen tonen als er tekst is
                if (!text) return null;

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
                         className="w-6 h-6"
                         style={{ color: buttonColor || '#000' }}
                       >
                         <polyline points="20 6 9 17 4 12" />
                       </svg>
                     </div>
                     {/* Tekst Veld */}
                     <span 
                       className="text-xl leading-snug"
                       style={{ color: textColor }}
                     >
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
        isVolgeboekt={trip.is_volgeboekt}
      />
    </>
  )
}

