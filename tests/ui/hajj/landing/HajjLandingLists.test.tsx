import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { type HajjSeasonFeatures, NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjLanding from '@/components/hajj/landing/HajjLanding';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjSeasonContent, PublicHajjSeasonView } from '@/lib/types/hajj';

// UC-PLAT-922: the default look shows the lists of the season form when their switch is on.

vi.mock('@/components/hajj/landing/HajjHero', () => ({ default: () => null }));
vi.mock('@/components/hajj/guide/HajjGuide', () => ({ default: () => null }));
// The skin pulls in the booking templates; the generic skin has no photos.
vi.mock('@/components/hajj/shell/HajjSkin', () => ({
  resolveHajjSkin: () => ({ photos: null, heroBandStyle: null }),
}));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({ trackHajjEvent: vi.fn() }));

const OWN_DAYS = [{ place: 'Qa-Mina', text: 'Wij verblijven in tent 12.' }];
const TEAM: HajjSeasonContent['team'] = {
  guides: [{ name: 'Yusuf Qa', role: 'Reisleider', text: '', languages: '', photo: null }],
  reviews: [{ quote: 'Alles was goed geregeld.', author: 'Fatima, hadj 2025' }],
};

function viewOf(
  features: Partial<HajjSeasonFeatures>,
  content: Partial<HajjSeasonContent> = {},
): PublicHajjSeasonView {
  return {
    organization: { name: 'Testreizen', slug: 'testreizen', checkoutTemplate: null },
    season: { slug: 'hadj-2027', features: { ...NO_HAJJ_FEATURES, ...features } },
    registrationState: 'open',
    content: {
      trust: { title: 'Zo helpt Testreizen u', intro: 'Intro', items: [] },
      price: { title: 'Prijs', text: 'Prijzen volgen' },
      faq: [],
      phases: [],
      team: { guides: [], reviews: [] },
      days: null,
      ...content,
    },
    steps: [],
    basePath: '/hadj/testreizen/hadj-2027',
    isPreview: false,
  } as unknown as PublicHajjSeasonView;
}

async function renderLanding(view: PublicHajjSeasonView) {
  render(<HajjLanding view={view} />, { wrapper: await intlWrapper('nl') });
}

describe('HajjLanding days', () => {
  it('shows the own days when the days are switched on', async () => {
    await renderLanding(viewOf({ dates: true }, { days: OWN_DAYS }));

    expect(screen.getByRole('heading', { name: 'Qa-Mina' })).toBeInTheDocument();
    expect(screen.getByText('Wij verblijven in tent 12.')).toBeInTheDocument();
  });

  it('shows the six standard days without own days', async () => {
    await renderLanding(viewOf({ dates: true }));

    expect(screen.getByRole('heading', { name: 'Naar Mina' })).toBeInTheDocument();
  });

  it('shows no days when the days are switched off, own days or not', async () => {
    await renderLanding(viewOf({ dates: false }, { days: OWN_DAYS }));

    expect(screen.queryByRole('heading', { name: 'De dagen van de hadj' })).not.toBeInTheDocument();
    expect(screen.queryByText('Qa-Mina')).not.toBeInTheDocument();
  });
});

describe('HajjLanding guides and reviews', () => {
  it('shows the guides and the reviews when the team is switched on', async () => {
    await renderLanding(viewOf({ team: true }, { team: TEAM }));

    expect(screen.getByRole('heading', { name: 'Yusuf Qa' })).toBeInTheDocument();
    expect(screen.getByText('Reisleider')).toBeInTheDocument();
    expect(screen.getByText('Alles was goed geregeld.')).toBeInTheDocument();
    expect(screen.getByText('Fatima, hadj 2025')).toBeInTheDocument();
  });

  it('shows the reviews without guides', async () => {
    await renderLanding(viewOf({ team: true }, { team: { ...TEAM, guides: [] } }));

    expect(screen.queryByRole('heading', { name: 'Je begeleiders' })).not.toBeInTheDocument();
    expect(screen.getByText('Alles was goed geregeld.')).toBeInTheDocument();
  });

  it('shows neither when the team is switched off', async () => {
    await renderLanding(viewOf({ team: false }, { team: TEAM }));

    expect(screen.queryByText('Yusuf Qa')).not.toBeInTheDocument();
    expect(screen.queryByText('Alles was goed geregeld.')).not.toBeInTheDocument();
  });
});
