'use client';

import { useState } from 'react';
import Image from 'next/image';

import { ChevronDown, Menu, X } from 'lucide-react';

import { DT_COLORS, DT_CONTAINER } from './DemoTravelTheme';
import { formatDutchPhone, PhoneIcon } from './DemoTravelUi';

export interface DemoTravelOrgInfo {
  companyName: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoUrl: string | null;
}

interface NavLinkItem {
  label: string;
  href: string;
}

// Real absolute URLs from the celebrityhajj.nl nav (spec §6). "Umrah" has no
// standalone page on the reference site -- it's a dropdown over these two.
const HOME_LINK: NavLinkItem = { label: 'Home', href: 'https://celebrityhajj.nl/' };
const UMRAH_DROPDOWN_LINKS: NavLinkItem[] = [
  { label: 'Over de umrah', href: 'https://celebrityhajj.nl/de-umrah/' },
  { label: 'Umrah reizen', href: 'https://celebrityhajj.nl/umrah-reizen/' },
];
const SECONDARY_NAV_LINKS: NavLinkItem[] = [
  { label: 'Informatie', href: 'https://celebrityhajj.nl/blog/' },
  { label: 'On Tour!', href: 'https://celebrityhajj.nl/on-tour/' },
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

function AnnouncementBar() {
  return (
    <div className="w-full py-3 text-center" style={{ backgroundColor: DT_COLORS.creamDeep }}>
      <p className="text-[12px] font-medium md:text-[18px]" style={{ color: DT_COLORS.dark }}>
        <strong className="font-bold">GA DEZE ZOMER MEE OP &lsquo;UMRAH.</strong>{' '}
        <a
          href="https://celebrityhajj.nl/umrah-reizen/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold underline underline-offset-2"
          style={{ color: DT_COLORS.goldDark }}
        >
          BEKIJK DE PAKKETTEN!
        </a>
      </p>
    </div>
  );
}

function OrgLogo({ org }: { org: DemoTravelOrgInfo }) {
  const home = org.website ?? '#';
  if (org.logoUrl) {
    return (
      <a href={home} className="flex items-center">
        {/* Header logo: 220px desktop, 151px mobile (spec §5). */}
        <Image
          src={org.logoUrl}
          alt={org.companyName}
          width={220}
          height={51}
          className="h-auto w-[151px] sm:w-[220px]"
        />
      </a>
    );
  }
  return (
    <a href={home} className="flex items-center gap-2">
      <span
        className="flex h-9 w-9 items-center justify-center rounded font-bold text-white"
        style={{ backgroundColor: DT_COLORS.gold }}
      >
        {org.companyName.charAt(0)}
      </span>
      <span
        className="text-lg leading-tight font-bold tracking-wide uppercase"
        style={{ color: DT_COLORS.dark }}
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
  // tall (15px 25px padding around an 18px line), 10px icon-text gap (spec §3).
  return (
    <a
      href={`tel:${phone.replace(/\s/g, '')}`}
      className="flex h-12 shrink-0 items-center gap-[10px] rounded-[15px] px-[25px] text-[16px] leading-[18px] font-medium tracking-[0.01em] whitespace-nowrap transition-transform duration-200 hover:-translate-y-0.5 sm:text-[18px]"
      style={{ backgroundColor: DT_COLORS.creamDeep, color: DT_COLORS.dark }}
    >
      <PhoneIcon className="h-6 w-6" />
      App of bel {formatDutchPhone(phone)}
    </a>
  );
}

// Reference nav: 18px / 500 links with 10px vertical padding, 35px apart,
// starting 40px after the 366px-wide logo column (card #198).
const NAV_LINK_CLASS =
  'py-[10px] leading-[20px] font-medium whitespace-nowrap text-[#6A6965] transition-colors hover:text-[#231F20]';

function UmrahDropdown() {
  return (
    <div className="group relative">
      {/* Color lives entirely in Tailwind classes (not inline style) so the
          hover state can actually take effect -- an inline style on the same
          property always wins over a class, hover included. */}
      <button type="button" className={`flex items-center gap-1 ${NAV_LINK_CLASS}`}>
        Umrah
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      <div className="invisible absolute top-full left-0 z-10 mt-2 min-w-[200px] rounded-[5px] bg-white opacity-0 shadow-[5px_5px_14px_0px_rgba(0,0,0,0.15)] transition-opacity group-hover:visible group-hover:opacity-100">
        {UMRAH_DROPDOWN_LINKS.map((item, index) => (
          <a
            key={item.href}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`block px-4 py-3 text-[18px] font-medium text-[#6A6965] hover:bg-[#F2ECD7] hover:text-[#231F20] ${
              index > 0 ? 'border-t border-[#231F201A]' : ''
            }`}
          >
            {item.label}
          </a>
        ))}
      </div>
    </div>
  );
}

function DesktopNav() {
  return (
    <nav className="hidden items-center gap-[35px] lg:ml-10 lg:flex" aria-label="Hoofdmenu">
      <ExternalNavLink href={HOME_LINK.href} className={NAV_LINK_CLASS}>
        {HOME_LINK.label}
      </ExternalNavLink>
      <UmrahDropdown />
      {SECONDARY_NAV_LINKS.map((item) => (
        <ExternalNavLink key={item.href} href={item.href} className={NAV_LINK_CLASS}>
          {item.label}
        </ExternalNavLink>
      ))}
    </nav>
  );
}

function MobileMenu({ open }: { open: boolean }) {
  if (!open) {
    return null;
  }
  return (
    <nav
      className="flex flex-col gap-1 border-t px-4 py-3 lg:hidden"
      style={{ borderColor: DT_COLORS.hairline, backgroundColor: DT_COLORS.creamPale }}
      aria-label="Mobiel menu"
    >
      <ExternalNavLink href={HOME_LINK.href} className="py-2 font-medium text-[#6A6965]">
        {HOME_LINK.label}
      </ExternalNavLink>
      <span
        className="pt-2 text-xs font-bold tracking-wide uppercase opacity-60"
        style={{ color: DT_COLORS.dark }}
      >
        Umrah
      </span>
      {UMRAH_DROPDOWN_LINKS.map((item) => (
        <ExternalNavLink
          key={item.href}
          href={item.href}
          className="py-2 pl-3 font-medium text-[#6A6965]"
        >
          {item.label}
        </ExternalNavLink>
      ))}
      {SECONDARY_NAV_LINKS.map((item) => (
        <ExternalNavLink
          key={item.href}
          href={item.href}
          className="py-2 font-medium text-[#6A6965]"
        >
          {item.label}
        </ExternalNavLink>
      ))}
    </nav>
  );
}

export default function DemoTravelHeader({ org }: { org: DemoTravelOrgInfo }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header>
      <AnnouncementBar />
      <div style={{ backgroundColor: DT_COLORS.creamPale }}>
        <div
          className={`${DT_CONTAINER} flex items-center justify-between gap-4 py-4 lg:justify-start lg:gap-0 lg:py-[25px]`}
        >
          <div className="lg:w-[366px] lg:shrink-0">
            <OrgLogo org={org} />
          </div>
          <DesktopNav />
          <div className="hidden lg:ml-auto lg:block">
            <PhonePill phone={org.phone} />
          </div>
          <button
            type="button"
            className="lg:hidden"
            aria-label={menuOpen ? 'Menu sluiten' : 'Menu openen'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <X className="h-6 w-6" style={{ color: DT_COLORS.dark }} />
            ) : (
              <Menu className="h-6 w-6" style={{ color: DT_COLORS.dark }} />
            )}
          </button>
        </div>
        <MobileMenu open={menuOpen} />
      </div>
    </header>
  );
}
