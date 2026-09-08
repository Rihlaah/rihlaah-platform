import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import OrgAnalytics from '@/components/booking/OrgAnalytics';

describe('OrgAnalytics', () => {
  it('renders the gtag.js loader and inline init script for a valid measurement id', () => {
    render(<OrgAnalytics gaId="G-ABC1234" />);

    const gtagScript = document.querySelector(
      'script[src="https://www.googletagmanager.com/gtag/js?id=G-ABC1234"]',
    );
    expect(gtagScript).not.toBeNull();

    const initScript = document.getElementById('org-ga-init');
    expect(initScript).not.toBeNull();
    expect(initScript?.textContent).toContain("gtag('config', 'G-ABC1234');");
    expect(initScript?.textContent).toContain('window.dataLayer = window.dataLayer || [];');
  });

  it('does not set a cookie_domain override in the init script', () => {
    render(<OrgAnalytics gaId="G-ABC1234" />);

    const initScript = document.getElementById('org-ga-init');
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
