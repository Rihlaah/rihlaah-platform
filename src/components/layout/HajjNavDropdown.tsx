'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { BarChart3, CalendarDays, ClipboardList, Plane, UserSearch } from 'lucide-react';

import { HAJJ_SEASONS_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';
import {
  HAJJ_ANALYTICS_PATH,
  HAJJ_DASHBOARD_LIST_PATH,
  HAJJ_POTENTIALS_PATH,
  HAJJ_TRIPS_PATH,
} from '@/lib/utils/hajj-dashboard-paths';
import { isHajjTabActive } from '@/components/hajj/seasons/HajjSectionNav';

// Card #687: the Hadj entry of the organiser navigation as a dropdown (Aanmeldingen, Potentials,
// Seizoenen, Hadj-reizen, Analytics), built like the Boekingen dropdown. The item to highlight follows the
// pathname.

const ITEM_BASE = 'flex items-center gap-3 p-3 transition-colors mx-2 rounded-lg';

const ITEMS = [
  { labelKey: 'hajj.applications', href: HAJJ_DASHBOARD_LIST_PATH, Icon: ClipboardList },
  { labelKey: 'hajj.potentials', href: HAJJ_POTENTIALS_PATH, Icon: UserSearch },
  { labelKey: 'hajj.seasons', href: HAJJ_SEASONS_PATH, Icon: CalendarDays },
  { labelKey: 'hajj.trips', href: HAJJ_TRIPS_PATH, Icon: Plane },
  { labelKey: 'hajj.analytics', href: HAJJ_ANALYTICS_PATH, Icon: BarChart3 },
];

function itemClass(isActive: boolean): string {
  return isActive
    ? `${ITEM_BASE} bg-yellow-50 text-yellow-700`
    : `${ITEM_BASE} text-gray-700 hover:bg-gray-50`;
}

function Chevron({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function HajjDropdownMenu({ tripsOnly, onClose }: { tripsOnly: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const translate = useTranslations('navigation');
  return (
    <div className="ring-opacity-5 absolute start-0 top-full z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
      {ITEMS.filter((item) => !tripsOnly || item.href === HAJJ_TRIPS_PATH).map((item) => {
        const { labelKey, href, Icon } = item;
        const active = isHajjTabActive(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            className={itemClass(active)}
            aria-current={active ? 'page' : undefined}
            onClick={onClose}
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="text-base font-medium">{translate(labelKey)}</span>
          </Link>
        );
      })}
    </div>
  );
}

interface HajjDropdownProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  navLinkClass: string;
  /** Card #766: the module is off and only the Hajj trips are left to read. */
  tripsOnly: boolean;
}

export default function HajjDropdown({
  isOpen,
  onToggle,
  onClose,
  navLinkClass,
  tripsOnly,
}: HajjDropdownProps) {
  const translate = useTranslations('navigation');
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`${navLinkClass} flex items-center gap-1.5`}
      >
        <span>{translate('hajj.menu')}</span>
        <Chevron isOpen={isOpen} />
      </button>
      {isOpen && <HajjDropdownMenu tripsOnly={tripsOnly} onClose={onClose} />}
    </div>
  );
}
