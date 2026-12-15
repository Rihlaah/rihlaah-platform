'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HAJJ_SEASONS_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';
import { HAJJ_ANALYTICS_PATH, HAJJ_DASHBOARD_LIST_PATH } from '@/lib/utils/hajj-dashboard-paths';

// Card #683: the three tabs of the Hajj section. The detail page of a registration counts as
// "Aanmeldingen"; every other page belongs to the tab whose path it sits under.

const TABS = [
  { labelKey: 'registrations', href: HAJJ_DASHBOARD_LIST_PATH },
  { labelKey: 'seasons', href: HAJJ_SEASONS_PATH },
  { labelKey: 'analytics', href: HAJJ_ANALYTICS_PATH },
] as const;

function isUnder(basePath: string, pathname: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

/** Exported for its unit test: each tab is active only on its own pages. */
export function isHajjTabActive(tabHref: string, pathname: string): boolean {
  if (tabHref === HAJJ_SEASONS_PATH || tabHref === HAJJ_ANALYTICS_PATH) {
    return isUnder(tabHref, pathname);
  }
  return !isUnder(HAJJ_SEASONS_PATH, pathname) && !isUnder(HAJJ_ANALYTICS_PATH, pathname);
}

function tabClass(active: boolean): string {
  const base = 'border-b-2 px-1 py-3 text-base font-medium transition-colors';
  return active
    ? `${base} border-yellow-500 text-gray-900`
    : `${base} border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900`;
}

export default function HajjSectionNav() {
  const pathname = usePathname();
  const translate = useTranslations('hajj.nav');
  return (
    <nav aria-label={translate('label')} className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-screen-2xl gap-6 px-4 sm:px-6 lg:px-8">
        {TABS.map((tab) => {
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
