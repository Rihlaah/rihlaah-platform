import Image from 'next/image'
import Link from 'next/link'

import PublicPageLayout from '@/components/public/PublicPageLayout'

interface BookingNotFoundProps {
  organisation: {
    bedrijfsnaam: string
    website?: string | null
  }
  branding: {
    branding_background_color?: string | null
    branding_header_background_color?: string | null
    branding_logo_url?: string | null
    branding_button_color?: string | null
  }
}

export default function BookingNotFound({ organisation, branding }: BookingNotFoundProps) {
  // Map branding naar settings formaat voor PublicPageLayout
  const settings = {
    branding_primary_color: branding.branding_button_color,
    branding_header_background_color: branding.branding_header_background_color,
    branding_background_color: branding.branding_background_color,
    branding_logo_url: branding.branding_logo_url,
  }

  const buttonColor = branding.branding_button_color || '#000000'

  return (
    <PublicPageLayout
      settings={settings}
      organisation={{
        bedrijfsnaam: organisation.bedrijfsnaam,
        email: null, // Niet beschikbaar in deze props
        telefoon: null // Niet beschikbaar in deze props
      }}
      maxWidth="max-w-3xl"
      useWhiteCard={true}
    >
      <div className="flex flex-col items-center text-center px-4 py-8 md:py-12">
        <h1 className="text-3xl md:text-5xl font-bold text-gray-900 mb-4 md:mb-6">
          Pagina niet gevonden..
        </h1>

        <p className="text-lg text-gray-600 mb-8 max-w-xl mx-auto leading-relaxed">
          Er is iets misgegaan. De pagina die je probeert te bezoeken bestaat niet (meer). 
          Ga terug naar de pagina waar je vandaan kwam, of neem contact op met je reisorganisatie.
        </p>

        {organisation.website && (
          <div className="mb-12">
            <Link 
              href={organisation.website}
              className="inline-block px-8 py-3 rounded-xl font-bold text-white hover:opacity-90 transition-opacity shadow-md"
              style={{ backgroundColor: buttonColor }}
            >
              Ga naar website
            </Link>
          </div>
        )}

        {/* Afbeelding */}
        <div className="relative w-full max-w-md h-64 md:h-80">
          <Image 
            src="/illustrations/404-PageNotFound.png"
            alt="Pagina niet gevonden"
            fill
            className="object-contain"
            priority
          />
        </div>
      </div>
    </PublicPageLayout>
  )
}

