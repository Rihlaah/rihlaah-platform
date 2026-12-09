import type { HajjStepCopy } from '@/lib/types/hajj';

// Only prose is overridden: step keys, order, Nusuk labels and actions stay shared.
export const CELEBRITY_PREPARE_COPY: Record<string, HajjStepCopy> = {
  aanmelden: {
    intro:
      'Elke bijzondere reis begint met een eerste stap. Laat hieronder weten dat je interesse hebt in de hadj met {orgName}. Je vooraanmelding is gratis en vrijblijvend; je boekt hiermee nog geen reis.',
  },
  'documenten-klaarzetten': {
    intro:
      'Met je documenten op orde begin je rustig aan je inschrijving. De foto’s die je bij je vooraanmelding hebt gemaakt, vind je hieronder terug. Maak hier ook de bestanden voor je medereizigers klaar, in het formaat dat Nusuk vraagt.',
    how: [
      'Fotografeer voor elke medereiziger de gegevenspagina van het paspoort recht van boven. Gebruik geen flits en zorg dat de twee coderegels onderaan goed leesbaar zijn.',
      'Maak een pasfoto recht van voren, met de schouders in beeld en een lichte, effen achtergrond.',
      'Gebruik hieronder de fototool om beide foto’s klaar te maken. Met ‘Deze foto gebruiken’ sla je het bestand ook op je apparaat op.',
      'Zie je je eigen foto’s niet, bijvoorbeeld omdat je een ander apparaat gebruikt? Dan kun je ze hier opnieuw maken.',
      'Als hoofdboeker maak je één Nusuk-account aan. Je medereizigers voeg je later toe als familielid. Houd voor ieder van hen een paspoort, pasfoto en e-mailadres bij de hand.',
    ],
    needs: [
      {
        term: 'Paspoort',
        text: 'Van jezelf en elke medereiziger, nog minimaal 6 maanden geldig na aankomst in Saoedi-Arabië.',
      },
      { term: 'Pasfoto', text: 'Van jezelf en elke medereiziger, recht van voren.' },
      { term: 'Paspoortfoto', text: 'Een duidelijke foto van de gegevenspagina van elk paspoort.' },
      {
        term: 'E-mailadres',
        text: 'Je eigen adres voor je Nusuk-account en een e-mailadres per medereiziger.',
      },
      { term: 'Mobiel nummer', text: 'Een nummer waarop je sms-codes kunt ontvangen.' },
    ],
  },
  'nusuk-account': {
    intro:
      'Nu begint je inschrijving op Nusuk, het officiële platform van Saoedi-Arabië voor de hadj. Maak als hoofdboeker één account aan. Je medereizigers voeg je later toe als familielid.',
    how: [
      'Ga naar hajj.nusuk.sa en kies [[Start Registration]].',
      'Selecteer het land waar je woont. Dat hoeft niet hetzelfde te zijn als je nationaliteit.',
      'Vul je e-mailadres in en voer de code in die je per e-mail ontvangt. Niets ontvangen? Kijk ook in je spam.',
      'Kies een sterk wachtwoord en bewaar je inloggegevens op een veilige plek.',
    ],
    needs: [
      { term: 'E-mailadres', text: 'Je eigen e-mailadres, voor je Nusuk-account.' },
      { term: 'Wachtwoord', text: 'Een combinatie van letters, cijfers en een speciaal teken.' },
    ],
    notes: [
      'Om een hadjpakket te boeken heb je een Nusuk-account nodig.',
      'Je medereizigers maken geen eigen account. Voor ieder van hen heb je later een paspoort, pasfoto en e-mailadres nodig.',
    ],
  },
  'paspoort-en-pasfoto': {
    intro:
      'Je hebt je foto’s voorbereid; nu voeg je ze toe op Nusuk. Het platform leest je paspoortgegevens uit het bestand. Kijk daarna rustig na of alles klopt.',
    how: [
      'Open je documenten op Nusuk en kies [[Upload your Documents]].',
      'Upload eerst het paspoortbestand en daarna je pasfoto.',
      'Controleer je naam, geboortedatum, paspoortnummer en de datums zorgvuldig aan de hand van je paspoort.',
      'Wil je later verder? Bewaar dan eerst je aanvraag.',
    ],
    notes: [
      'Geeft Nusuk een melding over de bestandsgrootte of afmetingen? Gebruik de fototool om de foto opnieuw klaar te maken.',
    ],
  },
  'aanvraag-invullen': {
    intro:
      'Neem even de tijd voor de overige gegevens. Door alles zorgvuldig in te vullen, help je Nusuk om je aanvraag te controleren.',
    how: [
      'Vul je contactgegevens en je beroep in.',
      'Kies bij de manier van aankomst voor reizen per vliegtuig.',
      'Beantwoord de ja/nee-vragen en vul je gezondheidsgegevens in.',
      'Lees alles nog een keer na, zet de gevraagde vinkjes en verstuur je aanvraag.',
    ],
    notes: ['Reis je samen? Je medereizigers voeg je later in Nusuk toe als familielid.'],
  },
  'wachten-op-controle': {
    intro:
      'Je aanvraag is verstuurd. Nusuk controleert nu je gegevens. Houd je e-mail in de gaten; zodra je bericht krijgt, weet je of je verder kunt.',
    how: [
      'Kijk regelmatig in je e-mail en vergeet je spammap niet.',
      'Bewaar de goedkeuring zodra je die van Nusuk ontvangt.',
      'Is je aanvraag afgewezen? Laat het ons weten, dan kijken we samen wat er nodig is.',
    ],
  },
};
