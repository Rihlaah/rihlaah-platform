import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CELEBRITY_FAQ_TOPICS } from '@/lib/services/hajj/celebrity-faq';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import HajjLanding from '@/components/hajj/landing/HajjLanding';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #847: Celebrity Hajj has its own FAQ section; every other organization keeps the short list.

const QUESTION_COUNT = 32;

const mocks = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/components/hajj/landing/HajjHero', () => ({ default: () => null }));
vi.mock('@/components/hajj/guide/HajjGuide', () => ({ default: () => null }));
vi.mock('@/components/hajj/shell/HajjSkin', () => ({
  resolveHajjSkin: () => ({ photos: null, heroBandStyle: null }),
}));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({ trackHajjEvent: mocks.track }));

function viewOf(checkoutTemplate: string | null): PublicHajjSeasonView {
  return {
    organization: { name: 'Testreizen', slug: 'testreizen', checkoutTemplate },
    season: { slug: 'hadj-2027', features: NO_HAJJ_FEATURES },
    registrationState: 'open',
    content: {
      trust: { title: 'Zo helpen we', intro: 'Intro', items: [] },
      price: { title: 'Prijs', text: 'Prijzen volgen' },
      faq: [{ question: 'Eigen vraag?', answer: 'Eigen antwoord.' }],
      phases: [],
      team: { guides: [], reviews: [] },
      days: null,
    },
    steps: [],
    basePath: '/hadj/testreizen/hadj-2027',
    isPreview: false,
  } as unknown as PublicHajjSeasonView;
}

async function renderLanding(checkoutTemplate: string | null) {
  render(<HajjLanding view={viewOf(checkoutTemplate)} />, { wrapper: await intlWrapper('nl') });
}

beforeEach(() => mocks.track.mockClear());

describe('FAQ of the Hajj page', () => {
  it.each([null, 'basic', 'demo-travels'])('keeps the short list for template %s', async (key) => {
    await renderLanding(key);

    expect(screen.getByRole('button', { name: 'Eigen vraag?' })).toBeInTheDocument();
    expect(screen.queryByText('Onderwerpen')).not.toBeInTheDocument();
    expect(screen.queryByText('020 616 7899')).not.toBeInTheDocument();
  });

  it.each(['celebrity-holidays-hajj', 'celebrity-holidays-hadj'])(
    'shows the new section for template %s',
    async (key) => {
      await renderLanding(key);

      expect(
        screen.getByRole('heading', { level: 2, name: 'Veelgestelde vragen over de hadj' }),
      ).toBeInTheDocument();
      expect(screen.queryByText('Eigen vraag?')).not.toBeInTheDocument();
    },
  );
});

describe('Celebrity Hajj FAQ section', () => {
  it('links every topic to the part of the page with its questions', async () => {
    await renderLanding('celebrity-holidays-hajj');
    const topicList = within(screen.getByRole('navigation', { name: 'Onderwerpen' }));

    CELEBRITY_FAQ_TOPICS.forEach(({ id, title, questions }) => {
      const link = topicList.getByRole('link', { name: `${title} ${questions.length} vragen` });
      const anchor = id === 'pakketten' ? 'faq-pakketten' : id;
      expect(link).toHaveAttribute('href', `#${anchor}`);
      const topic = document.getElementById(anchor);
      questions.forEach((item) => expect(topic).toHaveTextContent(item.question));
    });
  });

  it('leaves #pakketten to the packages overview', async () => {
    await renderLanding('celebrity-holidays-hajj');

    expect(document.getElementById('pakketten')).toBeNull();
  });

  it('starts with only the first answer open and toggles by keyboard', async () => {
    const user = userEvent.setup();
    await renderLanding('celebrity-holidays-hajj');
    const questions = screen.getAllByRole('button');

    expect(questions).toHaveLength(QUESTION_COUNT);
    expect(questions.map((row) => row.getAttribute('aria-expanded'))).toEqual([
      'true',
      ...Array(QUESTION_COUNT - 1).fill('false'),
    ]);

    questions[5].focus();
    await user.keyboard('{Enter}');
    expect(questions[5]).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(' ');
    expect(questions[5]).toHaveAttribute('aria-expanded', 'false');
    expect(mocks.track.mock.calls).toEqual([['faq_open', { target: 'q6' }]]);
  });

  it('opens WhatsApp and calls on the number of Celebrity Hajj', async () => {
    await renderLanding('celebrity-holidays-hajj');

    expect(screen.getByRole('link', { name: 'Stel je vraag via WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/31206167899',
    );
    expect(screen.getByRole('link', { name: '020 616 7899' })).toHaveAttribute(
      'href',
      'tel:0206167899',
    );
  });
});
