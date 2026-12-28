import { notFound } from 'next/navigation';

import { getPublicHajjSeason } from '@/lib/services/hajj/public-season-service';
import {
  type HajjRouteParams,
  requirePublicHajjSeason,
} from '@/lib/services/hajj/require-public-season';
import { findSeasonWebinars } from '@/lib/services/hajj/season-webinars';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import HajjPageShell from '@/components/hajj/shell/HajjPageShell';
import HajjWebinarsPage from '@/components/hajj/webinars/HajjWebinarsPage';

import type { Metadata } from 'next';

// Card #843: the recorded webinars of a season. In its own route group, so that the season layout
// does not wrap it: a season without webinars gets the branded 404, which brings its own header.

interface WebinarsRouteProps {
  params: Promise<HajjRouteParams>;
}

const HIDDEN_FROM_SEARCH: Metadata = { robots: { index: false, follow: false } };

export async function generateMetadata({ params }: WebinarsRouteProps): Promise<Metadata> {
  const { orgSlug, seasonSlug } = await params;
  const view = await getPublicHajjSeason(orgSlug, seasonSlug);
  if (!view || findSeasonWebinars(orgSlug, seasonSlug).length === 0) {
    return HIDDEN_FROM_SEARCH;
  }
  return {
    title: `Webinars ${view.season.label} | ${view.organization.name}`,
    description: `Bekijk de webinars van ${view.organization.name} over de hadj terug.`,
    ...(view.isPreview ? HIDDEN_FROM_SEARCH : {}),
    ...orgFaviconMetadata(view.organization.faviconUrl),
  };
}

export default async function HajjWebinarsRoute({ params }: WebinarsRouteProps) {
  const view = await requirePublicHajjSeason(params);
  const webinars = findSeasonWebinars(view.organization.slug, view.season.slug);
  if (webinars.length === 0) {
    notFound();
  }
  return (
    <HajjPageShell view={view}>
      <HajjWebinarsPage webinars={webinars} seasonPath={view.basePath} />
    </HajjPageShell>
  );
}
