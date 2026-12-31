'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HAJJ_SEASONS_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';
import {
  HAJJ_ANALYTICS_PATH,
  HAJJ_DASHBOARD_LIST_PATH,
  HAJJ_POTENTIALS_PATH,
  HAJJ_TRIPS_PATH,
} from '@/lib/utils/hajj-dashboard-paths';

// Card #683: the tabs of the Hajj section. The detail page of a registration counts as
// "Aanmeldingen"; every other page belongs to the tab whose path it sits under.

const TABS = [
  { labelKey: 'registrations', href: HAJJ_DASHBOARD_LIST_PATH },
  { labelKey: 'potentials', href: HAJJ_POTENTIALS_PATH },
  { labelKey: 'seasons', href: HAJJ_SEASONS_PATH },
  { labelKey: 'trips', href: HAJJ_TRIPS_PATH },
  { labelKey: 'analytics', href: HAJJ_ANALYTICS_PATH },
] as const;

// Every tab but "Aanmeldingen" owns its own path.
const OWN_PATHS: readonly string[] = [
  HAJJ_POTENTIALS_PATH,
  HAJJ_SEASONS_PATH,
  HAJJ_TRIPS_PATH,
  HAJJ_ANALYTICS_PATH,
];

function isUnder(basePath: string, pathname: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

/** Exported for its unit test: each tab is active only on its own pages. */
export function isHajjTabActive(tabHref: string, pathname: string): boolean {
  if (OWN_PATHS.includes(tabHref)) {
    return isUnder(tabHref, pathname);
  }
  return !OWN_PATHS.some((path) => isUnder(path, pathname));
}

function tabClass(active: boolean): string {
  const base =
    'shrink-0 whitespace-nowrap border-b-2 px-1 py-3 text-base font-medium transition-colors';
  return active
    ? `${base} border-yellow-500 text-gray-900`
    : `${base} border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900`;
}

/** `tripsOnly`: card #766, the module is off and only the Hajj trips are left to read. */
export default function HajjSectionNav({ tripsOnly = false }: { tripsOnly?: boolean }) {
  const pathname = usePathname();
  const translate = useTranslations('hajj.nav');
  return (
    <nav aria-label={translate('label')} className="border-b border-gray-200 bg-white">
      {/* On a narrow phone the tabs scroll in this row; the page itself does not. */}
      <div className="mx-auto flex max-w-screen-2xl gap-4 overflow-x-auto px-4 sm:gap-6 sm:px-6 lg:px-8">
        {TABS.filter((tab) => !tripsOnly || tab.href === HAJJ_TRIPS_PATH).map((tab) => {
          const active = isHajjTabActive(tab.href, pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={tabClass(active)}
            >
              {translate(tab.labelKey)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
