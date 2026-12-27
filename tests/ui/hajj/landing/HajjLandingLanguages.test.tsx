import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FaqBlock from '@/components/hajj/landing/FaqBlock';
import GenericHajjHero from '@/components/hajj/landing/GenericHajjHero';
import HajjHero from '@/components/hajj/landing/HajjHero';
import HelpBlock from '@/components/hajj/landing/HelpBlock';
import HeroActions from '@/components/hajj/landing/HeroActions';
import RegistrationNotice from '@/components/hajj/landing/RegistrationNotice';
import FloatingWhatsApp from '@/components/hajj/shell/FloatingWhatsApp';
import GenericHajjFooter from '@/components/hajj/shell/GenericHajjFooter';
import GenericHajjHeader from '@/components/hajj/shell/GenericHajjHeader';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { PublicHajjSeasonView } from '@/lib/types/hajj';

const mocks = vi.hoisted(() => ({ trackHajjEvent: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({
  trackHajjEvent: mocks.trackHajjEvent,
}));

// Card #703: the landing page and the shell of the generic Hajj page in English and Arabic. The
// Dutch copy is covered by the existing tests of each part.

function viewOf(overrides: Record<string, unknown> = {}): PublicHajjSeasonView {
  return {
    organization: {
      name: 'Testreizen',
      email: 'info@example.test',
      phone: '+31 20 123 45 67',
      headerImageUrl: null,
    },
    season: {
      label: 'Hadj mei 2027',
      hijriYear: 1448,
      communityUrl: 'https://whatsapp.com/channel/abc',
      registrationOpensAt: '2027-03-01T10:00:00Z',
    },
    registrationState: 'open',
    content: { heroIntro: 'Intro tekst', heroBody: 'Body tekst', heroTitle: 'Uw hadj' },
    ...overrides,
  } as unknown as PublicHajjSeasonView;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('hero', () => {
  it('shows the register button, the channel and the cover picture in English', async () => {
    const view = viewOf({
      organization: { name: 'Testreizen', headerImageUrl: 'https://example.test/c.jpg' },
    });
    render(<GenericHajjHero view={view} eyebrow="HADJ MEI 2027 · 1448 AH" title="Uw hadj" />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByRole('link', { name: 'Register' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Follow our WhatsApp channel' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Cover photo' })).toBeInTheDocument();
  });

  it('shows them in Arabic and lets typed texts choose their own direction', async () => {
    render(<GenericHajjHero view={viewOf()} eyebrow="HADJ MEI 2027 · 1448 هـ" title="Uw hadj" />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByRole('link', { name: 'التسجيل' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'تابع قناتنا على WhatsApp' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('dir', 'auto');
    expect(screen.getByText('Intro tekst')).toHaveAttribute('dir', 'auto');
  });

  it.each([
    ['nl', 'HADJ MEI 2027 · 1448 AH'],
    ['en', 'HADJ MEI 2027 · 1448 AH'],
    ['ar', 'HADJ MEI 2027 · 1448 هـ'],
  ] as const)(
    '%s: the eyebrow keeps the season label and only the era mark follows the language',
    async (locale, expected) => {
      render(<HajjHero view={viewOf()} photos={null} />, { wrapper: await intlWrapper(locale) });

      expect(screen.getByText(expected)).toBeInTheDocument();
    },
  );
});

describe('registration notice', () => {
  it('says when registration opens, in the language of the visitor', async () => {
    const view = viewOf({ registrationState: 'not_open' });
    render(<RegistrationNotice view={view} />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByText('De vooraanmelding opent op 1 maart 2027')).toBeInTheDocument();
    expect(
      screen.getByText('Je kunt de stappen hieronder alvast bekijken en je voorbereiden.'),
    ).toBeInTheDocument();

    const english = render(<RegistrationNotice view={view} />, {
      wrapper: await intlWrapper('en'),
    });
    expect(english.getByText('Pre-registration opens on 1 March 2027')).toBeInTheDocument();
    expect(english.getByText('You can already go through the steps below.')).toBeInTheDocument();
  });

  it('says it is closed in Arabic and keeps the contact details left to right', async () => {
    render(<RegistrationNotice view={viewOf({ registrationState: 'closed' })} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByText('التسجيل المسبق مغلق')).toBeInTheDocument();
    expect(screen.getByText('هل لديك سؤال؟ تواصل مع \u2068Testreizen\u2069.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'info@example.test' })).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('link', { name: '+31 20 123 45 67' })).toHaveAttribute('dir', 'ltr');
  });
});

describe('FAQ and help', () => {
  const faq = [{ question: 'Wat is Nusuk?', answer: 'Het platform.' }];

  it.each([
    ['nl', 'Veelgestelde vragen'],
    ['en', 'Frequently asked questions'],
    ['ar', 'الأسئلة الشائعة'],
  ] as const)('%s: titles the FAQ and shows the typed question as typed', async (locale, title) => {
    render(<FaqBlock items={faq} />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    const question = screen.getByRole('button', { name: 'Wat is Nusuk?' });
    expect(within(question).getByText('Wat is Nusuk?')).toHaveAttribute('dir', 'auto');
  });

  it('gives typed help texts their own direction', async () => {
    const trust = {
      title: 'Zo helpt Testreizen u',
      intro: 'Intro',
      items: [{ title: 'Gratis', subtitle: 'Vooraanmelding', text: 'Kost niets' }],
    };
    render(<HelpBlock trust={trust} priceText="Prijzen volgen" photo={null} />, {
      wrapper: await intlWrapper('ar'),
    });

    for (const text of ['Zo helpt Testreizen u', 'Gratis', 'Vooraanmelding', 'Prijzen volgen']) {
      expect(screen.getByText(text)).toHaveAttribute('dir', 'auto');
    }
  });
});

describe('shell', () => {
  it('offers the language switcher in the generic header, with a translated logo name', async () => {
    const organization = { companyName: 'Testreizen', logoUrl: 'https://example.test/l.png' };
    render(<GenericHajjHeader org={organization as never} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('combobox', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: 'Testreizen logo' })).not.toHaveLength(0);
  });

  it('translates the footer contact link and keeps the phone number left to right', async () => {
    const organization = {
      companyName: 'Testreizen',
      email: 'a@b.test',
      phone: '+31 20 123 45 67',
    };
    render(<GenericHajjFooter org={organization as never} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('link', { name: 'تواصل معنا' })).toHaveAttribute(
      'href',
      'mailto:a@b.test',
    );
    expect(screen.getByRole('link', { name: '+31 20 123 45 67' })).toHaveAttribute('dir', 'ltr');
  });

  it.each([
    ['nl', 'Stuur ons een bericht via WhatsApp'],
    ['en', 'Send us a message on WhatsApp'],
    ['ar', 'أرسل لنا رسالة عبر WhatsApp'],
  ] as const)('%s: labels the floating WhatsApp link', async (locale, label) => {
    render(<FloatingWhatsApp whatsappHref="https://wa.me/31612345678" />, {
      wrapper: await intlWrapper(locale),
    });

    expect(screen.getAllByRole('link', { name: label })).not.toHaveLength(0);
  });
});

describe('analytics', () => {
  async function trackedPayloads(locale: EnabledLocale) {
    mocks.trackHajjEvent.mockClear();
    const { container, unmount } = render(
      <>
        <HeroActions view={viewOf()} />
        <FaqBlock
          items={[
            { question: 'V1?', answer: 'A1' },
            { question: 'V2?', answer: 'A2' },
          ]}
        />
      </>,
      { wrapper: await intlWrapper(locale) },
    );
    await userEvent.click(screen.getByRole('button', { name: 'V2?' }));
    const attributes = [...container.querySelectorAll('[data-hajj-event]')].map((element) => [
      element.getAttribute('data-hajj-event'),
      element.getAttribute('data-hajj-target'),
    ]);
    const calls = [...mocks.trackHajjEvent.mock.calls];
    unmount();
    return { attributes, calls };
  }

  it('sends the same events and targets in Dutch, English and Arabic', async () => {
    const dutch = await trackedPayloads('nl');
    const english = await trackedPayloads('en');
    const arabic = await trackedPayloads('ar');

    expect(dutch?.calls).toEqual([['faq_open', { target: 'q2' }]]);
    expect(dutch?.attributes).toEqual([
      ['hero_click', 'register'],
      ['hero_click', 'community'],
    ]);
    expect(english).toEqual(dutch);
    expect(arabic).toEqual(dutch);
  });
});
