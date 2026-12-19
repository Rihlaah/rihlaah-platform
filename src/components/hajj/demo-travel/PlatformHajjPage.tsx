'use client';

// Card #763: the Demo Travel Hajj page on the platform (reverse-proxied by the site). The photos are
// imported, so they come from /_next/static, the path the proxy forwards.

import { useMemo } from 'react';

import { toDemoTravelPageData } from '@/lib/services/hajj-demo-travel/platform-page-data';
import { createPlatformTransport } from '@/lib/services/hajj-demo-travel/platform-transport';

import { DemoTravelHajjPage } from './DemoTravelHajjPage';
import { guidePhotosForOrganization } from './team-photos';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

import guidePhoto from '@/assets/demo-travel-hajj/guide.webp';
import kaabaPhoto from '@/assets/demo-travel-hajj/kaaba.webp';
import pilgrimPhoto from '@/assets/demo-travel-hajj/pilgrim.webp';
import towersPhoto from '@/assets/demo-travel-hajj/towers.webp';

const IMAGES = {
  hero: towersPhoto.src,
  route: [guidePhoto.src, kaabaPhoto.src, pilgrimPhoto.src],
};

export default function PlatformHajjPage({ view }: { view: PublicHajjSeasonView }) {
  const orgSlug = view.organization.slug;
  const seasonSlug = view.season.slug;
  const data = useMemo(() => toDemoTravelPageData(view, IMAGES), [view]);
  const transport = useMemo(
    () => createPlatformTransport(orgSlug, seasonSlug),
    [orgSlug, seasonSlug],
  );
  return <DemoTravelHajjPage
      data={data}
      transport={transport}
      guidePhotos={guidePhotosForOrganization(orgSlug)}
    />;
}
