'use client';

// Demo Travel checkout template: the page frame of the demotravel.nl site (header, content, footer).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import './demo-travel-site.css';

import { type ReactNode, useCallback, useEffect, useState } from 'react';

import { resolveSiteLinkBase } from '@/lib/utils/demo-travel-site-links';

import { DEMO_TRAVEL_FONT_VARIABLES } from './DemoTravelsFonts';
import DemoTravelsFooter from './DemoTravelsFooter';
import DemoTravelsHeader from './DemoTravelsHeader';
import { DemoTravelsIconSprite } from './DemoTravelsIcons';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

type Theme = 'light' | 'dark';

// Same key as the site, so the choice carries over on the proxied host.
const THEME_STORAGE_KEY = 'demotravel-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export interface DemoTravelsSiteContext {
  linkBase: string;
  isDark: boolean;
  setTheme: (theme: Theme) => void;
  // The menu link of the page that is open, if it has one.
  currentPath?: string;
}

function readStoredTheme(): Theme | null {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

// An explicit choice wins; without one the system preference decides (the stylesheet does the same).
function useDemoTravelsSite(org: CustomTemplateOrgInfo) {
  const [theme, setThemeState] = useState<Theme | null>(null);
  const [systemDark, setSystemDark] = useState(false);
  const [linkBase, setLinkBase] = useState('');

  useEffect(() => {
    setThemeState(readStoredTheme());
    setLinkBase(resolveSiteLinkBase(window.location.pathname, org.website));
    if (typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const media = window.matchMedia(DARK_QUERY);
    setSystemDark(media.matches);
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [org.website]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage unavailable (private mode): the choice lasts for this page view only.
    }
  }, []);

  return { theme, site: { linkBase, isDark: theme ? theme === 'dark' : systemDark, setTheme } };
}

interface DemoTravelsShellProps {
  org: CustomTemplateOrgInfo;
  currentPath?: string;
  children: ReactNode;
}

// Page frame shared by every Demo Travel page. The `dts-root` class scopes the site stylesheet.
export default function DemoTravelsShell({ org, currentPath, children }: DemoTravelsShellProps) {
  const { theme, site: siteState } = useDemoTravelsSite(org);
  const site = { ...siteState, currentPath };
  return (
    <div
      className={`dts-root ${DEMO_TRAVEL_FONT_VARIABLES} flex min-h-screen flex-col`}
      data-theme={theme ?? undefined}
    >
      <a className="skip-link" href="#main">
        Naar de inhoud
      </a>
      <DemoTravelsIconSprite />
      <DemoTravelsHeader org={org} site={site} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <DemoTravelsFooter org={org} site={site} />
    </div>
  );
}
