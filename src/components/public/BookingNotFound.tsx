import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import PublicPageLayout from '@/components/public/PublicPageLayout';

interface BookingNotFoundProps {
  // Card #703: true on a default page; an organisation's own template stays Dutch.
  showLanguageSwitcher?: boolean;
  organization: {
    company_name: string;
    website?: string | null;
  };
  branding: {
    branding_background_color?: string | null;
    branding_header_background_color?: string | null;
    branding_logo_url?: string | null;
    branding_button_color?: string | null;
  };
}

function mapBrandingToSettings(branding: BookingNotFoundProps['branding']) {
  return {
    branding_primary_color: branding.branding_button_color,
    branding_header_background_color: branding.branding_header_background_color,
    branding_background_color: branding.branding_background_color,
    branding_logo_url: branding.branding_logo_url,
  };
}

function WebsiteLink({ website, buttonColor }: { website: string; buttonColor: string }) {
  const translate = useTranslations('public.notFound');
  return (
    <div className="mb-12">
      <Link
        href={website}
        className="inline-block rounded-xl px-8 py-3 font-bold text-white shadow-md transition-opacity hover:opacity-90"
        style={{ backgroundColor: buttonColor }}
      >
        {translate('goToWebsite')}
      </Link>
    </div>
  );
}

export default function BookingNotFound({
  organization,
  branding,
  showLanguageSwitcher = false,
}: BookingNotFoundProps) {
  const translate = useTranslations('public.notFound');
  const settings = mapBrandingToSettings(branding);
  const buttonColor = branding.branding_button_color || '#000000';

  return (
    <PublicPageLayout
      settings={settings}
      organization={{
        company_name: organization.company_name,
        email: null,
        phone: null,
      }}
      maxWidth="max-w-3xl"
      useWhiteCard={true}
      showLanguageSwitcher={showLanguageSwitcher}
    >
      <div className="flex flex-col items-center px-4 py-8 text-center md:py-12">
        <h1 className="mb-4 text-3xl font-bold text-gray-900 md:mb-6 md:text-5xl">
          {translate('title')}
        </h1>

        <p className="mx-auto mb-8 max-w-xl text-lg leading-relaxed text-gray-600">
          {translate('body')}
        </p>

        {organization.website && (
          <WebsiteLink website={organization.website} buttonColor={buttonColor} />
        )}

        <div className="relative h-64 w-full max-w-md md:h-80">
          <Image
            src="/illustrations/404-PageNotFound.png"
            alt={translate('imageAlt')}
            fill
            className="object-contain"
            priority
          />
        </div>
      </div>
    </PublicPageLayout>
  );
}
