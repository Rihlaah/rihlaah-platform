import type { HajjStep } from '@/lib/types/hajj';

// Steps 1-6 of the Nusuk guide (Dutch, u-form). Placeholders in {braces} are
// filled in by resolveSeasonContent. [[Label]] renders as a Nusuk button chip.
// Facts about Nusuk are listed in the card #683 report for the client to confirm.
type StepTemplate = Omit<HajjStep, 'number'>;

export const PREPARE_STEPS: StepTemplate[] = [
  {
    key: 'aanmelden',
    phase: 1,
    title: 'Aanmelden bij {orgName}',
    place: 'organization',
    durationLabel: '10 min',
    nusukLabel: null,
    intro:
      'U begint met een gratis vooraanmelding bij {orgName}, in het korte formulier hieronder. Zo weten wij dat u mee wilt en kunnen wij u straks helpen bij elke stap.',
    how: [
      'Vul uw naam zoals in uw paspoort, uw e-mailadres, uw telefoonnummer en uw paspoortnummer in.',
      'Geef op met hoeveel personen u meereist. Hun gegevens vragen wij later.',
      'Maak met de fototool uw pasfoto en een foto van uw paspoort klaar, als het formulier daarom vraagt.',
      'Verstuur de aanmelding. U krijgt een bevestiging per e-mail met uw aanmeldnummer.',
    ],
    needs: [
      {
        term: 'Paspoort',
        text: 'Voor uw paspoortnummer en een foto van de pagina met uw gegevens.',
      },
      { term: 'Pasfoto', text: 'Een recente foto van uzelf, recht van voren.' },
    ],
    nusukRequirements: [],
    notes: ['De vooraanmelding is gratis en u zit nergens aan vast.'],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  },
  {
    key: 'documenten-klaarzetten',
    phase: 1,
    title: 'Documenten klaarzetten',
    place: 'organization',
    durationLabel: '10 min p.p.',
    nusukLabel: null,
    intro:
      'Nusuk accepteert alleen heel kleine bestanden in een vaste vorm. Uw eigen twee bestanden maakte u al bij uw aanmelding in stap 1. Maak hier dezelfde twee bestanden voor elke medereiziger, voordat u op Nusuk begint.',
    how: [
      'Fotografeer per medereiziger de gegevenspagina van het paspoort recht van boven, zonder flits, met beide regels onderaan goed leesbaar.',
      'Maak per medereiziger een pasfoto: recht van voren, schouders in beeld en een lichte, effen achtergrond.',
      'Gebruik de fototool om beide foto’s in het juiste formaat te zetten. De foto’s blijven op uw eigen apparaat.',
      'Bewaar de bestanden als {passportFile} en {pasfotoFile}.',
      'Heeft u uw eigen bestanden bij de aanmelding niet opgeslagen? Maak ze dan hier opnieuw.',
    ],
    needs: [
      { term: 'Paspoort', text: 'Nog minimaal 6 maanden geldig na aankomst in Saoedi-Arabië.' },
      { term: 'Pasfoto', text: 'Een foto van uzelf, recht van voren.' },
      { term: 'Paspoortfoto', text: 'Een foto van de gegevenspagina van het paspoort.' },
      { term: 'Eigen e-mailadres', text: 'Per persoon een eigen adres, voor het Nusuk-account.' },
      { term: 'Mobiel nummer', text: 'Om sms-codes te ontvangen.' },
    ],
    nusukRequirements: [
      'Pasfoto: {pasfotoSpec}.',
      'Paspoort: {passportSpec}. Een pdf wordt niet geaccepteerd.',
    ],
    notes: ['Elke medereiziger heeft eigen bestanden nodig, ook kinderen.'],
    videoUrl: null,
    cta: { label: 'Foto’s klaarmaken', target: 'photo_tool' },
    nextLabel: null,
  },
  {
    key: 'nusuk-account',
    phase: 2,
    title: 'Account aanmaken op Nusuk',
    place: 'nusuk',
    durationLabel: '10 min',
    nusukLabel: null,
    intro:
      'Nusuk is het officiële platform van Saoedi-Arabië voor de hadj. Voor elke reiziger is een eigen account nodig.',
    how: [
      'Ga naar hajj.nusuk.sa en kies [[Start Registration]].',
      'Kies bij het land het land waar u woont, niet uw nationaliteit.',
      'Vul uw e-mailadres in. Er komt een code per e-mail; kijk ook in uw spam.',
      'Bedenk een sterk wachtwoord en bewaar uw inloggegevens veilig.',
    ],
    needs: [
      {
        term: 'E-mailadres',
        text: 'Een eigen e-mailadres per reiziger, voor het Nusuk-account.',
      },
      { term: 'Wachtwoord', text: 'Een combinatie van letters, cijfers en een speciaal teken.' },
    ],
    nusukRequirements: ['Een eigen account en e-mailadres per reiziger.'],
    notes: ['Zonder Nusuk-account kunt u de hadj niet boeken.'],
    videoUrl: null,
    cta: { label: 'Naar Nusuk', target: 'url', url: 'https://hajj.nusuk.sa' },
    nextLabel: null,
  },
  {
    key: 'paspoort-en-pasfoto',
    phase: 2,
    title: 'Paspoort en pasfoto uploaden',
    place: 'nusuk',
    durationLabel: '10 min',
    nusukLabel: 'Upload your Documents',
    intro:
      'Upload de twee bestanden uit stap 2. Nusuk leest de paspoortgegevens zelf uit het bestand.',
    how: [
      'Kies op Nusuk bij uw documenten [[Upload your Documents]].',
      'Upload het paspoortbestand en daarna de pasfoto.',
      'Controleer de samenvatting: naam, geboortedatum, paspoortnummer en datums moeten kloppen.',
      'Bewaar de aanvraag en ga later verder als u dat wilt.',
    ],
    needs: [
      { term: 'Paspoortbestand', text: '{passportFile}' },
      { term: 'Pasfoto', text: '{pasfotoFile}' },
    ],
    nusukRequirements: ['Pasfoto: {pasfotoSpec}.', 'Paspoort: {passportSpec}.'],
    notes: [
      'Krijgt u een melding over de grootte of afmeting? Maak de foto dan opnieuw klaar met de fototool.',
    ],
    videoUrl: null,
    cta: { label: 'Foto’s klaarmaken', target: 'photo_tool' },
    nextLabel: null,
  },
  {
    key: 'aanvraag-invullen',
    phase: 2,
    title: 'Aanvraag invullen',
    place: 'nusuk',
    durationLabel: '15 min',
    nusukLabel: null,
    intro:
      'Nu vult u de overige gegevens in. Neem de tijd en lees elke vraag goed: wat u invult wordt gecontroleerd.',
    how: [
      'Vul uw contactgegevens en uw beroep in.',
      'Kies bij aankomst voor reizen per vliegtuig.',
      'Beantwoord de vragen met ja of nee en vul de gezondheidsgegevens in.',
      'Zet de vinkjes aan het einde aan, bevestig en verstuur de aanvraag.',
    ],
    needs: [
      { term: 'Contactgegevens', text: 'Adres, telefoonnummer en e-mailadres.' },
      { term: 'Gezondheid', text: 'Bloedgroep en medische gegevens, voor zorg onderweg.' },
    ],
    nusukRequirements: [],
    notes: ['Reist u met gezin? Familieleden kunt u op Nusuk ook later toevoegen.'],
    videoUrl: null,
    cta: null,
    nextLabel: null,
  },
  {
    key: 'wachten-op-controle',
    phase: 2,
    title: 'Wachten op controle',
    place: 'wait',
    durationLabel: 'enkele dagen',
    nusukLabel: null,
    intro:
      'Nusuk controleert uw aanvraag. U hoeft niets te doen, behalve de e-mail van Nusuk in de gaten houden.',
    how: [
      'Controleer uw e-mail, ook de spam.',
      'Bewaar de goedkeuring van Nusuk zodra u die ontvangt.',
      'Is uw aanvraag afgewezen? Stuur ons een schermafbeelding, dan kijken wij mee.',
    ],
    needs: [],
    nusukRequirements: [],
    notes: ['Hoe lang de controle duurt, bepaalt Nusuk.'],
    videoUrl: null,
    cta: null,
    nextLabel: 'Ik ben goedgekeurd, verder',
  },
];
