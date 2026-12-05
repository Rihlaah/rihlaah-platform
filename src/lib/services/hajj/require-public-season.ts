import 'server-only';

import { notFound } from 'next/navigation';

import { getPublicHajjSeason } from './public-season-service';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

export interface HajjRouteParams {
  orgSlug: string;
  seasonSlug: string;
}

/**
 * For every page under /hadj/[orgSlug]/[seasonSlug]: the public season view,
 * or the branded 404 (the layout already rendered nothing around it).
 */
export async function requirePublicHajjSeason(
  params: Promise<HajjRouteParams>,
): Promise<PublicHajjSeasonView> {
  const { orgSlug, seasonSlug } = await params;
  const view = await getPublicHajjSeason(orgSlug, seasonSlug);
  if (!view) {
    notFound();
  }
  return view;
}
