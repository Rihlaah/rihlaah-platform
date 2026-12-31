'use client';

import { useState } from 'react';
import Image from 'next/image';

import { Menu, X } from 'lucide-react';

import { REGISTER_ANCHOR } from '@/lib/utils/hajj-landing-styles';

import {
  CHH_COLORS,
  CHH_CONTAINER,
  HOME_LINK,
  type NavLinkItem,
} from './CelebrityHolidaysHadjTheme';
import { formatDutchPhone, PhoneIcon } from './CelebrityHolidaysHadjUi';

export interface CelebrityHolidaysHadjOrgInfo {
  companyName: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoUrl: string | null;
  // Printed by the Demo Travel footer; the Celebrity Hajj template ignores them.
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  cocNumber?: string | null;
  vatNumber?: string | null;
}

// Real absolute URLs from the celebrityhajj.nl nav (spec §6). "Umrah" has no
// standalone page on the reference site -- it's a dropdown over these two.
const UMRAH_DROPDOWN_LINKS: NavLinkItem[] = [
  { label: 'Over de umrah', href: 'https://celebrityhajj.nl/de-umrah/' },
  { label: 'Umrah reizen', href: 'https://celebrityhajj.nl/umrah-reizen/' },
];
const HADJ_PAGE_LINK = 'https://celebrityhajj.nl/hadj/hadj-2027';
// The parts of the Hajj season page under "Hadj", which like "Umrah" is a dropdown.
const HADJ_PAGE_SECTIONS: NavLinkItem[] = [
  { label: 'Inschrijven', href: REGISTER_ANCHOR },
  { label: 'Pakketten', href: '#pakketten' },
  { label: 'FAQ', href: '#faq' },
];

// On the Hajj season page itself the sections are in-page links; elsewhere they open that page.
function hadjDropdownLinks(isHajjSeasonPage: boolean): NavLinkItem[] {
  if (isHajjSeasonPage) {
    return HADJ_PAGE_SECTIONS;
  }
  return HADJ_PAGE_SECTIONS.map(({ label, href }) => ({ label, href: `${HADJ_PAGE_LINK}${href}` }));
}
const SECONDARY_NAV_LINKS: NavLinkItem[] = [
  { label: 'Informatie', href: 'https://celebrityhajj.nl/blog/' },
  { label: 'Budgetpakketten', href: 'https://celebrityhajj.nl/umrah-budgetpakketten/' },
  { label: 'Over ons', href: 'https://celebrityhajj.nl/over-ons/' },
  { label: 'Contact', href: 'https://celebrityhajj.nl/contact/' },
];

function ExternalNavLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

// A hash stays on this page (same tab); every other menu link opens a new tab.
function MenuLink({
  href,
  className,
  onInPageClick,
  children,
}: {
  href: string;
  className?: string;
  onInPageClick?: () => void;
  children: React.ReactNode;
}) {
  if (href.startsWith('#')) {
    return (
      <a href={href} onClick={onInPageClick} className={className}>
        {children}
      </a>
    );
  }
  return (
    <ExternalNavLink href={href} className={className}>
      {children}
    </ExternalNavLink>
  );
}

function AnnouncementBar() {
  return (
    <div
      className="w-full px-[10px] py-[10px] text-center md:px-5 md:py-[15px] lg:px-[50px]"
      style={{ backgroundColor: CHH_COLORS.creamDeep }}
    >
      <p className="text-[12px] font-medium md:text-[18px]" style={{ color: CHH_COLORS.dark }}>
        <strong className="font-bold">GA OOK MEE OP &lsquo;UMRAH.</strong>{' '}
        <a
          href="https://celebrityhajj.nl/umrah-reizen/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold underline underline-offset-2"
          style={{ color: CHH_COLORS.goldDark }}
        >
          BEKIJK DE PAKKETTEN!
        </a>{' '}
        <strong className="font-bold">| INSCHRIJVEN VOOR</strong>{' '}
        <a
          href={HADJ_PAGE_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold underline underline-offset-2"
          style={{ color: CHH_COLORS.goldDark }}
        >
          HADJ 2027
        </a>
      </p>
    </div>
  );
}

function OrgLogo({ org }: { org: CelebrityHolidaysHadjOrgInfo }) {
  // The template is the Celebrity Hajj one, so the logo always goes to its homepage.
  const home = HOME_LINK.href;
  if (org.logoUrl) {
    return (
      <a href={home} className="flex items-center">
        {/* Header logo: 220px desktop, 151px mobile (spec §5). */}
        <Image
          src={org.logoUrl}
          unoptimized
          alt={org.companyName}
          width={220}
          height={51}
          className="h-auto w-[151px] md:w-[220px]"
        />
      </a>
    );
  }
  return (
    <a href={home} className="flex items-center gap-2">
      <span
        className="flex h-9 w-9 items-center justify-center rounded font-bold text-white"
        style={{ backgroundColor: CHH_COLORS.gold }}
      >
        {org.companyName.charAt(0)}
      </span>
      <span
        className="text-lg leading-tight font-bold tracking-wide uppercase"
        style={{ color: CHH_COLORS.dark }}
      >
        {org.companyName}
      </span>
    </a>
  );
}

function PhonePill({ phone }: { phone: string | null }) {
  if (!phone) {
    return null;
  }
  // Phone/App pill token: creamDeep bg, dark text+icon, radius 15px, 48px
  // tall (15px 25px padding around an 18px line), 18px icon with a 10px
  // icon-text gap (spec §3). Like the reference button it may shrink, and its
  // text then wraps onto a second line.
  return (
    <a
      href={`tel:${phone.replace(/\s/g, '')}`}
      className="flex items-center justify-center gap-[10px] rounded-[15px] px-[25px] py-[15px] text-center text-[16px] leading-[18px] font-medium tracking-[0.01em] transition-transform duration-200 hover:-translate-y-0.5 sm:text-[18px]"
      style={{ backgroundColor: CHH_COLORS.creamDeep, color: CHH_COLORS.dark }}
    >
      <PhoneIcon className="h-[18px] w-[18px] shrink-0" />
      App of bel {formatDutchPhone(phone)}
    </a>
  );
}

// Reference nav: 18px / 500 links with 10px vertical padding, 35px apart
// (25px below 1025px). The links wrap onto a second row when the row runs out
// of room, as Elementor's horizontal menu does: the space is a half-gap margin
// on each side of an item (none before the first, none after the last), so a
// wrapped row starts half a gap in. Size and the
// -0.02em tracking are set here, not inherited: the Hajj page shell sets
// neither. The 3px underline mimics Elementor's `e--pointer-underline
// e--animation-slide`: it rests just past the right edge and slides in to full
// width on hover/focus.
const NAV_UNDERLINE_CLASS =
  "relative after:absolute after:bottom-0 after:left-full after:z-[2] after:h-[3px] after:w-[10px] after:bg-[#231F20] after:opacity-0 after:transition-all after:duration-300 after:ease-[cubic-bezier(.58,.3,.005,1)] after:content-[''] hover:after:left-0 hover:after:w-full hover:after:opacity-100 focus-visible:after:left-0 focus-visible:after:w-full focus-visible:after:opacity-100";
const NAV_LINK_CLASS = `${NAV_UNDERLINE_CLASS} py-[10px] text-[18px] leading-[20px] font-medium tracking-[-0.02em] whitespace-nowrap text-[#6A6965] transition-colors hover:text-[#231F20]`;
// A dropdown's parent stays highlighted while its dropdown is open.
const DROPDOWN_OPEN_CLASS =
  'group-hover:text-[#231F20] group-hover:after:left-0 group-hover:after:w-full group-hover:after:opacity-100';

function NavDropdown({ label, links }: { label: string; links: NavLinkItem[] }) {
  return (
    <div className="group relative">
      {/* Color lives entirely in Tailwind classes (not inline style) so the
          hover state can actually take effect -- an inline style on the same
          property always wins over a class, hover included. */}
      <button
        type="button"
        className={`flex items-center ${NAV_LINK_CLASS} ${DROPDOWN_OPEN_CLASS}`}
      >
        {label}
        <CaretDownIcon />
      </button>
      {/* The 14px reference submenu offset is padding, not margin, so the
          transparent gap stays inside the hover area. */}
      <div className="invisible absolute top-full left-0 z-10 pt-[14px] opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
        <div className="min-w-[200px] rounded-[5px] bg-white shadow-[5px_5px_14px_0px_rgba(0,0,0,0.15)]">
          {links.map((item, index) => (
            <MenuLink
              key={item.href}
              href={item.href}
              className={`block px-4 py-3 text-[18px] font-medium text-[#6A6965] hover:bg-[#F2ECD7] hover:text-[#231F20] ${
                index > 0 ? 'border-t border-[#231F201A]' : ''
              }`}
            >
              {item.label}
            </MenuLink>
          ))}
        </div>
      </div>
    </div>
  );
}

const DESKTOP_NAV_CLASS =
  'hidden flex-wrap items-center md:flex [&>*:not(:first-child)]:ms-[12.5px] [&>*:not(:last-child)]:me-[12.5px] lg:[&>*:not(:first-child)]:ms-[17.5px] lg:[&>*:not(:last-child)]:me-[17.5px]';

function DesktopNav({ hadjLinks }: { hadjLinks: NavLinkItem[] }) {
  return (
    <nav className={DESKTOP_NAV_CLASS} aria-label="Hoofdmenu">
      <ExternalNavLink href={HOME_LINK.href} className={NAV_LINK_CLASS}>
        {HOME_LINK.label}
      </ExternalNavLink>
      <NavDropdown label="Umrah" links={UMRAH_DROPDOWN_LINKS} />
      <NavDropdown label="Hadj" links={hadjLinks} />
      {SECONDARY_NAV_LINKS.map((item) => (
        <ExternalNavLink key={item.href} href={item.href} className={NAV_LINK_CLASS}>
          {item.label}
        </ExternalNavLink>
      ))}
    </nav>
  );
}

// Reference mobile menu (card #231): a white, full-width dropdown that lies
// over the page right under the header row -- 5px radius, the desktop
// dropdown's shadow, one 50px row per link (18px / 500 muted text, 15px 20px
// padding) with a 1px hairline between rows. "Umrah" and "Hadj" carry the solid caret
// (Font Awesome caret-down, 10px from the label, as on desktop) and
// toggle their sub-links inline (creamDeep row while open); the sub-links
// are indented by an 8px transparent left border.
const MOBILE_ROW_CLASS =
  'flex w-full items-center px-5 py-[15px] text-left text-[18px] leading-[20px] font-medium text-[#6A6965]';
const MOBILE_DIVIDER_CLASS = 'border-b border-[#231F201A]';

function CaretDownIcon() {
  return (
    <svg width="11" height="5" viewBox="0 0 11 5" aria-hidden="true" className="ml-[10px]">
      <path d="M0 0h11L5.5 5z" fill="currentColor" />
    </svg>
  );
}

function MobileDropdownItem({
  label,
  links,
  onInPageClick,
}: {
  label: string;
  links: NavLinkItem[];
  onInPageClick?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className={MOBILE_DIVIDER_CLASS}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={`${MOBILE_ROW_CLASS} ${open ? 'bg-[#F2ECD7] text-[#231F20]' : ''}`}
      >
        {label}
        <CaretDownIcon />
      </button>
      {open && (
        <ul>
          {links.map((item, index) => (
            <li key={item.href} className={index < links.length - 1 ? MOBILE_DIVIDER_CLASS : ''}>
              <MenuLink
                href={item.href}
                onInPageClick={onInPageClick}
                className={`${MOBILE_ROW_CLASS} border-l-8 border-transparent`}
              >
                {item.label}
              </MenuLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function MobileMenu({
  open,
  hadjLinks,
  onInPageClick,
}: {
  open: boolean;
  hadjLinks: NavLinkItem[];
  onInPageClick: () => void;
}) {
  if (!open) {
    return null;
  }
  const lastIndex = SECONDARY_NAV_LINKS.length - 1;
  return (
    <nav
      className="absolute top-full left-0 z-20 w-full overflow-hidden rounded-[5px] bg-white shadow-[5px_5px_14px_0px_rgba(0,0,0,0.15)] md:hidden"
      aria-label="Mobiel menu"
    >
      <ul>
        <li className={MOBILE_DIVIDER_CLASS}>
          <ExternalNavLink href={HOME_LINK.href} className={MOBILE_ROW_CLASS}>
            {HOME_LINK.label}
          </ExternalNavLink>
        </li>
        <MobileDropdownItem label="Umrah" links={UMRAH_DROPDOWN_LINKS} />
        <MobileDropdownItem label="Hadj" links={hadjLinks} onInPageClick={onInPageClick} />
        {SECONDARY_NAV_LINKS.map((item, index) => (
          <li key={item.href} className={index < lastIndex ? MOBILE_DIVIDER_CLASS : ''}>
            <ExternalNavLink href={item.href} className={MOBILE_ROW_CLASS}>
              {item.label}
            </ExternalNavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function CelebrityHolidaysHadjHeader({
  org,
  isHajjSeasonPage = false,
}: {
  org: CelebrityHolidaysHadjOrgInfo;
  isHajjSeasonPage?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const hadjLinks = hadjDropdownLinks(isHajjSeasonPage);

  return (
    <header>
      <AnnouncementBar />
      <div className="relative" style={{ backgroundColor: CHH_COLORS.creamPale }}>
        {/* Reference row (card #198, re-measured from post-19.css): 40px gaps,
            the logo column takes all spare room so the menu sits next to the
            phone pill. Menu from 768px, pill from 1025px, burger below 768px. */}
        <div className={`${CHH_CONTAINER} flex items-center gap-10 py-[15px] lg:py-[25px]`}>
          <div className="shrink-0 grow">
            <OrgLogo org={org} />
          </div>
          <DesktopNav hadjLinks={hadjLinks} />
          <div className="hidden lg:block">
            <PhonePill phone={org.phone} />
          </div>
          <button
            type="button"
            className="md:hidden"
            aria-label={menuOpen ? 'Menu sluiten' : 'Menu openen'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <X className="h-[25px] w-[25px]" style={{ color: CHH_COLORS.dark }} />
            ) : (
              <Menu className="h-[25px] w-[25px]" style={{ color: CHH_COLORS.dark }} />
            )}
          </button>
        </div>
        <MobileMenu
          open={menuOpen}
          hadjLinks={hadjLinks}
          onInPageClick={() => setMenuOpen(false)}
        />
      </div>
    </header>
  );
}
