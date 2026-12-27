import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import GuideStepCard from '@/components/hajj/guide/GuideStepCard';
import PhotoChooseStep from '@/components/hajj/photo-tool/PhotoChooseStep';
import CompanionStepper from '@/components/hajj/registration/CompanionStepper';
import FormIntro from '@/components/hajj/registration/FormIntro';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { HajjStep } from '@/lib/types/hajj';

const STEP: HajjStep = {
  key: 'paspoort-en-pasfoto',
  number: 4,
  phase: 2,
  title: 'Paspoort en pasfoto uploaden',
  place: 'nusuk',
  durationLabel: '10 min',
  nusukLabel: 'Upload your Documents',
  intro: 'Voeg je documenten toe.',
  how: ['Controleer je gegevens.'],
  needs: [{ term: 'Paspoort', text: 'Je paspoortbestand.' }],
  nusukRequirements: [],
  notes: [],
  videoUrl: null,
  cta: null,
  nextLabel: null,
};

describe('Hajj shared control copy', () => {
  it('says "je" throughout the guide labels and the form/photo instructions', async () => {
    const { container } = render(
      <>
        <GuideStepCard
          step={STEP}
          isFirst={false}
          isLast={false}
          organizationName="Celebrity Hajj"
          basePath="/hadj/demo"
          whatsappNumber={null}
          checks={{}}
          onToggleCheck={vi.fn()}
          onPrevious={vi.fn()}
          onComplete={vi.fn()}
        />
        <FormIntro />
        <CompanionStepper value={0} maximum={5} onChange={vi.fn()} />
        <PhotoChooseStep kind="pasfoto" error={null} isBusy={false} onPick={vi.fn()} />
      </>,
      { wrapper: await intlWrapper('nl') },
    );
    expect(screen.getByRole('heading', { name: 'Dit heb je nodig' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Zo ga je verder' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\b(?:u|uw|uzelf)\b/i);
  });
});
