import {
  type HajjRouteParams,
  requirePublicHajjSeason,
} from '@/lib/services/hajj/require-public-season';
import { toHajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';
import { isDemoTravelTemplate } from '@/lib/utils/checkout-templates';
import PlatformHajjPage from '@/components/hajj/demo-travel/PlatformHajjPage';
import TravellerPhotos from '@/components/hajj/device-photos/TravellerPhotos';
import HajjLanding from '@/components/hajj/landing/HajjLanding';
import RegistrationNotice from '@/components/hajj/landing/RegistrationNotice';
import HajjRegistrationStep from '@/components/hajj/registration/HajjRegistrationStep';

interface HajjLandingPageProps {
  params: Promise<HajjRouteParams>;
}

// The Hajj page: registering happens in guide step 1, the Nusuk tutorial in the other steps.
export default async function HajjLandingPage({ params }: HajjLandingPageProps) {
  const view = await requirePublicHajjSeason(params);
  if (isDemoTravelTemplate(view.organization.checkoutTemplate)) {
    return <PlatformHajjPage view={view} />;
  }
  return (
    <HajjLanding
      view={view}
      registrationSlot={
        <HajjRegistrationStep
          config={toHajjRegistrationFormConfig(view)}
          notice={<RegistrationNotice view={view} />}
        />
      }
      photoToolSlot={
        <TravellerPhotos
          orgSlug={view.organization.slug}
          seasonSlug={view.season.slug}
          organizationName={view.organization.name}
          maxPersons={view.season.maxPersons}
        />
      }
    />
  );
}
