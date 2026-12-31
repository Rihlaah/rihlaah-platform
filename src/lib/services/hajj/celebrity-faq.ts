import type { HajjFaqItem } from '@/lib/types/hajj';

// Card #847: the FAQ of the Celebrity Hajj page for 2027, 32 questions in 6 topics. The copy comes from
// Celebrity's own design, word for word. The page of this organization is Dutch only.

export type CelebrityFaqTopicId =
  'registratie' | 'account' | 'betaling' | 'pakketten' | 'visum' | 'begeleiding';

export interface CelebrityFaqQuestion extends HajjFaqItem {
  /** The part of the answer that is shown in bold. */
  strongText?: string;
}

/** The anchor of a topic on the page; "#pakketten" is the packages overview above the FAQ. */
export const faqTopicAnchor = (id: CelebrityFaqTopicId): string =>
  id === 'pakketten' ? 'faq-pakketten' : id;

export interface CelebrityFaqTopic {
  /** Also names the anchor of the topic: /hadj/hadj-2027#betaling. */
  id: CelebrityFaqTopicId;
  title: string;
  /** The two lines of the title on the banner. */
  bannerLines: readonly [string, string];
  questions: readonly CelebrityFaqQuestion[];
}

export const CELEBRITY_FAQ_TOPICS: readonly CelebrityFaqTopic[] = [
  {
    id: 'registratie',
    title: 'Registratie en deelname',
    bannerLines: ['Registratie', 'en deelname'],
    questions: [
      {
        question: 'Is Nederland aangesloten bij Nusuk Hajj voor 2027?',
        answer:
          'Ja. Nederland staat op de officiële lijst met landen die voor Hadj 1448 AH / 2027 via Nusuk Hajj worden bediend. De deelnemende landenlijst kan per seizoen verschillen; controleer altijd de officiële lijst.',
      },
      {
        question: 'Wat is Nusuk Hajj?',
        answer:
          'Nusuk Hajj is het digitale platform dat onder toezicht staat van het Saoedische ministerie van Hadj en Umrah. Pelgrims uit deelnemende landen kunnen er hun aanvraag indienen, documenten laten controleren, pakketten bekijken, boeken en betalen.',
      },
      {
        question: 'Betekent een Nusuk-account dat ik een Hadj-plaats heb?',
        answer:
          'Nee. Een account aanmaken of een aanvraag indienen betekent niet dat je bent toegelaten of een plaats hebt. Je aanvraag moet worden gecontroleerd en je moet later een beschikbaar pakket daadwerkelijk boeken en betalen.',
      },
      {
        question: 'Wanneer kan ik mijn Hadj-pakket voor 2027 boeken?',
        answer:
          'De Saoedische aankondiging noemt 9 januari 2027 als startdatum voor pakketboekingen. De pakketten en prijzen staan al live op Nusuk, dus je kunt ze nu vergelijken. Het activeren van de wallet is aangekondigd vanaf 24 december 2026. Controleer de actuele openingstijden en eventuele wijzigingen in Nusuk.',
      },
      {
        question: 'Kan ik mij nog registreren als ik nog geen pakket wil kiezen?',
        answer:
          'De registratie- en verificatiefase staat los van de daadwerkelijke pakketboeking. Maak je account tijdig aan, vul de gegevens volledig in en volg de statusmeldingen. Een registratie op zichzelf reserveert geen pakket.',
      },
    ],
  },
  {
    id: 'account',
    title: 'Account, familie en documenten',
    bannerLines: ['Account, familie', 'en documenten'],
    questions: [
      {
        question: 'Welke documenten heb ik nodig voor de registratie?',
        answer:
          'Een geldig paspoort en pasfoto. De aanvraag vraagt onder meer om persoonsgegevens en paspoortgegevens. Zorg dat scans duidelijk, volledig en actueel zijn. Op onze website is een tool aangemaakt waar je je documenten op de juiste manier en in de juiste afmetingen kunt uploaden.',
      },
      {
        question: 'Hoe lang moet mijn paspoort geldig zijn?',
        answer: 'Minimaal 6 maanden vanaf de dag dat je aankomt in Saoedi-Arabië.',
      },
      {
        question: 'Moeten mijn gegevens exact overeenkomen met mijn paspoort?',
        answer:
          'Ja. Gebruik de naam, geboortedatum, nationaliteit en paspoortgegevens zoals die officieel in het paspoort staan. Verschillen in spelling kunnen problemen veroorzaken bij verificatie, ticketing of visumverwerking.',
      },
      {
        question: 'Kan ik familieleden toevoegen aan mijn account?',
        answer:
          'De officiële aankondiging voor 2027 vermeldt dat je maximaal zeven familieleden aan hetzelfde account kunt toevoegen, dus maximaal acht personen inclusief de hoofdgebruiker. Volg de instructies in Nusuk en controleer de voorwaarden voor groepsleden.',
      },
      {
        question: 'Kunnen vrienden of kennissen ook aan mijn gezinsaccount worden toegevoegd?',
        answer:
          'Ja, dit is mogelijk. Indien je hier samen mee wilt reizen en mee wilt verblijven op de kamer, wordt dit aangeraden.',
      },
      {
        question: 'Kunnen mensen die in verschillende landen wonen samen registreren?',
        answer:
          'Dit is niet automatisch toegestaan. De account- en groepsregels kunnen rekening houden met het woonland en de landen die door het programma worden bediend.',
      },
      {
        question:
          'Wat moet ik doen als mijn aanvraag wordt afgewezen of aanvullende documenten nodig zijn?',
        answer:
          'Lees de melding in je Nusuk-account zorgvuldig. Upload de gevraagde informatie binnen de aangegeven termijn en neem bij onduidelijkheid contact op met Nusuk Support. Bewaar screenshots en correspondentie.',
      },
    ],
  },
  {
    id: 'betaling',
    title: 'Betaling, boeking en annulering',
    bannerLines: ['Betaling, boeking', 'en annulering'],
    questions: [
      {
        question: 'Hoe betaal ik mijn Hadj-pakket?',
        answer:
          'De boeking en betaling voor het Direct Hajj Program verlopen via Nusuk en de digitale wallet (eWallet). Volg de betaalinstructies in je account en betaal uitsluitend via de officiële betaalomgeving.',
      },
      {
        question: 'Hoe werkt de Nusuk eWallet?',
        answer:
          'Na de verificatie kun je de digitale wallet activeren en volgens de beschikbare betaalmethoden (creditcard of bankoverschrijving) saldo toevoegen. Het saldo kan vervolgens worden gebruikt om een pakket te boeken. Controleer de betaalmethoden, limieten en voorwaarden in je account. Een internationale overboeking duurt enkele werkdagen. Zorg dus dat je eWallet op tijd gereed is om te kunnen boeken.',
      },
      {
        question: 'Kan ik in termijnen betalen?',
        answer: 'Nee. Dit behoort niet tot de mogelijkheden.',
      },
      {
        question: 'Wat gebeurt er als een pakket uitverkocht is?',
        answer:
          'Je kunt kijken of een ander pakket of een andere aanbieder beschikbaar is. Een plaats op een wachtlijst of latere beschikbaarheid is alleen zeker als Nusuk dit expliciet bevestigt.',
      },
      {
        question: 'Hoe lang duurt een terugbetaling?',
        answer:
          'De gepubliceerde voorwaarden noemen een verwerkingstermijn tot 45 werkdagen vanaf de aanvraag. De werkelijke termijn kan afhangen van de betaalmethode, beoordeling en verwerking. Bewaar het annuleringsbewijs en het referentienummer.',
      },
      {
        question: 'Worden er kosten ingehouden bij terugbetaling?',
        answer:
          'De gepubliceerde voorwaarden noemen bij terugbetaling vanuit de wallet een verwerkingsvergoeding van 2,5%, exclusief belasting. Controleer de actuele voorwaarden en de berekening die bij jouw annulering wordt toegepast.',
      },
    ],
  },
  {
    id: 'pakketten',
    title: 'Pakketten, hotels en vervoer',
    bannerLines: ['Pakketten, hotels', 'en vervoer'],
    questions: [
      {
        question: 'Welke soorten Hadj-pakketten zijn er?',
        answer:
          'Nusuk toont verschillende pakketvormen, waaronder all-inclusive, shifting en non-shifting. Het aanbod en de precieze inhoud verschillen per dienstverlener en seizoen. De pakketomschrijving in Nusuk is leidend.',
      },
      {
        question: 'Wat is het verschil tussen shifting en non-shifting?',
        answer:
          'Bij non-shifting verblijf je in één accommodatie in Mekka gedurende de relevante periode. Bij shifting wissel je rond de Hadj-periode van accommodatie, bijvoorbeeld tussen een verblijf in Mekka en een locatie dichter bij de Mashair. Bekijk de exacte verhuisbeweging in het reisschema van het pakket op Nusuk.',
      },
      {
        question: 'Wat is de minimale verblijfsduur van pakketten?',
        answer:
          'De algemene Nusuk-pakketinformatie noemt minimaal zes dagen voor Mashair, tien dagen voor non-shifting en veertien dagen voor shifting. Een aanbieder kan langere verblijven aanbieden. De specifieke pakketdetails zijn bepalend. Deze vind je bij het pakket op Nusuk.',
      },
      {
        question: 'Wat betekenen Standard, Premium en Luxury?',
        // \u2060 (word joiner) keeps the hyphen on the line of its word.
        answer:
          'Dit zijn accommodatie- en serviceniveaus. De Nusuk-indeling koppelt deze onder meer aan hotelclassificaties: Standard kan 3-sterrenhotels of woongebouwen omvatten, Premium doorgaans 4-sterrenhotels en Luxury 5-sterrenhotels. Kijk ook naar locatie, kamerindeling en -\u2060voorzieningen.',
      },
      {
        question: 'Kan ik zelf mijn hotel kiezen?',
        answer:
          'Je kunt de beschikbare pakketten en aanbieders vergelijken. Je keuze is beperkt tot het aanbod dat voor jouw land, categorie en boekingsmoment beschikbaar is. Controleer de accommodatiegegevens vóór betaling.',
      },
      {
        question: 'Kan ik zelf mijn kamergenoten kiezen?',
        answer:
          'Wij adviseren iedereen die samen met een specifiek persoon een kamer wil delen, om samen in het account te zitten als "family". De kans is dan groter dat je samen wordt ingedeeld. Dit is echter nog geen toezegging.',
      },
      {
        question: 'Hoe reis ik tussen Mekka en Medina?',
        answer:
          'Dat verschilt per pakket. Vervoer kan per bus plaatsvinden en sommige aanbieders kunnen alternatieven zoals de Haramain-hogesnelheidstrein of een binnenlandse vlucht aanbieden. Controleer welke vorm in het door jou gekozen pakket zit.',
      },
      {
        question: 'Is vervoer naar Mina, Arafat en Muzdalifah inbegrepen?',
        answer: 'Ja, vervoer naar deze plekken is allemaal inbegrepen en geregeld vanuit Nusuk.',
      },
    ],
  },
  {
    id: 'visum',
    title: 'Visum, gezondheid en reisvoorbereiding',
    bannerLines: ['Visum, gezondheid', 'en voorbereiding'],
    questions: [
      {
        question: 'Moet ik zelf een Hadj-visum aanvragen?',
        answer: 'Nee. Nusuk Hajj regelt je Hadj-visum.',
      },
      {
        question: 'Kan ik Hadj verrichten als ik medicijnen gebruik?',
        answer:
          'Neem voldoende medicatie mee in de originele verpakking, met een medicatieoverzicht of doktersverklaring indien nodig. Controleer vooraf of jouw medicatie in Saoedi-Arabië mag worden ingevoerd en welke documenten daarvoor vereist zijn.',
      },
      {
        question: 'Wat moet ik doen als ik na het boeken ziek word?',
        answer:
          'Neem direct contact op met Nusuk en de pakketaanbieder en vraag naar de toepasselijke annulerings-, wijzigings- en verzekeringsvoorwaarden. Een medische reden betekent niet automatisch dat je kosteloos kunt annuleren of volledig wordt terugbetaald.',
      },
      {
        question: 'Ik ben rolstoelbehoevend, is daar specifieke begeleiding voor?',
        answer:
          'Nusuk biedt hier geen speciale begeleiding voor. Wij adviseren eenieder die behoevend is om iemand mee te nemen die zich over hem of haar kan ontfermen. Begeleiders dragen verantwoordelijkheden over grote groepen waardoor kwaliteit in begeleiding voor mindervaliden niet gewaarborgd kan worden. Moge Allaah eenieder genezen en bijstaan!',
      },
    ],
  },
  {
    id: 'begeleiding',
    title: 'Begeleiding en ondersteuning',
    bannerLines: ['Begeleiding en', 'ondersteuning'],
    questions: [
      {
        question: 'Bij wie is Celebrity Hajj aangesloten?',
        answer:
          'Celebrity Hajj zal begeleiden onder de pakketten van Abdul Lateef Jameel Real Estate Investment Co. Ltd.',
        strongText: 'Abdul Lateef Jameel Real Estate Investment Co. Ltd.',
      },
      {
        question: 'Kan een Nederlands reisbureau mij begeleiden?',
        answer:
          'Een reisbureau kan informatie, voorbereiding en aanvullende ondersteuning aanbieden. De officiële registratie, pakketboeking en betaling voor landen binnen het Direct Hajj Program verlopen via Nusuk. Maak vooraf duidelijk welke diensten het reisbureau levert en welke door de Saoedische aanbieder worden geleverd.',
      },
    ],
  },
];

/** The same questions as one list, for whoever reads the season content (site API, analytics). */
export const CELEBRITY_FAQ_ITEMS: HajjFaqItem[] = CELEBRITY_FAQ_TOPICS.flatMap((topic) =>
  topic.questions.map(({ question, answer }) => ({ question, answer })),
);
