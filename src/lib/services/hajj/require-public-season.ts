import 'server-only';

import { notFound, permanentRedirect } from 'next/navigation';

import { getPublicHajjSeason } from './public-season-service';
import { seasonSlugWithoutMonth } from './season-slug-without-month';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

export interface HajjRouteParams {
  orgSlug: string;
  seasonSlug: string;
}

// An old link with the month in the slug (hadj-mei-2027) moves to the season's current URL.
async function redirectFromMonthSlug(orgSlug: string, seasonSlug: string): Promise<void> {
  const currentSlug = seasonSlugWithoutMonth(seasonSlug);
  const view = currentSlug ? await getPublicHajjSeason(orgSlug, currentSlug) : null;
  if (view) {
    permanentRedirect(view.basePath);
  }
}

/**
 * For every page under /hadj/[orgSlug]/[seasonSlug]: the public season view,
 * a redirect for an old month slug, or the branded 404 (the layout already
 * rendered nothing around it).
 */
export async function requirePublicHajjSeason(
  params: Promise<HajjRouteParams>,
): Promise<PublicHajjSeasonView> {
  const { orgSlug, seasonSlug } = await params;
  const view = await getPublicHajjSeason(orgSlug, seasonSlug);
  if (!view) {
    await redirectFromMonthSlug(orgSlug, seasonSlug);
    notFound();
  }
  return view;
}
