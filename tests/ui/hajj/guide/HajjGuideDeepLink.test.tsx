import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HajjGuide from '@/components/hajj/guide/HajjGuide';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjStep } from '@/lib/types/hajj';

// Card #847: a link to a part of the page outside the guide (a FAQ topic) is not a link to a step.

vi.mock('@/lib/analytics/ga', () => ({ trackGaEvent: vi.fn() }));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({
  trackHajjStepView: vi.fn(),
  trackHajjEvent: vi.fn(),
}));

const scrolledTo: Element[] = [];

const STEPS = [1, 2].map((number) => ({
  key: `stap${number}`,
  number,
  phase: 1,
  title: `Titel ${number}`,
  place: 'organization',
  durationLabel: null,
  nusukLabel: null,
  intro: `Uitleg ${number}`,
  how: [],
  needs: [],
  nusukRequirements: [],
  notes: [],
  videoUrl: null,
  cta: null,
  nextLabel: null,
})) as HajjStep[];

async function openPageAt(hash: string) {
  window.location.hash = hash;
  render(
    <>
      <HajjGuide
        steps={STEPS}
        phaseLabels={['Voorbereiden']}
        title="Stappen"
        intro="Intro"
        organizationName="Testreizen"
        orgSlug="test-org"
        seasonSlug="2027"
        basePath="/hadj/test-org/2027"
        whatsappNumber={null}
      />
      <section id="betaling">Betaling</section>
    </>,
    { wrapper: await intlWrapper('nl') },
  );
  await waitFor(() => expect(scrolledTo.length).toBeGreaterThan(0));
}

beforeEach(() => {
  scrolledTo.length = 0;
  window.localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolledTo.push(this);
  });
});
afterEach(() => {
  window.location.hash = '';
});

describe('HajjGuide deep links', () => {
  it('scrolls to a FAQ topic instead of the open step', async () => {
    await openPageAt('#betaling');
    expect(scrolledTo.map((element) => element.id)).toEqual(['betaling']);
  });

  it('still scrolls to the step of a step link', async () => {
    await openPageAt('#stap-2');
    expect(scrolledTo.at(-1)?.id).toBe('stap-2-stap2');
  });

  it('still scrolls to the open step for an unknown hash', async () => {
    await openPageAt('#bestaat-niet');
    expect(scrolledTo.at(-1)?.id).toBe('stap-1-stap1');
  });
});
