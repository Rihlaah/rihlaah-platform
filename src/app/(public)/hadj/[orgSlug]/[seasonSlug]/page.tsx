import {
  type HajjRouteParams,
  requirePublicHajjSeason,
} from '@/lib/services/hajj/require-public-season';
import HajjLanding from '@/components/hajj/landing/HajjLanding';
import HajjPhotoToolSuite from '@/components/hajj/photo-tool/HajjPhotoToolSuite';

interface HajjLandingPageProps {
  params: Promise<HajjRouteParams>;
}

export default async function HajjLandingPage({ params }: HajjLandingPageProps) {
  const view = await requirePublicHajjSeason(params);
  return <HajjLanding view={view} photoToolSlot={<HajjPhotoToolSuite />} />;
}
