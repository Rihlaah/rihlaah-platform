import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import GuideStepCard, { type GuideStepCardProps } from '@/components/hajj/guide/GuideStepCard';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjStep } from '@/lib/types/hajj';

// Card #683 finding 2026-12-11: before registration opens, step 1 can only be read: no
// "Ik heb mij al aangemeld" and the next button says "Volgende stap bekijken".

const STEP_ONE: HajjStep = {
  key: 'aanmelden',
  number: 1,
  phase: 1,
  title: 'Aanmelden bij Demo Travel',
  place: 'organization',
  durationLabel: null,
  nusukLabel: null,
  intro: 'Meld je hieronder aan.',
  how: [],
  needs: [],
  nusukRequirements: [],
  notes: [],
  videoUrl: null,
  cta: null,
  nextLabel: null,
};

async function renderStepOne(overrides: Partial<GuideStepCardProps>) {
  render(
    <GuideStepCard
      step={STEP_ONE}
      isFirst
      isLast={false}
      organizationName="Demo Travel"
      basePath="/hadj/umrah-travel/hadj-2028"
      whatsappNumber={null}
      checks={{}}
      registrationSlot={<div>Formulier</div>}
      onAlreadyRegistered={vi.fn()}
      onToggleCheck={vi.fn()}
      onPrevious={vi.fn()}
      onComplete={vi.fn()}
      {...overrides}
    />,
    { wrapper: await intlWrapper('nl') },
  );
}

describe('GuideStepCard step 1', () => {
  it('before registration opens: "Volgende stap bekijken" and no "Ik heb mij al aangemeld"', async () => {
    await renderStepOne({ isReadOnly: true, hidesIntro: true, offersAlreadyRegistered: false });

    expect(screen.getByRole('button', { name: /Volgende stap bekijken/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gelukt, volgende stap/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Ik heb mij al bij jullie aangemeld/ }),
    ).not.toBeInTheDocument();
  });

  it('a closed season keeps "Gelukt, volgende stap" and "Ik heb mij al aangemeld"', async () => {
    await renderStepOne({ hidesIntro: true, offersAlreadyRegistered: true });

    expect(screen.getByRole('button', { name: /Gelukt, volgende stap/ })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ik heb mij al bij jullie aangemeld/ }),
    ).toBeInTheDocument();
  });
});
