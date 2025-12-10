import Image from 'next/image'
import Link from 'next/link'
import { Roboto } from 'next/font/google'

const roboto = Roboto({ 
  subsets: ['latin'], 
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
})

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
  const backgroundColor = branding.branding_background_color || '#f3efe9'
  const headerBackgroundColor = branding.branding_header_background_color || '#000000'
  const logoUrl = branding.branding_logo_url || null
  const buttonColor = branding.branding_button_color || '#000000'

  return (
    <div 
      className={`h-screen overflow-hidden flex flex-col w-full ${roboto.className}`}
      style={{ backgroundColor }}
    >
      {/* 1. HEADER */}
      <header className="relative w-full z-0">
        {/* 1. Main Header Area */}
        <div 
          className="w-full h-[600px] flex items-start justify-start pl-8 pt-12 md:pl-20 md:pt-16"
          style={{ backgroundColor: headerBackgroundColor }}
        >
          {/* Logo */}
          {logoUrl && (
            <div className="relative w-52 h-20 md:w-64 md:h-[104px]">
              <Image 
                src={logoUrl}
                alt="Organisation Logo"
                fill
                className="object-contain object-left"
                priority
              />
            </div>
          )}
        </div>

        {/* 2. De SVG Curve */}
        <div className="w-full overflow-hidden leading-[0] -mt-[1px]">
          <svg
            className="relative block w-[calc(100%+1.3px)] h-[150px]" 
            data-name="Layer 1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1200 150"
            preserveAspectRatio="none"
          >
            <path
              d="M0,0 L1200,0 L1200,20 Q600,150 0,20 Z"
              style={{ fill: headerBackgroundColor }}
            ></path>
          </svg>
        </div>
      </header>

      {/* 2. MAIN CONTENT */}
      <main className="flex-1 flex flex-col relative min-h-0">
        {/* Text Block */}
        <div className="w-full text-center z-10 -mt-16 md:-mt-20">
          <div className="flex flex-col items-center">
            {/* Title */}
            <h1 className="text-5xl md:text-6xl font-bold text-gray-900 mb-4">
              Pagina niet gevonden..
            </h1>

            {/* Description */}
            <p className="text-xl md:text-2xl text-gray-600 mb-6 max-w-2xl mx-auto">
              Er is iets misgegaan. De pagina die je probeert te bezoeken bestaat niet (meer). Ga terug naar de pagina waar je vandaan kwam, of neem contact op met je reisorganisatie.
            </p>

            {/* CTA Button */}
            {organisation.website && (
              <div>
                <Link 
                  href={organisation.website}
                  className="inline-block px-8 py-4 rounded-xl font-bold text-lg text-white hover:brightness-95 transition shadow-lg"
                  style={{ backgroundColor: buttonColor }}
                >
                  Ga naar website
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* 404 Image Container */}
        <div className="flex-1 w-full relative min-h-0">
          <Image 
            src="/404-PageNotFound.png"
            alt="Pagina niet gevonden"
            fill
            className="object-contain object-bottom"
            priority
          />
        </div>
      </main>

      {/* 3. FOOTER */}
      <footer 
        className="w-full h-[200px] flex flex-col items-center justify-center text-white relative z-10 mt-auto"
        style={{ backgroundColor: headerBackgroundColor }}
      >
        <div className="text-center opacity-90">
          <p className="font-medium mb-4 text-lg">&copy; {new Date().getFullYear()} {organisation.bedrijfsnaam}</p>
          <div className="flex gap-6 text-sm opacity-70 justify-center">
            <span className="hover:underline cursor-pointer">Algemene Voorwaarden</span>
            <span>•</span>
            <span className="hover:underline cursor-pointer">Privacybeleid</span>
            <span>•</span>
            <span className="hover:underline cursor-pointer">Contact</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

