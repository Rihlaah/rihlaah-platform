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
  faq: [
    {
      question: 'Wat regel ik via Nusuk?',
      answer:
        'Nusuk is het officiële platform van Saoedi-Arabië voor de hadj. Je maakt er je account aan, laat je gegevens controleren en boekt en betaalt er je pakket. Wij helpen je om je weg te vinden in deze stappen.',
    },
    {
      question: 'Zit ik na mijn vooraanmelding ergens aan vast?',
      answer:
        'Nee, je vooraanmelding bij ons is gratis en vrijblijvend. Zo weten we dat je interesse hebt en kunnen we je op de hoogte houden. Het is nog geen boeking en geeft geen garantie op een plek voor de hadj.',
    },
    {
      question: 'Wat leg ik klaar voor mijn inschrijving?',
      answer:
        'Begin met je paspoort, een pasfoto en je e-mailadres. Je paspoort moet na aankomst in Saoedi-Arabië nog minimaal 6 maanden geldig zijn. In het stappenplan helpen we je om de foto’s klaar te maken voor Nusuk. Voor iedere medereiziger heb je ook een paspoort, pasfoto en e-mailadres nodig.',
    },
    {
      question: 'Kan ik samen met mijn gezin, ouders of vrienden gaan?',
      answer:
        'Een bijzondere reis deel je graag met je dierbaren. Geef bij je vooraanmelding aan met hoeveel personen je wilt reizen. Hun gegevens vragen we later. Als hoofdboeker maak je een Nusuk-account aan; je medereizigers voeg je daarna in Nusuk toe als familielid.',
    },
    {
      question: 'Wanneer kan ik de pakketten en prijzen bekijken?',
      answer:
        'Zodra Nusuk de pakketten en prijzen bekendmaakt, kunnen we je er meer over vertellen. Met een vrijblijvende vooraanmelding blijf je op de hoogte. Updates delen we ook via ons WhatsApp-kanaal.',
    },
    {
      question: 'Kom ik er niet uit? Helpen jullie mij?',
      answer:
        'Natuurlijk, je staat er niet alleen voor. Neem gerust contact met ons op. Bij iedere stap vind je een knop om je vraag te stellen, zodat we gericht met je mee kunnen kijken.',
    },
  ],
  ritualGuideUrl: null,
  team: { guides: [], reviews: [] },
  days: null,
  customQuestions: [],
};
