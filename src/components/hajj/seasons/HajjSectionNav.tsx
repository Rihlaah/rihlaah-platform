'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { HAJJ_SEASONS_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';
import { HAJJ_DASHBOARD_LIST_PATH } from '@/lib/utils/hajj-dashboard-paths';

// Card #683: the two tabs of the Hajj section. The detail page of a registration counts as
// "Aanmeldingen".

const TABS = [
  { label: 'Aanmeldingen', href: HAJJ_DASHBOARD_LIST_PATH },
  { label: 'Seizoenen', href: HAJJ_SEASONS_PATH },
];

function isSeasonsPage(pathname: string): boolean {
  return pathname === HAJJ_SEASONS_PATH || pathname.startsWith(`${HAJJ_SEASONS_PATH}/`);
}

function isActive(tabHref: string, pathname: string): boolean {
  return tabHref === HAJJ_SEASONS_PATH ? isSeasonsPage(pathname) : !isSeasonsPage(pathname);
}

function tabClass(active: boolean): string {
  const base = 'border-b-2 px-1 py-3 text-base font-medium transition-colors';
  return active
    ? `${base} border-yellow-500 text-gray-900`
    : `${base} border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900`;
}

export default function HajjSectionNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Hadj" className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-screen-2xl gap-6 px-4 sm:px-6 lg:px-8">
        {TABS.map((tab) => {
          const active = isActive(tab.href, pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={tabClass(active)}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
