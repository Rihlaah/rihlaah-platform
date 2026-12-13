import { getPublicHajjSeason } from '@/lib/services/hajj/public-season-service';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import HajjPageShell from '@/components/hajj/shell/HajjPageShell';

import type { HajjRouteParams } from '@/lib/services/hajj/require-public-season';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

interface HajjLayoutProps {
  children: ReactNode;
  params: Promise<HajjRouteParams>;
}

export async function generateMetadata({ params }: HajjLayoutProps): Promise<Metadata> {
  const { orgSlug, seasonSlug } = await params;
  const view = await getPublicHajjSeason(orgSlug, seasonSlug);
  if (!view) {
    return { robots: { index: false, follow: false } };
  }
  return {
    title: `${view.season.label} | ${view.organization.name}`,
    description: view.content.heroIntro,
    robots: view.isPreview ? { index: false, follow: false } : undefined,
    ...orgFaviconMetadata(view.organization.faviconUrl),
  };
}

// One season read for every Hajj page (cached per request). Without a visible
// season the pages call notFound() and the branded 404 renders unwrapped.
export default async function HajjLayout({ children, params }: HajjLayoutProps) {
  const { orgSlug, seasonSlug } = await params;
  const view = await getPublicHajjSeason(orgSlug, seasonSlug);
  return view ? <HajjPageShell view={view}>{children}</HajjPageShell> : <>{children}</>;
}
