'use client';

// Demo Travel checkout template: the site header of demotravel.nl (brand, nav, theme toggle, phone, mobile menu).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';

import { SITE_NAV_LINKS, SITE_TAGLINE } from '@/lib/utils/demo-travel-site-links';

import { DemoTravelsBrandMark } from './DemoTravelsBrandMark';
import { Icon } from './DemoTravelsIcons';
import { telHref } from './DemoTravelsUi';

import type { DemoTravelsSiteContext } from './DemoTravelsShell';
import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

// The first word of the name in gold, the rest in navy: the wordmark of the site.
function BrandText({ companyName }: { companyName: string }) {
  const [firstWord, ...otherWords] = companyName.trim().split(/\s+/);
  return (
    <span className="brand__text">
      <span className="brand__name">
        <span className="brand__demo">{firstWord.toUpperCase()}</span>
        {otherWords.length > 0 && (
          <span className="brand__travels"> {otherWords.join(' ').toUpperCase()}</span>
        )}
      </span>
      <span className="brand__tagline">{SITE_TAGLINE}</span>
    </span>
  );
}

function Brand({ org, homeHref }: { org: CustomTemplateOrgInfo; homeHref: string }) {
  return (
    <a className="brand" href={homeHref}>
      {org.logoUrl ? (
        <Image
          src={org.logoUrl}
          alt={org.companyName}
          width={180}
          height={45}
          className="h-[45px] w-auto max-w-[180px] object-contain object-left"
        />
      ) : (
        <>
          <DemoTravelsBrandMark className="brand__mark" width={40} height={45} />
          <BrandText companyName={org.companyName} />
        </>
      )}
    </a>
  );
}

// Escape and a click outside the header close the open mobile menu.
function useMenu() {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      setOpen(false);
      toggleRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return {
    open,
    toggle: () => setOpen((value) => !value),
    close: () => setOpen(false),
    headerRef,
    toggleRef,
  };
}

function PhoneButton({ phone, onClick }: { phone: string; onClick?: () => void }) {
  return (
    <a className="btn btn--secondary btn--sm site-phone" href={telHref(phone)} onClick={onClick}>
      <Icon name="phone" />
      <span>{phone}</span>
    </a>
  );
}

function ThemeToggle({ site }: { site: DemoTravelsSiteContext }) {
  return (
    <button
      className="icon-btn theme-toggle"
      type="button"
      aria-pressed={site.isDark}
      aria-label="Donker thema"
      onClick={() => site.setTheme(site.isDark ? 'light' : 'dark')}
    >
      <Icon name="moon" className="icon--moon" />
      <Icon name="sun" className="icon--sun" />
    </button>
  );
}

function MenuSheetActions(props: {
  org: CustomTemplateOrgInfo;
  site: DemoTravelsSiteContext;
  onNavigate: () => void;
}) {
  const { org, site } = props;
  return (
    <div className="menu-sheet__actions">
      {org.phone && (
        <a
          className="btn btn--primary btn--lg btn--block"
          href={telHref(org.phone)}
          onClick={props.onNavigate}
        >
          <Icon name="phone" />
          <span>{org.phone}</span>
        </a>
      )}
      <label className="menu-sheet__theme switch">
        <span>Donker thema</span>
        <input
          className="switch__input theme-switch"
          type="checkbox"
          checked={site.isDark}
          onChange={(event) => site.setTheme(event.target.checked ? 'dark' : 'light')}
        />
      </label>
    </div>
  );
}

type Menu = ReturnType<typeof useMenu>;

function MenuToggle({ open, toggle, toggleRef }: Pick<Menu, 'open' | 'toggle' | 'toggleRef'>) {
  return (
    <button
      className="icon-btn menu-toggle"
      type="button"
      ref={toggleRef}
      aria-expanded={open}
      aria-controls="menu-sheet"
      aria-label={open ? 'Menu sluiten' : 'Menu openen'}
      onClick={toggle}
    >
      <Icon name="menu" className="icon--menu" />
      <Icon name="close" className="icon--close" />
    </button>
  );
}

export default function DemoTravelsHeader({
  org,
  site,
}: {
  org: CustomTemplateOrgInfo;
  site: DemoTravelsSiteContext;
}) {
  const { open, toggle, close, headerRef, toggleRef } = useMenu();
  const href = (path: string) => `${site.linkBase}${path}`;
  return (
    <header className="site-header" ref={headerRef}>
      <div className="site-bar">
        <Brand org={org} homeHref={href('/')} />
        <nav className="site-nav" aria-label="Hoofdmenu">
          {SITE_NAV_LINKS.map((link) => (
            <a
              key={link.path}
              className="nav-link"
              href={href(link.path)}
              aria-current={link.path === site.currentPath ? 'page' : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <ThemeToggle site={site} />
        {org.phone && <PhoneButton phone={org.phone} />}
        <MenuToggle open={open} toggle={toggle} toggleRef={toggleRef} />
      </div>
      <div className={open ? 'menu-sheet is-open' : 'menu-sheet'} id="menu-sheet">
        {SITE_NAV_LINKS.map((link) => (
          <a
            key={link.path}
            className="menu-sheet__link"
            href={href(link.path)}
            aria-current={link.path === site.currentPath ? 'page' : undefined}
            onClick={close}
          >
            {link.label}
          </a>
        ))}
        <MenuSheetActions org={org} site={site} onNavigate={close} />
      </div>
    </header>
  );
}
