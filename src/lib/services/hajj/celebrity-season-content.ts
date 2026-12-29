import { CELEBRITY_FAQ_ITEMS } from './celebrity-faq';

import type { HajjSeasonContent } from '@/lib/types/hajj';

// Celebrity Hajj's own voice: personal, reassuring and focused on the meaning of the journey.
// References: celebrityhajj.nl/over-ons/ and /de-umrah/ (9 December 2026).
// Booking remains on Nusuk; a free pre-registration is not a confirmed Hajj booking.
export const CELEBRITY_SEASON_CONTENT: HajjSeasonContent = {
  heroTitle: 'Jouw hadj begint in het hart',
  heroIntro:
    'De hadj is meer dan een reis. Het is een verlangen om dichter bij Allah te komen en je te richten op wat echt telt. We helpen je graag bij de voorbereiding op deze bijzondere spirituele ervaring.',
  heroBody:
    'Meld je gratis en vrijblijvend aan. Samen bereiden we je inschrijving op Nusuk voor, het officiële platform van Saoedi-Arabië. Met duidelijke uitleg en persoonlijke aandacht, op jouw tempo.',
  trust: {
    title: 'Met een gerust hart met ons op weg',
    intro:
      'Een goede voorbereiding geeft rust. Of je alleen gaat, met je ouders of samen met je gezin: we denken met je mee en helpen je bij de stappen naar je hadj.',
    items: [
      {
        title: 'Persoonlijk',
        subtitle: 'Aandacht voor jouw vragen',
        text: 'Iedere pelgrim heeft een eigen verhaal. Vertel ons waar je hulp bij nodig hebt, dan kijken we samen verder.',
      },
      {
        title: 'Duidelijk',
        subtitle: 'Vertrouwd raken met Nusuk',
        text: 'Van je eerste account tot het kiezen van een pakket: je leest steeds wat de volgende stap is.',
      },
      {
        title: 'Praktisch',
        subtitle: 'Je documenten op orde',
        text: 'Met onze fototool maak je je pasfoto en paspoortkopie klaar in het formaat dat Nusuk vraagt.',
      },
      {
        title: 'Vrijblijvend',
        subtitle: 'Begin met je intentie',
        text: 'Je vooraanmelding is gratis. Je boekt pas wanneer je zelf een pakket kiest en betaalt op Nusuk.',
      },
    ],
  },
  price: {
    title: 'Pakketten en prijzen voor {seasonLabel}',
    text: 'Droom je ervan om mee te gaan? De pakketten en prijzen voor deze hadj staan nu live op Nusuk. Bekijk en vergelijk ze alvast; de pakketboekingen starten volgens de aankondiging op 9 januari 2027. Meld je vrijblijvend aan en volg ons WhatsApp-kanaal om op de hoogte te blijven.',
  },
  phases: ['Voorbereiden met ons', 'Registreren op Nusuk', 'Betalen en boeken'],
  guideTitle: 'Van intentie naar inschrijving',
  guideIntro:
    'Je hoeft niet alles tegelijk te regelen. Deze 11 stappen helpen je op weg, op jouw tempo. We bewaren je voortgang op dit apparaat, zodat je later verder kunt gaan.',
  faq: CELEBRITY_FAQ_ITEMS,
  ritualGuideUrl: null,
  team: { guides: [], reviews: [] },
  days: null,
  customQuestions: [],
};
