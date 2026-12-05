import type { HajjStep } from '@/lib/types/hajj';

// Steps 7-11 of the Nusuk guide (Dutch, u-form), see default-season-steps-prepare.ts.
type StepTemplate = Omit<HajjStep, 'number'>;

export const BOOK_STEPS: StepTemplate[] = [
  {
    key: 'voorkeur-kiezen',
    phase: 2,
    title: 'Uw voorkeur kiezen',
    place: 'nusuk',
    durationLabel: '5 min',
    nusukLabel: null,
    intro:
      'Na goedkeuring kiest u op Nusuk de categorie die het best bij u past. Dit is nog geen boeking.',
    how: [
      'Open uw goedgekeurde aanvraag op Nusuk.',
      'Kies de categorie waar u voor wilt gaan.',
      'Reist u samen met anderen? Kies dan dezelfde categorie.',
    ],
    needs: [{ term: 'Overleg', text: 'Spreek met uw reisgezelschap af welke categorie u kiest.' }],
    nusukRequirements: [],
    notes: ['De categorieën en de prijzen bepaalt Nusuk; ze zijn nu nog niet bekend.'],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  },
  {
    key: 'e-wallet',
    phase: 3,
    title: 'E-wallet activeren en opwaarderen',
    place: 'nusuk',
    durationLabel: '10 min',
    nusukLabel: 'E-wallet',
    intro:
      'U betaalt het pakket vanuit de e-wallet in uw Nusuk-account. Het tegoed moet er staan voordat u boekt.',
    how: [
      'Activeer de e-wallet in uw Nusuk-account.',
      'Maak het bedrag over naar het rekeningnummer dat Nusuk toont.',
      'Gebruik daarbij exact de omschrijving die Nusuk opgeeft.',
      'Wacht tot het tegoed zichtbaar is in uw e-wallet.',
    ],
    needs: [
      { term: 'Bankrekening', text: 'Een rekening waarmee u internationaal kunt overmaken.' },
      { term: 'Tijd', text: 'Een internationale overboeking kan enkele werkdagen duren.' },
    ],
    nusukRequirements: [],
    notes: [
      'Zorg dat het tegoed op tijd klaarstaat, zodat u direct kunt boeken wanneer de pakketten opengaan.',
    ],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  },
  {
    key: 'aanbieder-kiezen',
    phase: 3,
    title: 'Aanbieder kiezen',
    place: 'nusuk',
    durationLabel: '2 min',
    nusukLabel: null,
    intro: 'Zodra de pakketten openen, kiest u op Nusuk de aanbieder waarmee u wilt reizen.',
    how: [
      'Open de lijst met aanbieders op Nusuk.',
      '{partnerLine}',
      'Controleer dat de pakketten voor uw land zichtbaar zijn.',
    ],
    needs: [{ term: 'Tegoed', text: 'Het tegoed in uw e-wallet staat klaar.' }],
    nusukRequirements: [],
    notes: ['Kiest u een andere aanbieder, dan kan {orgName} u onderweg niet begeleiden.'],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  },
  {
    key: 'pakket-boeken',
    phase: 3,
    title: 'Pakket kiezen en boeken',
    place: 'wait',
    durationLabel: '5 min',
    nusukLabel: null,
    intro:
      'Wanneer de pakketten vrijkomen, boekt u uw pakket op Nusuk. {orgName} laat u weten wat u precies moet kiezen.',
    how: [
      'Wacht tot {orgName} u laat weten dat de pakketten open zijn.',
      'Kies het pakket dat u met ons heeft besproken.',
      'Controleer de reisdata en de namen van uw reisgezelschap.',
      'Betaal vanuit uw e-wallet en wacht op de bevestiging.',
    ],
    needs: [{ term: 'E-wallet', text: 'Voldoende tegoed voor alle reizigers.' }],
    nusukRequirements: [],
    notes: [
      'Hoeveel het pakket kost en wanneer het opent, weten wij pas als Nusuk dat bekendmaakt.',
    ],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  },
  {
    key: 'bevestiging-doorgeven',
    phase: 3,
    title: 'Controleren en aan ons doorgeven',
    place: 'nusuk',
    durationLabel: '5 min',
    nusukLabel: null,
    intro:
      'Controleer uw reisschema op Nusuk en bewaar de bevestiging. Die geeft u later aan ons door, dan kunnen wij de rest voor u regelen.',
    how: [
      'Bekijk uw boeking op Nusuk en controleer namen en data.',
      'Download de boekingsbevestiging en bewaar die goed.',
      '{orgName} vraagt u later per e-mail om de overige gegevens en de bevestiging van Nusuk aan te vullen.',
    ],
    needs: [{ term: 'Bevestiging', text: 'De gedownloade boekingsbevestiging van Nusuk.' }],
    nusukRequirements: [],
    notes: [
      'Ziet u een fout in een naam of datum? Meld dit meteen, dan zoeken we samen een oplossing.',
    ],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  },
];
