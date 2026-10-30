import PublicPageLayout from '@/components/public/PublicPageLayout';

// Card #563: the public page of a trip that is not bookable — it has departed,
// or the organizer switched booking off. Org-branded like BookingNotFound; it
// names the trip and nothing more (product decision: no extra copy or CTAs).

interface BookingClosedProps {
  tripName: string;
  organization: {
    company_name: string;
    email: string | null;
    phone: string | null;
  };
  branding: {
    branding_background_color?: string | null;
    branding_header_background_color?: string | null;
    branding_logo_url?: string | null;
    branding_button_color?: string | null;
  };
}

function mapBrandingToSettings(branding: BookingClosedProps['branding']) {
  return {
    branding_primary_color: branding.branding_button_color,
    branding_header_background_color: branding.branding_header_background_color,
    branding_background_color: branding.branding_background_color,
    branding_logo_url: branding.branding_logo_url,
  };
}

export default function BookingClosed({ tripName, organization, branding }: BookingClosedProps) {
  return (
    <PublicPageLayout
      settings={mapBrandingToSettings(branding)}
      organization={organization}
      maxWidth="max-w-3xl"
      useWhiteCard={true}
    >
      <div className="flex flex-col items-center px-4 py-8 text-center md:py-12">
        <h1 className="mb-4 text-3xl font-bold text-gray-900 md:mb-6 md:text-5xl">
          Boeken is gesloten
        </h1>
        <h2 className="text-xl font-semibold text-gray-600 md:text-2xl">{tripName}</h2>
      </div>
    </PublicPageLayout>
  );
}
