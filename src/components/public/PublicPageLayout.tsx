'use client';

import Image from 'next/image';

import type { ReactNode } from 'react';

interface PublicPageLayoutProps {
  settings: {
    branding_primary_color?: string | null;
    branding_header_background_color?: string | null;
    branding_background_color?: string | null;
    branding_logo_url?: string | null;
  };
  organisation: {
    bedrijfsnaam?: string | null;
    email?: string | null;
    telefoon?: string | null;
  };
  children: ReactNode;
  maxWidth?: string;
  hideFooter?: boolean;
  useWhiteCard?: boolean;
}

function MobileHeader({
  logoUrl,
  organisationName,
  headerBackgroundColor,
}: {
  logoUrl: string | undefined | null;
  organisationName: string;
  headerBackgroundColor: string;
}) {
  return (
    <header
      className="relative z-0 flex h-[260px] w-full items-start justify-center pt-8 shadow-md lg:hidden"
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
        <h1 className="mt-4 text-xl font-bold text-gray-900">{organisationName}</h1>
      )}
    </header>
  );
}

function DesktopHeader({
  logoUrl,
  organisationName,
  headerBackgroundColor,
}: {
  logoUrl: string | undefined | null;
  organisationName: string;
  headerBackgroundColor: string;
}) {
  return (
    <header
      className="relative z-0 hidden w-full shadow-md lg:block lg:h-[600px]"
      style={{ backgroundColor: headerBackgroundColor }}
    >
      <div className="w-full px-4 pt-6 sm:px-6 lg:px-12">
        <div className="ml-12 flex justify-start">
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
            <h1 className="text-2xl font-bold text-gray-900">{organisationName}</h1>
          )}
        </div>
      </div>
    </header>
  );
}

function PageFooter({
  headerBackgroundColor,
  organisationName,
  email,
  telefoon,
}: {
  headerBackgroundColor: string;
  organisationName: string;
  email?: string | null;
  telefoon?: string | null;
}) {
  return (
    <footer className="mt-auto w-full px-4 py-8" style={{ backgroundColor: headerBackgroundColor }}>
      <div className="container mx-auto">
        <div className="text-center">
          <p className="mb-4 font-medium text-gray-700">
            &copy; {new Date().getFullYear()} {organisationName}
          </p>
          <div className="flex flex-wrap justify-center gap-6 text-sm text-gray-600">
            <a href="#" className="hover:underline">
              Algemene Voorwaarden
            </a>
            <span className="text-gray-400">&bull;</span>
            <a href="#" className="hover:underline">
              Privacybeleid
            </a>
            {email && (
              <>
                <span className="text-gray-400">&bull;</span>
                <a href={`mailto:${email}`} className="hover:underline">
                  Contact
                </a>
              </>
            )}
            {telefoon && (
              <>
                <span className="text-gray-400">&bull;</span>
                <a href={`tel:${telefoon}`} className="hover:underline">
                  {telefoon}
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function PublicPageLayout({
  settings,
  organisation,
  children,
  maxWidth = 'max-w-4xl',
  hideFooter = false,
  useWhiteCard = true,
}: PublicPageLayoutProps) {
  const backgroundColor = settings.branding_background_color || '#f3f4f6';
  const headerBackgroundColor = settings.branding_header_background_color || '#ffffff';
  const logoUrl = settings.branding_logo_url;
  const organisationName = organisation.bedrijfsnaam || 'Rihlaah';

  return (
    <div className="flex min-h-screen flex-col" style={{ backgroundColor }}>
      <MobileHeader
        logoUrl={logoUrl}
        organisationName={organisationName}
        headerBackgroundColor={headerBackgroundColor}
      />
      <DesktopHeader
        logoUrl={logoUrl}
        organisationName={organisationName}
        headerBackgroundColor={headerBackgroundColor}
      />

      <main className="relative z-10 flex-1 px-4 pb-8">
        <div className={`${maxWidth} mx-auto -mt-[140px] lg:-mt-[500px]`}>
          <div
            className={
              useWhiteCard ? 'overflow-hidden rounded-xl bg-white shadow-xl' : 'bg-transparent'
            }
          >
            {children}
          </div>
        </div>
      </main>

      {!hideFooter && (
        <PageFooter
          headerBackgroundColor={headerBackgroundColor}
          organisationName={organisationName}
          email={organisation.email}
          telefoon={organisation.telefoon}
        />
      )}
    </div>
  );
}
