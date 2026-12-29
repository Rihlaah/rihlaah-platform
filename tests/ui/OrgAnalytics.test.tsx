import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import OrgAnalytics from '@/components/booking/OrgAnalytics';

import type { ReactNode } from 'react';

// The real next/script dedupes scripts by their fixed `id` in a module-level
// cache that survives unmounts, so only the first render per id would ever
// produce output. Swap it for a plain <script> element so each test can render
// independently and assert on exactly what OrgAnalytics hands next/script.
vi.mock('next/script', () => ({
  default: ({
    children,
    strategy,
    ...props
  }: {
    children?: ReactNode;
    strategy?: string;
    id?: string;
    src?: string;
    nonce?: string;
  }) => (
    <script data-strategy={strategy} {...props}>
      {children}
    </script>
  ),
}));

const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js?id=G-ABC1234';

function renderLoader(gaMeasurementId: string | null, gtmContainerId: string | null) {
  return render(<OrgAnalytics gaMeasurementId={gaMeasurementId} gtmContainerId={gtmContainerId} />);
}

describe('OrgAnalytics', () => {
  it('renders the gtag.js loader and a cookie-default-preserving inline init script', () => {
    const { container } = renderLoader('G-ABC1234', null);

    expect(container.querySelector(`script[src="${GTAG_SRC}"]`)).not.toBeNull();
    const initScript = container.querySelector('#org-ga-init');
    expect(initScript?.getAttribute('data-strategy')).toBe('afterInteractive');
    expect(initScript?.textContent).toContain('window.dataLayer = window.dataLayer || [];');
    expect(initScript?.textContent).toContain("gtag('config', 'G-ABC1234');");
    expect(initScript?.textContent).not.toContain('cookie_domain');
    expect(container.querySelector('#org-gtm-init')).toBeNull();
  });

  it('renders the GTM bootstrap with the container id and the dataLayer transport flag', () => {
    const { container } = renderLoader(null, 'GTM-ABC123');

    const gtmScript = container.querySelector('#org-gtm-init');
    expect(gtmScript?.getAttribute('data-strategy')).toBe('afterInteractive');
    expect(gtmScript?.textContent).toContain("window.__orgAnalyticsTransport='gtm';");
    expect(gtmScript?.textContent).toContain("https://www.googletagmanager.com/gtm.js?id='+i+dl");
    expect(gtmScript?.textContent).toContain(
      "(window,document,'script','dataLayer','GTM-ABC123');",
    );
    expect(gtmScript?.textContent).not.toContain('cookie_domain');
    expect(container.querySelector('#org-ga-init')).toBeNull();
    expect(container.querySelector('script[src*="gtag/js"]')).toBeNull();
    expect(container.querySelector('noscript')).toBeNull();
  });

  it('loads only GTM when both ids are valid, so GA4 is not double counted', () => {
    const { container } = renderLoader('G-ABC1234', 'GTM-ABC123');

    expect(container.querySelector('#org-gtm-init')).not.toBeNull();
    expect(container.querySelector('#org-ga-init')).toBeNull();
    expect(container.querySelector('script[src*="gtag/js"]')).toBeNull();
  });

  it('falls back to gtag mode when the container id is malformed', () => {
    const { container } = renderLoader('G-ABC1234', 'GTM-ABC"><script>');

    expect(container.querySelector('#org-gtm-init')).toBeNull();
    expect(container.querySelector(`script[src="${GTAG_SRC}"]`)).not.toBeNull();
    expect(container.querySelector('#org-ga-init')).not.toBeNull();
  });

  // The nonce-based script-src blocks inline scripts without the request nonce,
  // which silently disabled both loaders on the CSP-protected booking pages.
  it('puts the CSP nonce on the GTM bootstrap', () => {
    const { container } = render(
      <OrgAnalytics gaMeasurementId={null} gtmContainerId="GTM-ABC123" nonce="n0nce" />,
    );

    expect(container.querySelector('#org-gtm-init')?.getAttribute('nonce')).toBe('n0nce');
  });

  it('puts the CSP nonce on both gtag scripts', () => {
    const { container } = render(
      <OrgAnalytics gaMeasurementId="G-ABC1234" gtmContainerId={null} nonce="n0nce" />,
    );

    expect(container.querySelector(`script[src="${GTAG_SRC}"]`)?.getAttribute('nonce')).toBe(
      'n0nce',
    );
    expect(container.querySelector('#org-ga-init')?.getAttribute('nonce')).toBe('n0nce');
  });

  it.each([
    ['both null', null, null],
    ['lowercase GA prefix', 'g-abc1234', null],
    ['wrong GA prefix', 'UA-123456-1', null],
    ['too short GA id', 'G-ABC', null],
    ['GA script-injection attempt', "G-ABC123'; alert(1); //", null],
    ['empty GA string', '', null],
    ['GTM script-injection attempt', null, 'GTM-ABC"><script>'],
    ['both malformed', 'G-ABC', 'gtm-abc123'],
  ])('renders nothing when no id is valid (%s)', (_label, gaMeasurementId, gtmContainerId) => {
    const { container } = renderLoader(gaMeasurementId, gtmContainerId);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('OrgAnalytics consent', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ['gtag', 'G-ABC1234', null, '#org-ga-init', "gtag('config'"],
    ['GTM', null, 'GTM-ABC123', '#org-gtm-init', "'gtm.start'"],
  ])('sets the %s consent default before the tag starts', (_mode, ga, gtm, selector, start) => {
    const { container } = renderLoader(ga, gtm);

    const script = container.querySelector(selector)?.textContent ?? '';
    expect(script.indexOf("'consent','default'")).toBeGreaterThan(-1);
    expect(script.indexOf("'consent','default'")).toBeLessThan(script.indexOf(start));
  });

  it('revokes the pixel consent before its init', () => {
    const { container } = render(
      <OrgAnalytics gaMeasurementId={null} gtmContainerId={null} metaPixelId="599569950607562" />,
    );

    const script = container.querySelector('#org-meta-pixel-init')?.textContent ?? '';
    expect(script.indexOf("fbq('consent','revoke')")).toBeGreaterThan(-1);
    expect(script.indexOf("fbq('consent','revoke')")).toBeLessThan(script.indexOf("fbq('init'"));
  });

  it('starts the tags without a consent state when PostHog is not configured', () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');

    const { container } = render(
      <OrgAnalytics
        gaMeasurementId="G-ABC1234"
        gtmContainerId={null}
        metaPixelId="599569950607562"
      />,
    );

    const scripts = container.innerHTML;
    expect(scripts).toContain("gtag('config', 'G-ABC1234')");
    expect(scripts).toContain("fbq('init','599569950607562')");
    expect(scripts).not.toContain("'consent'");
  });
});

describe('OrgAnalytics Meta pixel', () => {
  const PIXEL_ID = '599569950607562';

  it('renders the fbevents bootstrap, init and PageView with the common params', () => {
    const { container } = render(
      <OrgAnalytics gaMeasurementId={null} gtmContainerId={null} metaPixelId={PIXEL_ID} />,
    );

    const pixelScript = container.querySelector('#org-meta-pixel-init');
    expect(pixelScript?.getAttribute('data-strategy')).toBe('afterInteractive');
    expect(pixelScript?.textContent).toContain('https://connect.facebook.net/en_US/fbevents.js');
    expect(pixelScript?.textContent).toContain(`fbq('init','${PIXEL_ID}')`);
    expect(pixelScript?.textContent).toContain("fbq('track','PageView',{page_title:document.title");
    expect(pixelScript?.textContent).toContain("plugin:'Rihlaah'");
    expect(pixelScript?.textContent).toContain('{eventID:crypto.randomUUID()}');
  });

  it('loads next to GTM mode and next to gtag mode', () => {
    const gtm = render(
      <OrgAnalytics gaMeasurementId={null} gtmContainerId="GTM-ABC123" metaPixelId={PIXEL_ID} />,
    );
    expect(gtm.container.querySelector('#org-gtm-init')).not.toBeNull();
    expect(gtm.container.querySelector('#org-meta-pixel-init')).not.toBeNull();
    gtm.unmount();

    const gtag = render(
      <OrgAnalytics gaMeasurementId="G-ABC1234" gtmContainerId={null} metaPixelId={PIXEL_ID} />,
    );
    expect(gtag.container.querySelector('#org-ga-init')).not.toBeNull();
    expect(gtag.container.querySelector('#org-meta-pixel-init')).not.toBeNull();
  });

  it('passes the CSP nonce to the pixel script', () => {
    const { container } = render(
      <OrgAnalytics
        gaMeasurementId={null}
        gtmContainerId={null}
        metaPixelId={PIXEL_ID}
        nonce="abc"
      />,
    );

    expect(container.querySelector('#org-meta-pixel-init')?.getAttribute('nonce')).toBe('abc');
  });

  it.each([null, undefined, '', 'abc', "1234567890');alert(1)//"])(
    'renders no pixel for %s',
    (metaPixelId) => {
      const { container } = render(
        <OrgAnalytics gaMeasurementId={null} gtmContainerId={null} metaPixelId={metaPixelId} />,
      );

      expect(container.innerHTML).toBe('');
    },
  );
});
