import type { HajjPageData, HajjPageStep } from '@/lib/services/hajj-demo-travel/hajj-page-types';

// The data of the Demo Travel Hajj page (card #763) for a test that renders the whole page.

export const DEMO_ORG_SLUG = 'demo-org';
export const DEMO_SEASON_SLUG = '2027';

function stepOf(number: number, key: string, phase: number, title: string): HajjPageStep {
  return {
    key,
    number,
    phase,
    title,
    place: number === 1 ? 'organization' : 'nusuk',
    durationLabel: null,
    nusukLabel: null,
    intro: `Uitleg bij stap ${number}.`,
    how: [],
    needs: [],
    nusukRequirements: [],
    notes: [],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  };
}

export function demoTravelPageData(overrides: Partial<HajjPageData> = {}): HajjPageData {
  return {
    orgSlug: DEMO_ORG_SLUG,
    seasonSlug: DEMO_SEASON_SLUG,
    label: 'Hadj 2027',
    hijriYear: 1448,
    state: 'open',
    opensAt: null,
    isPreview: false,
    maxCompanions: 4,
    requirements: { pasfoto: 'optional', passport: 'optional' },
    features: {
      dates: false,
      other: false,
      updates: false,
      device: false,
      team: false,
      questions: ['wheelchair'],
    },
    privacyUrl: 'https://example.test/privacy',
    whatsappNumber: null,
    communityUrl: null,
    email: 'info@example.test',
    phone: null,
    heroTitle: 'Uw hadj in 2027',
    heroIntro: 'Zo regelt u alles.',
    guideTitle: 'De stappen',
    guideIntro: 'Stap voor stap.',
    trust: { title: 'Waarom', intro: '', items: [] },
    price: { title: 'Prijs', text: 'Volgt.' },
    phases: ['Voorbereiden', 'Nusuk', 'Afronden'],
    faq: [],
    steps: [
      stepOf(1, 'aanmelden', 1, 'Aanmelden bij Demo Travel'),
      stepOf(2, 'documenten-klaarzetten', 1, 'Documenten klaarzetten'),
      stepOf(3, 'e-wallet', 3, 'E-wallet vullen'),
    ],
    team: { guides: [], reviews: [] },
    days: null,
    customQuestions: [],
    images: { hero: '/hero.jpg', route: ['/one.jpg'] },
    ...overrides,
  };
}
