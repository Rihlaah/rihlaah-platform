import { BOOK_STEPS } from './default-season-steps-book';
import { PREPARE_STEPS } from './default-season-steps-prepare';

import type { HajjSeasonContent, HajjStep } from '@/lib/types/hajj';

// Code defaults for a season whose `content` column is NULL (card #683,
// phase 1). Dutch, u-form. Placeholders: {orgName} {seasonLabel} {partnerNames}
// {partnerLine} {dates} {hijriYear} and the Nusuk spec labels. No prices, no
// quota claims, no statements about the organisation beyond what it does here.

export const DEFAULT_STEP_TEMPLATES: Array<Omit<HajjStep, 'number'>> = [
  ...PREPARE_STEPS,
  ...BOOK_STEPS,
];

export const DEFAULT_SEASON_CONTENT: HajjSeasonContent = {
  heroTitle: 'Inschrijven via Nusuk, stap voor stap',
  heroIntro:
    'Voor de hadj meldt u zich aan op Nusuk, het officiële platform van Saoedi-Arabië. {orgName} helpt u daarbij: meld u hier gratis en vrijblijvend aan en volg de stappen hieronder.',
  trust: {
    title: 'Zo helpt {orgName} u',
    intro: 'U hoeft de inschrijving niet alleen te doen. Wij lopen de stappen samen met u door.',
    items: [
      {
        title: 'Eén aanmelding voor het hele gezelschap',
        text: 'U geeft de gegevens van iedereen die meegaat in één keer door.',
      },
      {
        title: 'Hulp bij elke stap',
        text: 'Loopt u vast? Stel uw vraag, dan helpen wij u verder.',
      },
      {
        title: 'Vooraanmelding zonder verplichting',
        text: 'Aanmelden is gratis en verplicht u tot niets.',
      },
    ],
  },
  price: {
    title: 'Prijzen {seasonLabel}',
    text: 'De prijzen van de pakketten zijn nog niet bekend. Nusuk maakt ze bekend en u ziet ze op Nusuk. Meldt u zich nu aan, dan laten wij u weten zodra er meer duidelijk is.',
  },
  phases: ['Voorbereiden met {orgName}', 'Registreren op Nusuk', 'Betalen en boeken'],
  guideTitle: 'De inschrijving in 11 stappen',
  guideIntro:
    'Elke stap laat zien wat u doet en wat u nodig heeft. Uw voortgang wordt op dit apparaat bewaard.',
  faq: [
    {
      question: 'Wat is Nusuk?',
      answer:
        'Nusuk is het officiële platform van Saoedi-Arabië waar u zich voor de hadj aanmeldt en uw pakket boekt.',
    },
    {
      question: 'Kost de vooraanmelding iets?',
      answer: 'Nee. De vooraanmelding bij {orgName} is gratis en verplicht u tot niets.',
    },
    {
      question: 'Wat heb ik nodig om te beginnen?',
      answer:
        'Een geldig paspoort (na aankomst nog minimaal 6 maanden geldig), een pasfoto en een eigen e-mailadres per reiziger.',
    },
    {
      question: 'Kan ik met mijn gezin of reisgezelschap meedoen?',
      answer:
        'Ja. U geeft alle personen in één aanmelding door. Elke reiziger krijgt later een eigen Nusuk-account.',
    },
    {
      question: 'Wanneer weet ik wat het kost?',
      answer: 'Zodra Nusuk de pakketten en prijzen bekendmaakt. Wij houden u op de hoogte.',
    },
    {
      question: 'Ik loop vast. Wat nu?',
      answer:
        'Neem contact met ons op. Bij elke stap vindt u een knop om uw vraag direct aan ons te stellen.',
    },
  ],
  ritualGuideUrl: null,
};
