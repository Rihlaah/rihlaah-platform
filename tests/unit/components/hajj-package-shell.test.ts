import { isValidElement, type ReactElement, type ReactNode } from 'react';

import { describe, expect, it, vi } from 'vitest';

import HajjPageShell from '@/components/hajj/shell/HajjPageShell';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// The custom templates call their Google fonts at module scope, which needs Next's font loader.
vi.mock('next/font/google', () => {
  const font = () => ({ className: 'font-mock', variable: '--font-mock' });
  return { Mona_Sans: font, Oswald: font, Roboto: font, Poppins: font, Inter: font };
});
vi.mock('next/font/local', () => ({
  default: () => ({ className: 'font-mock', variable: '--font-mock' }),
}));
// The trackers and pages below the templates create a browser client at module scope.
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

// Card #768: the personal package page sits in the same frame as the season page, in the same
// organization colours, but without any of the analytics and trackers of that page.

const BRANDING = {
  buttonColor: '#7a1f5c',
  textColor: '#1d2a4d',
  backgroundColor: '#fdf6ee',
  headerBackgroundColor: '#123524',
};

function view(checkoutTemplate: string | null): PublicHajjSeasonView {
  return {
    organization: {
      name: 'Acme Reizen',
      slug: 'acme',
      email: 'info@acme.test',
      phone: null,
      checkoutTemplate,
      logoUrl: 'https://cdn.example.test/logo.png',
      ...BRANDING,
      analytics: {
        gaMeasurementId: 'G-TEST',
        gtmContainerId: 'GTM-TEST',
        metaPixelId: '123',
      },
    },
    season: { slug: 'hadj-2027', whatsappNumber: null },
    isPreview: false,
  } as unknown as PublicHajjSeasonView;
}

type Element = ReactElement<Record<string, unknown>>;

/** The element tree of a server component without hooks, its own shell components included. */
function elementsOf(node: ReactNode): Element[] {
  if (Array.isArray(node)) {
    return node.flatMap(elementsOf);
  }
  if (!isValidElement(node)) {
    return [];
  }
  const element = node as Element;
  const type = element.type as { name?: string } | string;
  const isShell = typeof type === 'function' && type.name === 'SkinnedHajjShell';
  const below = isShell
    ? (type as unknown as (props: unknown) => ReactNode)(element.props)
    : (element.props.children as ReactNode);
  return [element, ...elementsOf(below)];
}

function render(checkoutTemplate: string | null, isPrivate: boolean) {
  const elements = elementsOf(
    HajjPageShell({ view: view(checkoutTemplate), isPrivate, children: 'page' }),
  );
  const names = elements.map((element) => (element.type as { name?: string }).name ?? element.type);
  const frame = elements.find((element) => element.props['data-hajj-skin']);
  const header = elements.find((element) => element.props.org);
  return { names, frame, header };
}

describe.each([
  ['generic', null],
  ['Celebrity', 'celebrity-holidays-hajj'],
])('the private frame of the %s skin', (_skin, template) => {
  it('takes its colours from the organization exactly as the season page does', () => {
    const season = render(template, false).frame;
    const packagePage = render(template, true).frame;

    expect(packagePage?.props.style).toEqual(season?.props.style);
    expect(packagePage?.props['data-hajj-skin']).toBe(season?.props['data-hajj-skin']);
    expect(packagePage?.props.className).toBe(season?.props.className);
  });

  it('loads no analytics or tracker, which the season page does', () => {
    expect(render(template, false).names).toContain('HajjPageTrackers');
    expect(render(template, true).names).not.toContain('HajjPageTrackers');
  });
});

describe('the header of the Celebrity skin', () => {
  it('knows the season page from the private package page', () => {
    const template = 'celebrity-holidays-hajj';

    expect(render(template, false).header?.props.isHajjSeasonPage).toBe(true);
    expect(render(template, true).header?.props.isHajjSeasonPage).toBe(false);
  });
});

describe('the branding of an organization without a template of its own', () => {
  it('colours the private frame', () => {
    const style = render(null, true).frame?.props.style as Record<string, string>;

    expect(style['--hajj-accent']).toBe(BRANDING.buttonColor);
    expect(style['--hajj-ink']).toBe(BRANDING.textColor);
    expect(style['--hajj-page']).toBe(BRANDING.backgroundColor);
    expect(style['--hajj-band']).toBe(BRANDING.headerBackgroundColor);
  });
});

describe('the private frame of the Demo Travel skin', () => {
  it('loads no analytics or tracker', () => {
    expect(render('demo-travel', false).names).toContain('HajjPageTrackers');
    expect(render('demo-travel', true).names).not.toContain('HajjPageTrackers');
    expect(render('demo-travel', true).names).toContain('DemoTravelHajjShell');
  });
});
