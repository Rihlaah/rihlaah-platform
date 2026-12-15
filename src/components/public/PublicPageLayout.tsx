'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';

import type { ReactNode } from 'react';

interface PublicPageLayoutProps {
  settings: {
    branding_primary_color?: string | null;
    branding_header_background_color?: string | null;
    branding_background_color?: string | null;
    branding_logo_url?: string | null;
  };
  organization: {
    company_name?: string | null;
    email?: string | null;
    phone?: string | null;
  };
  children: ReactNode;
  maxWidth?: string;
  hideFooter?: boolean;
  useWhiteCard?: boolean;
  // Card #703: only the default public pages offer a language choice; a page
  // of an organisation's own template stays Dutch (see isLanguageChoiceOffered).
  showLanguageSwitcher?: boolean;
}

function MobileHeader({
  logoUrl,
  organizationName,
  headerBackgroundColor,
}: {
  logoUrl: string | undefined | null;
  organizationName: string;
  headerBackgroundColor: string;
}) {
  const translate = useTranslations('public.layout');
  return (
    <header
      className="relative z-0 flex h-[260px] w-full items-start justify-center pt-8 shadow-md lg:hidden"
      style={{ backgroundColor: headerBackgroundColor }}
    >
      {logoUrl ? (
        <div className="relative h-16 w-48">
          <Image
            src={logoUrl}
            alt={translate('logoAlt', { name: organizationName })}
            fill
            className="object-contain"
            priority
          />
        </div>
      ) : (
        <h1 className="mt-4 text-xl font-bold text-gray-900"><bdi>{organizationName}</bdi></h1>
      )}
    </header>
  );
}

function DesktopHeader({
  logoUrl,
  organizationName,
  headerBackgroundColor,
}: {
  logoUrl: string | undefined | null;
  organizationName: string;
  headerBackgroundColor: string;
}) {
  const translate = useTranslations('public.layout');
  return (
    <header
      className="relative z-0 hidden w-full shadow-md lg:block lg:h-[600px]"
      style={{ backgroundColor: headerBackgroundColor }}
    >
      <div className="w-full px-4 pt-6 sm:px-6 lg:px-12">
        <div className="ms-12 flex justify-start">
          {logoUrl ? (
            <div className="relative h-48 w-[450px]">
              <Image
                src={logoUrl}
                alt={translate('logoAlt', { name: organizationName })}
                fill
                className="object-contain object-left rtl:object-right"
                priority
              />
            </div>
          ) : (
            <h1 className="text-2xl font-bold text-gray-900"><bdi>{organizationName}</bdi></h1>
          )}
        </div>
      </div>
    </header>
  );
}

function PageFooter({
  headerBackgroundColor,
  organizationName,
  email,
  phone,
}: {
  headerBackgroundColor: string;
  organizationName: string;
  email?: string | null;
  phone?: string | null;
}) {
  const translate = useTranslations('public.layout');
  return (
    <footer className="mt-auto w-full px-4 py-8" style={{ backgroundColor: headerBackgroundColor }}>
      <div className="container mx-auto">
        <div className="text-center">
          <p className="mb-4 font-medium text-gray-700">
            &copy; {new Date().getFullYear()} {organizationName}
          </p>
          <div className="flex flex-wrap justify-center gap-6 text-sm text-gray-600">
            <a href="#" className="hover:underline">
              {translate('terms')}
            </a>
            <span className="text-gray-400">&bull;</span>
            <a href="#" className="hover:underline">
              {translate('privacy')}
            </a>
            {email && (
              <>
                <span className="text-gray-400">&bull;</span>
                <a href={`mailto:${email}`} className="hover:underline">
                  {translate('contact')}
                </a>
              </>
            )}
            {phone && (
              <>
                <span className="text-gray-400">&bull;</span>
                <a href={`tel:${phone}`} dir="ltr" className="hover:underline">
                  {phone}
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}

function LanguageSwitcherCorner() {
  return (
    <div className="absolute end-2 top-2 z-20 lg:end-4 lg:top-4">
      <LanguageSwitcher />
    </div>
  );
}

function resolvePageStyle(settings: PublicPageLayoutProps['settings']) {
  return {
    backgroundColor: settings.branding_background_color || '#f3f4f6',
    headerBackgroundColor: settings.branding_header_background_color || '#ffffff',
    logoUrl: settings.branding_logo_url,
  };
}

export default function PublicPageLayout({
  settings,
  organization,
  children,
  maxWidth = 'max-w-4xl',
  hideFooter = false,
  useWhiteCard = true,
  showLanguageSwitcher = false,
}: PublicPageLayoutProps) {
  const { backgroundColor, headerBackgroundColor, logoUrl } = resolvePageStyle(settings);
  const organizationName = organization.company_name || 'Rihlaah';

  return (
    <div className="relative flex min-h-screen flex-col" style={{ backgroundColor }}>
      {showLanguageSwitcher && <LanguageSwitcherCorner />}
      <MobileHeader
        logoUrl={logoUrl}
        organizationName={organizationName}
        headerBackgroundColor={headerBackgroundColor}
      />
      <DesktopHeader
        logoUrl={logoUrl}
        organizationName={organizationName}
        headerBackgroundColor={headerBackgroundColor}
      />

      <main className="relative z-10 flex-1 px-4 pb-8">
        <div className={`${maxWidth} mx-auto -mt-[140px] lg:-mt-[380px]`}>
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
          organizationName={organizationName}
          email={organization.email}
          phone={organization.phone}
        />
      )}
    </div>
  );
}
