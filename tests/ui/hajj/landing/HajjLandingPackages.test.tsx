import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjLanding from '@/components/hajj/landing/HajjLanding';

import { OVERVIEW } from '../../../stubs/hajj-overview-view';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// The packages overview sits below the step guide and above the FAQ.

vi.mock('@/components/hajj/landing/HajjHero', () => ({ default: () => null }));
vi.mock('@/components/hajj/guide/HajjGuide', () => ({
  default: () => <div data-testid="guide" />,
}));
vi.mock('@/components/hajj/shell/HajjSkin', () => ({
  resolveHajjSkin: () => ({ photos: null, heroBandStyle: null }),
}));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({ trackHajjEvent: vi.fn() }));

function viewOf(packages: PublicHajjSeasonView['packages']): PublicHajjSeasonView {
  return {
    organization: { name: 'Testreizen', slug: 'testreizen', checkoutTemplate: null },
    season: {
      slug: 'hadj-2027',
      label: 'Hadj mei 2027',
      expectedStartDate: '2027-05-01',
      features: NO_HAJJ_FEATURES,
    },
    registrationState: 'open',
    content: {
      trust: { title: 'Zo helpt Testreizen u', intro: 'Intro', items: [] },
      price: { title: 'Prijs', text: 'Prijzen volgen' },
      faq: [{ question: 'Vraag', answer: 'Antwoord' }],
      phases: [],
      team: { guides: [], reviews: [] },
      days: null,
    },
    steps: [],
    basePath: '/hadj/testreizen/hadj-2027',
    isPreview: false,
    packages,
  } as unknown as PublicHajjSeasonView;
}

async function renderLanding(view: PublicHajjSeasonView) {
  render(<HajjLanding view={view} />, { wrapper: await intlWrapper('nl') });
}

const follows = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('HajjLanding packages overview', () => {
  it('shows it after the step guide and before the FAQ, with the season year', async () => {
    await renderLanding(viewOf(OVERVIEW));

    const section = screen.getByRole('region', { name: 'Hadjpakketten 2027' });
    const faq = screen.getByRole('region', { name: 'Veelgestelde vragen' });
    expect(follows(screen.getByTestId('guide'), section)).toBe(true);
    expect(follows(section, faq)).toBe(true);
  });

  it('shows nothing without an overview', async () => {
    await renderLanding(viewOf(null));

    expect(screen.queryByRole('region', { name: /Hadjpakketten/ })).not.toBeInTheDocument();
    expect(document.getElementById('pakketten')).toBeNull();
  });
});
