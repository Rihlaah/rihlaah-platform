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
  heroTitle: 'Uw hadj, stap voor stap',
  heroIntro:
    'Voor de hadj meldt u zich aan op Nusuk, het officiële platform van Saoedi-Arabië. {orgName} helpt u daarbij: meld u hier gratis en vrijblijvend aan en volg de stappen hieronder.',
  heroBody:
    'Aanmelden is gratis en verplicht u tot niets. Loopt u ergens op vast, dan denken wij met u mee.',
  trust: {
    title: 'Zo helpt {orgName} u',
    intro: 'U hoeft de inschrijving niet alleen te doen. Wij lopen de stappen samen met u door.',
    items: [
      {
        title: 'Gratis',
        subtitle: 'Vooraanmelding',
        text: 'Aanmelden kost niets en verplicht u tot niets.',
      },
      {
        title: 'Stap voor stap',
        subtitle: 'Uw gids voor Nusuk',
        text: 'Elke stap laat zien wat u doet en wat u nodig heeft.',
      },
      {
        title: 'Foto’s',
        subtitle: 'In het juiste formaat',
        text: 'Maak uw pasfoto en paspoortkopie hier klaar volgens de eisen van Nusuk.',
      },
      {
        title: 'Hulp',
        subtitle: 'Een vraag? Wij helpen',
        text: 'Loopt u vast? Stel uw vraag, dan helpen wij u verder.',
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
        'Een geldig paspoort (na aankomst nog minimaal 6 maanden geldig), een pasfoto en een e-mailadres. Reist u met anderen, dan heeft u van elke medereiziger ook een paspoort, een pasfoto en een e-mailadres nodig.',
    },
    {
      question: 'Kan ik met mijn gezin of reisgezelschap meedoen?',
      answer:
        'Ja. Bij uw aanmelding geeft u op met hoeveel personen u meereist; hun gegevens vragen wij later. Alleen u maakt een Nusuk-account; uw medereizigers voegt u later in Nusuk toe als familielid.',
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
