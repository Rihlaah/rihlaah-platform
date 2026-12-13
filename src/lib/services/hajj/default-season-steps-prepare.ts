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
      'Meld u hieronder aan bij {orgName}. De vooraanmelding is gratis en u zit nergens aan vast.',
    // Step 1 is the form itself (guide card rule): no how-to list and no checklist above it.
    how: [],
    needs: [],
    nusukRequirements: [],
    notes: [],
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
      'Nusuk accepteert alleen heel kleine bestanden in een vaste vorm. Uw eigen pasfoto en paspoortkopie maakte u al bij uw aanmelding in stap 1; u vindt ze hieronder terug. Maak hier dezelfde twee bestanden voor elke medereiziger, voordat u op Nusuk begint.',
    how: [
      'Fotografeer per medereiziger de gegevenspagina van het paspoort recht van boven, zonder flits, met beide regels onderaan goed leesbaar.',
      'Maak per medereiziger een pasfoto: recht van voren, schouders in beeld en een lichte, effen achtergrond.',
      'Zet beide foto’s hieronder met de fototool in het juiste formaat. Met ‘Deze foto gebruiken’ wordt het bestand op uw apparaat opgeslagen.',
      'Staan uw eigen foto’s hieronder niet klaar, bijvoorbeeld op een ander apparaat? Maak ze dan hier opnieuw.',
      'Alleen u maakt een Nusuk-account. Uw medereizigers voegt u later in Nusuk toe als familielid. Per medereiziger heeft u dan een paspoort, een pasfoto en een e-mailadres nodig.',
    ],
    needs: [
      {
        term: 'Paspoort',
        text: 'Van uzelf en van elke medereiziger, nog minimaal 6 maanden geldig na aankomst in Saoedi-Arabië.',
      },
      { term: 'Pasfoto', text: 'Van uzelf en van elke medereiziger, recht van voren.' },
      { term: 'Paspoortfoto', text: 'Een foto van de gegevenspagina van elk paspoort.' },
      {
        term: 'E-mailadres',
        text: 'Uw eigen adres voor uw Nusuk-account, en een e-mailadres per medereiziger.',
      },
      { term: 'Mobiel nummer', text: 'Om sms-codes te ontvangen.' },
    ],
    nusukRequirements: [
      'Pasfoto: {pasfotoSpec}.',
      'Paspoort: {passportSpec}. Een pdf wordt niet geaccepteerd.',
    ],
    notes: ['Elke medereiziger heeft eigen bestanden nodig, ook kinderen.'],
    videoUrl: null,
    // The photos are made right under this explanation, so the step has no button to them.
    cta: null,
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
      'Nusuk is het officiële platform van Saoedi-Arabië voor de hadj. Als hoofdboeker maakt u één account aan. Uw medereizigers voegt u later in Nusuk toe als familielid.',
    how: [
      'Ga naar hajj.nusuk.sa en kies [[Start Registration]].',
      'Kies bij het land het land waar u woont, niet uw nationaliteit.',
      'Vul uw e-mailadres in. Er komt een code per e-mail; kijk ook in uw spam.',
      'Bedenk een sterk wachtwoord en bewaar uw inloggegevens veilig.',
    ],
    needs: [
      { term: 'E-mailadres', text: 'Uw eigen e-mailadres, voor uw Nusuk-account.' },
      { term: 'Wachtwoord', text: 'Een combinatie van letters, cijfers en een speciaal teken.' },
    ],
    nusukRequirements: [],
    notes: [
      'Zonder Nusuk-account kunt u de hadj niet boeken.',
      'Uw medereizigers maken geen eigen account. Per medereiziger heeft u later in Nusuk een paspoort, een pasfoto en een e-mailadres nodig.',
    ],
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
    notes: ['Reist u met medereizigers? Die voegt u later in Nusuk toe als familielid.'],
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
