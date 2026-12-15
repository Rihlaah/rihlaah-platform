import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjGuide from '@/components/hajj/guide/HajjGuide';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { HajjStep } from '@/lib/types/hajj';

const trackGaEvent = vi.fn();
const trackHajjStepView = vi.fn();
const trackHajjEvent = vi.fn();

vi.mock('@/lib/analytics/ga', () => ({
  trackGaEvent: (...args: unknown[]) => trackGaEvent(...args),
}));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({
  trackHajjStepView: (...args: unknown[]) => trackHajjStepView(...args),
  trackHajjEvent: (...args: unknown[]) => trackHajjEvent(...args),
}));

// Card #703: the guide (the steps of the Hajj page) in Dutch, English and Arabic, and the Celebrity
// Hajj voice that stays Dutch.

function stepOf(overrides: Partial<HajjStep> & Pick<HajjStep, 'key' | 'number'>): HajjStep {
  return {
    phase: 1,
    title: `Titel ${overrides.number}`,
    place: 'nusuk',
    durationLabel: null,
    nusukLabel: null,
    intro: 'Kies [[Start Registration]] om verder te gaan.',
    how: ['Open [[Upload your Documents]].'],
    needs: [{ term: 'Paspoort', text: 'Geldig tot na de reis.' }],
    nusukRequirements: ['Witte achtergrond'],
    notes: ['Let goed op'],
    videoUrl: null,
    cta: null,
    nextLabel: null,
    ...overrides,
  };
}

const STEPS: HajjStep[] = [
  stepOf({ key: 'aanmelden', number: 1, place: 'organization' }),
  stepOf({ key: 'paspoort-en-pasfoto', number: 2, phase: 2 }),
  stepOf({ key: 'e-wallet', number: 3, phase: 3, nusukLabel: 'E-wallet' }),
];

const TEXTS: Record<EnabledLocale, Record<string, string>> = {
  nl: {
    where: 'Waar bent u nu?',
    justStarted: 'Ik begin net',
    startAt: 'Start bij stap 1',
    stepOf: 'Stap 1 van 3',
    next: 'Gelukt, volgende stap →',
    previous: '← Vorige',
    need: 'Dit heeft u nodig',
    note: 'Let op',
    badge: 'Bij Testreizen',
  },
  en: {
    where: 'Where are you now?',
    justStarted: 'I am just starting',
    startAt: 'Start at step 1',
    stepOf: 'Step 1 of 3',
    next: 'Done, next step →',
    previous: '← Previous',
    need: 'What you need',
    note: 'Note',
    badge: 'With Testreizen',
  },
  ar: {
    where: 'أين أنت الآن؟',
    justStarted: 'أنا في البداية',
    startAt: 'ابدأ من الخطوة 1',
    stepOf: 'الخطوة 1 من 3',
    next: 'تم، الخطوة التالية ←',
    previous: '→ السابق',
    need: 'ما تحتاج إليه',
    note: 'ملاحظة',
    badge: 'لدى \u2068Testreizen\u2069',
  },
};

async function renderGuide(locale: EnabledLocale, informal = false) {
  return render(
    <HajjCopyProvider informal={informal}>
      <HajjGuide
        steps={STEPS}
        phaseLabels={['Voorbereiden', 'Nusuk', 'Afronden']}
        title="Uw Hadj-reis"
        intro="Zo regelt u alles."
        organizationName="Testreizen"
        orgSlug="test-org"
        seasonSlug="2027"
        basePath="/hadj/test-org/2027"
        whatsappNumber={null}
      />
    </HajjCopyProvider>,
    { wrapper: await intlWrapper(locale) },
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  trackGaEvent.mockClear();
  trackHajjStepView.mockClear();
  trackHajjEvent.mockClear();
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

describe('guide', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: writes the picker, the progress and the buttons',
    async (locale) => {
      await renderGuide(locale);
      const texts = TEXTS[locale] ?? {};

      expect(await screen.findByText(texts.where ?? '')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: new RegExp(texts.justStarted ?? '') }),
      ).toBeInTheDocument();
      expect(screen.getByText(texts.startAt ?? '')).toBeInTheDocument();
      expect(screen.getAllByText(texts.stepOf ?? '').length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: texts.previous ?? '' })).toBeDisabled();
      expect(screen.getByText(texts.badge ?? '')).toBeInTheDocument();
    },
  );

  it.each(['nl', 'en', 'ar'] as const)(
    '%s: moves on with the next button in the same language',
    async (locale) => {
      await renderGuide(locale);
      const texts = TEXTS[locale] ?? {};

      await userEvent.click(
        await screen.findByRole('button', { name: new RegExp(texts.justStarted ?? '') }),
      );
      await userEvent.click(screen.getByRole('button', { name: texts.next ?? '' }));

      expect(
        screen.getByRole('heading', { level: 3, name: /Titel 3|Titel 2/ }),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 4, name: texts.need ?? '' })).toBeInTheDocument();
      expect(screen.getByRole('complementary', { name: texts.note ?? '' })).toBeInTheDocument();
    },
  );

  it('keeps Nusuk buttons and the typed texts readable inside Arabic text', async () => {
    await renderGuide('ar');

    const intro = screen.getByText(/Kies/).closest('p');
    expect(intro).toHaveAttribute('dir', 'auto');
    const chip = within(intro as HTMLElement).getByText('Start Registration');
    expect(chip.tagName).toBe('KBD');
    expect(chip).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('heading', { level: 3, name: /Titel 1/ })).toHaveAttribute(
      'dir',
      'auto',
    );
  });

  it('keeps the Celebrity Hajj voice for Dutch and uses the catalog for other languages', async () => {
    const { unmount } = await renderGuide('nl', true);
    expect(await screen.findByText('Waar sta je in je voorbereiding?')).toBeInTheDocument();
    unmount();

    await renderGuide('en', true);
    expect(await screen.findByText('Where are you now?')).toBeInTheDocument();
    expect(screen.queryByText('Waar sta je in je voorbereiding?')).not.toBeInTheDocument();
  });

  it('reports the same analytics events in every language', async () => {
    const payloads: Record<string, unknown[][]> = {};
    for (const locale of ['nl', 'en', 'ar'] as const) {
      trackGaEvent.mockClear();
      trackHajjStepView.mockClear();
      trackHajjEvent.mockClear();
      const { unmount } = await renderGuide(locale);
      await userEvent.click(
        await screen.findByRole('button', { name: new RegExp(TEXTS[locale]?.justStarted ?? '') }),
      );
      await userEvent.click(screen.getByRole('button', { name: TEXTS[locale]?.next ?? '' }));
      payloads[locale] = [
        ...trackGaEvent.mock.calls,
        ...trackHajjStepView.mock.calls,
        ...trackHajjEvent.mock.calls,
      ];
      unmount();
      window.localStorage.clear();
      window.history.replaceState(null, '', '/');
    }

    expect(payloads.nl?.length).toBeGreaterThan(0);
    expect(payloads.en).toEqual(payloads.nl);
    expect(payloads.ar).toEqual(payloads.nl);
  });
});
