import Image from 'next/image';
import Link from 'next/link';

import PublicPageLayout from '@/components/public/PublicPageLayout';

interface BookingNotFoundProps {
  organisation: {
    bedrijfsnaam: string;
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

export default function BookingNotFound({ organisation, branding }: BookingNotFoundProps) {
  const settings = mapBrandingToSettings(branding);
  const buttonColor = branding.branding_button_color || '#000000';

  return (
    <PublicPageLayout
      settings={settings}
      organisation={{
        bedrijfsnaam: organisation.bedrijfsnaam,
        email: null,
        telefoon: null,
      }}
      maxWidth="max-w-3xl"
      useWhiteCard={true}
    >
      <div className="flex flex-col items-center px-4 py-8 text-center md:py-12">
        <h1 className="mb-4 text-3xl font-bold text-gray-900 md:mb-6 md:text-5xl">
          Pagina niet gevonden..
        </h1>

        <p className="mx-auto mb-8 max-w-xl text-lg leading-relaxed text-gray-600">
          Er is iets misgegaan. De pagina die je probeert te bezoeken bestaat niet (meer). Ga terug
          naar de pagina waar je vandaan kwam, of neem contact op met je reisorganisatie.
        </p>

        {organisation.website && (
          <div className="mb-12">
            <Link
              href={organisation.website}
              className="inline-block rounded-xl px-8 py-3 font-bold text-white shadow-md transition-opacity hover:opacity-90"
              style={{ backgroundColor: buttonColor }}
            >
              Ga naar website
            </Link>
          </div>
        )}

        <div className="relative h-64 w-full max-w-md md:h-80">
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
  );
}
