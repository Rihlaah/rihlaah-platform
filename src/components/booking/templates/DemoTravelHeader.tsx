'use client';

import { useState } from 'react';
import Image from 'next/image';

import { Menu, Phone, X } from 'lucide-react';

import { DT_COLORS } from './DemoTravelTheme';
import { formatDutchPhone } from './DemoTravelUi';

export interface DemoTravelOrgInfo {
  companyName: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoUrl: string | null;
}

const NAV_ITEMS = ['Home', 'Umrah', 'Informatie', 'On Tour!', 'Over ons', 'Contact'];

function AnnouncementBar() {
  return (
    <div className="w-full py-2 text-center" style={{ backgroundColor: '#000' }}>
      <span className="text-xs font-bold tracking-wide uppercase" style={{ color: DT_COLORS.gold }}>
        GA DEZE ZOMER MEE OP &lsquo;UMRAH.{' '}
        <span className="underline underline-offset-2">BEKIJK DE PAKKETTEN!</span>
      </span>
    </div>
  );
}

function OrgLogo({ org }: { org: DemoTravelOrgInfo }) {
  const home = org.website ?? '#';
  if (org.logoUrl) {
    return (
      <a href={home} className="flex items-center">
        <Image
          src={org.logoUrl}
          alt={org.companyName}
          width={180}
          height={48}
          className="h-10 w-auto object-contain"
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
  return (
    <a
      href={`tel:${phone.replace(/\s/g, '')}`}
      className="flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors hover:bg-white"
      style={{ borderColor: DT_COLORS.gold, color: DT_COLORS.dark }}
    >
      <Phone className="h-4 w-4" style={{ color: DT_COLORS.gold }} />
      App of bel {formatDutchPhone(phone)}
    </a>
  );
}

function DesktopNav() {
  return (
    <nav className="hidden items-center gap-6 lg:flex" aria-label="Hoofdmenu">
      {NAV_ITEMS.map((item) => (
        <a
          key={item}
          href="#"
          onClick={(event) => event.preventDefault()}
          className="text-sm font-medium transition-opacity hover:opacity-60"
          style={{ color: DT_COLORS.dark }}
        >
          {item}
        </a>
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
      style={{ borderColor: DT_COLORS.goldLight, backgroundColor: DT_COLORS.cream }}
      aria-label="Mobiel menu"
    >
      {NAV_ITEMS.map((item) => (
        <a
          key={item}
          href="#"
          onClick={(event) => event.preventDefault()}
          className="py-2 text-sm font-medium"
          style={{ color: DT_COLORS.dark }}
        >
          {item}
        </a>
      ))}
    </nav>
  );
}

export default function DemoTravelHeader({ org }: { org: DemoTravelOrgInfo }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header>
      <AnnouncementBar />
      <div style={{ backgroundColor: DT_COLORS.cream }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <OrgLogo org={org} />
          <DesktopNav />
          <div className="hidden lg:block">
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
