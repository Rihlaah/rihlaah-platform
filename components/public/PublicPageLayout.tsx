'use client'

import Image from 'next/image'

import type { ReactNode } from 'react'

interface PublicPageLayoutProps {
  settings: {
    branding_primary_color?: string | null
    branding_header_background_color?: string | null
    branding_background_color?: string | null
    branding_logo_url?: string | null
  }
  organisation: {
    bedrijfsnaam?: string | null
    email?: string | null
    telefoon?: string | null
  }
  children: ReactNode
  maxWidth?: string
  hideFooter?: boolean
  useWhiteCard?: boolean
}

export default function PublicPageLayout({
  settings,
  organisation,
  children,
  maxWidth = 'max-w-4xl',
  hideFooter = false,
  useWhiteCard = true,
}: PublicPageLayoutProps) {
  // Default colors if not provided
  const backgroundColor = settings.branding_background_color || '#f3f4f6'
  const headerBackgroundColor = settings.branding_header_background_color || '#ffffff'
  const logoUrl = settings.branding_logo_url
  const organisationName = organisation.bedrijfsnaam || 'Rihlaah'

  return (
    <div 
      className="min-h-screen flex flex-col"
      style={{ backgroundColor }}
    >
      {/* MOBIELE HEADER (Tot lg) */}
      <header 
        className="lg:hidden w-full h-[260px] shadow-md relative z-0 flex items-start justify-center pt-8"
        style={{ backgroundColor: headerBackgroundColor }}
      >
        {logoUrl ? (
          <div className="relative h-16 w-48">
            <Image
              src={logoUrl}
              alt={`${organisationName} Logo`}
              fill
              className="object-contain"
              priority
            />
          </div>
        ) : (
          <h1 className="text-xl font-bold text-gray-900 mt-4">
            {organisationName}
          </h1>
        )}
      </header>

      {/* DESKTOP HEADER (Vanaf lg) - ONGEWIJZIGD */}
      <header 
        className="hidden lg:block w-full lg:h-[600px] shadow-md relative z-0"
        style={{ backgroundColor: headerBackgroundColor }}
      >
        <div className="w-full px-4 sm:px-6 lg:px-12 pt-6">
          <div className="flex justify-start ml-12">
            {logoUrl ? (
              <div className="relative h-64 w-[600px]">
                <Image
                  src={logoUrl}
                  alt={`${organisationName} Logo`}
                  fill
                  className="object-contain object-left"
                  priority
                />
              </div>
            ) : (
              <h1 className="text-2xl font-bold text-gray-900">
                {organisationName}
              </h1>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 px-4 pb-8 relative z-10">
        <div className={`${maxWidth} mx-auto -mt-[140px] lg:-mt-[500px]`}>
          <div className={useWhiteCard ? "bg-white rounded-xl shadow-xl overflow-hidden" : "bg-transparent"}>
            {children}
          </div>
        </div>
      </main>

      {/* Footer */}
      {!hideFooter && (
        <footer 
          className="w-full mt-auto py-8 px-4"
          style={{ backgroundColor: headerBackgroundColor }}
        >
          <div className="container mx-auto">
            <div className="text-center">
              <p className="text-gray-700 font-medium mb-4">
                &copy; {new Date().getFullYear()} {organisationName}
              </p>
              <div className="flex gap-6 text-sm text-gray-600 justify-center flex-wrap">
                <a 
                  href="#" 
                  className="hover:underline"
                >
                  Algemene Voorwaarden
                </a>
                <span className="text-gray-400">•</span>
                <a 
                  href="#" 
                  className="hover:underline"
                >
                  Privacybeleid
                </a>
                {organisation.email && (
                  <>
                    <span className="text-gray-400">•</span>
                    <a 
                      href={`mailto:${organisation.email}`}
                      className="hover:underline"
                    >
                      Contact
                    </a>
                  </>
                )}
                {organisation.telefoon && (
                  <>
                    <span className="text-gray-400">•</span>
                    <a 
                      href={`tel:${organisation.telefoon}`}
                      className="hover:underline"
                    >
                      {organisation.telefoon}
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        </footer>
      )}
    </div>
  )
}

