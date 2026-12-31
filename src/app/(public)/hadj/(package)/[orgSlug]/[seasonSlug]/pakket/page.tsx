import { notFound, redirect } from 'next/navigation';

import { getAppLocale } from '@/lib/i18n/server/app-locale';
import { translatorFor } from '@/lib/i18n/server/translator';
import {
  getHajjPackagePage,
  movedHajjPackagePath,
} from '@/lib/services/hajj-package/page/package-page';
import { isCelebrityHajjTemplate, isDemoTravelTemplate } from '@/lib/utils/checkout-templates';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import HajjPackagePage from '@/components/hajj/package/HajjPackagePage';
import HajjPageShell from '@/components/hajj/shell/HajjPageShell';

import type { HajjRouteParams } from '@/lib/services/hajj/require-public-season';
import type { Metadata } from 'next';

// Card #768: the customer's own package page, behind the link in the mail. It is in its own route
// group so that the season layout (which mounts the analytics and trackers) does not wrap it.

type Query = Record<string, string | string[] | undefined>;

interface PackageRouteProps {
  params: Promise<HajjRouteParams>;
  searchParams: Promise<Query>;
}

// The address carries the customer's token: never indexed and never sent on as a referrer.
const PRIVATE_METADATA: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export async function generateMetadata({ params }: PackageRouteProps): Promise<Metadata> {
  const { orgSlug, seasonSlug } = await params;
  const view = await getHajjPackagePage(orgSlug, seasonSlug);
  if (!view) {
    return PRIVATE_METADATA;
  }
  const translate = await translatorFor(await getAppLocale(), 'hajj.public.package');
  return {
    ...PRIVATE_METADATA,
    title: translate('pageTitle', { organization: view.organization.name }),
    ...orgFaviconMetadata(view.organization.faviconUrl),
  };
}

function withQuery(path: string, query: Query): string {
  const pairs = Object.entries(query).flatMap(([key, value]) =>
    [value].flat().flatMap((item) => (item === undefined ? [] : [[key, item]])),
  );
  const text = new URLSearchParams(pairs).toString();
  return text ? `${path}?${text}` : path;
}

/** An old link with the month in it goes to the current season; anything else does not exist. */
async function movedOrNotFound(
  { orgSlug, seasonSlug }: HajjRouteParams,
  query: Query,
): Promise<never> {
  const movedTo = await movedHajjPackagePath(orgSlug, seasonSlug);
  if (movedTo) {
    redirect(withQuery(movedTo, query));
  }
  notFound();
}

export default async function HajjPackageRoute({ params, searchParams }: PackageRouteProps) {
  const route = await params;
  const view = await getHajjPackagePage(route.orgSlug, route.seasonSlug);
  if (!view) {
    return movedOrNotFound(route, await searchParams);
  }
  const { name, email, phone, checkoutTemplate, slug } = view.organization;
  return (
    <HajjPageShell view={view} isPrivate>
      <HajjPackagePage
        orgSlug={slug}
        seasonSlug={view.season.slug}
        organization={{ name, email, phone }}
        isDemoTravel={isDemoTravelTemplate(checkoutTemplate)}
        isCelebrity={isCelebrityHajjTemplate(checkoutTemplate)}
      />
    </HajjPageShell>
  );
}
