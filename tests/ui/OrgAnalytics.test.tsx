import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import OrgAnalytics from '@/components/booking/OrgAnalytics';

// next/script inserts real <script> nodes into the document outside the
// React tree and keeps them cached even after the component unmounts (by
// design — Next avoids reloading a script that's already loaded). Clear
// them between tests so one test's loader script can't leak into the next.
afterEach(() => {
  document
    .querySelectorAll('script[src*="googletagmanager"], #org-ga-init')
    .forEach((node) => node.remove());
});

describe('OrgAnalytics', () => {
  // next/script dedupes inline scripts by their fixed `id` across renders
  // (even after unmount) to avoid re-executing the same script — so this
  // stays a single render/test covering every assertion about the output,
  // rather than several renders that would silently no-op after the first.
  it('renders the gtag.js loader and a cookie-default-preserving inline init script', () => {
    render(<OrgAnalytics gaId="G-ABC1234" />);

    const gtagScript = document.querySelector(
      'script[src="https://www.googletagmanager.com/gtag/js?id=G-ABC1234"]',
    );
    expect(gtagScript).not.toBeNull();

    const initScript = document.getElementById('org-ga-init');
    expect(initScript).not.toBeNull();
    expect(initScript?.textContent).toContain('window.dataLayer = window.dataLayer || [];');
    expect(initScript?.textContent).toContain("gtag('config', 'G-ABC1234');");
    expect(initScript?.textContent).not.toContain('cookie_domain');
  });

  it.each([
    ['lowercase prefix', 'g-abc1234'],
    ['wrong prefix', 'UA-123456-1'],
    ['too short id', 'G-ABC'],
    ['script-injection attempt', "G-ABC123'; alert(1); //"],
    ['empty string', ''],
  ])('renders nothing for an invalid measurement id (%s)', (_label, gaId) => {
    const { container } = render(<OrgAnalytics gaId={gaId} />);
    expect(container).toBeEmptyDOMElement();
    expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull();
  });
});
