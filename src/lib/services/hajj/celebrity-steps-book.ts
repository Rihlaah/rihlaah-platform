import type { HajjStepCopy } from '@/lib/types/hajj';

export const CELEBRITY_BOOK_COPY: Record<string, HajjStepCopy> = {
  'voorkeur-kiezen': {
    title: 'Je voorkeur kiezen',
    intro:
      'Je aanvraag is goedgekeurd. Kies nu op Nusuk de categorie die past bij jouw wensen. Dit is een voorkeur, nog geen boeking.',
    how: [
      'Open je goedgekeurde aanvraag op Nusuk.',
      'Bekijk de categorieën en geef je voorkeur aan.',
      'Ga je met familie of vrienden? Stem je keuze op elkaar af en kies dezelfde categorie.',
    ],
    needs: [
      { term: 'Overleg', text: 'Bespreek met je reisgezelschap welke categorie jullie kiezen.' },
    ],
    notes: ['Nusuk bepaalt de categorieën en de prijzen. Ze staan nu live op Nusuk.'],
  },
  'e-wallet': {
    intro:
      'Je hadjpakket betaal je via de e-wallet van Nusuk. Zorg dat het tegoed zichtbaar is voordat je gaat boeken, zodat je op dat moment rustig verder kunt.',
    how: [
      'Activeer de e-wallet in je Nusuk-account.',
      'Maak het bedrag over naar het rekeningnummer dat je in Nusuk ziet.',
      'Neem de betalingsomschrijving van Nusuk precies over.',
      'Controleer of het tegoed in je e-wallet is bijgeschreven.',
    ],
    needs: [
      { term: 'Bankrekening', text: 'Een rekening waarmee je internationaal kunt overmaken.' },
      { term: 'Tijd', text: 'Een internationale overboeking kan enkele werkdagen duren.' },
    ],
    notes: [
      'Wacht niet tot het boeken begint om je tegoed over te maken. Controleer de betaalgegevens altijd in je eigen Nusuk-account.',
    ],
  },
  'aanbieder-kiezen': {
    intro:
      'Zodra de pakketten beschikbaar zijn, kies je op Nusuk de aanbieder voor jouw reis. We laten je weten welke aanbieder bij onze begeleiding hoort.',
    how: [
      'Bekijk de aanbieders op Nusuk.',
      '{partnerLine}',
      'Controleer of je de pakketten voor jouw woonland ziet.',
    ],
    needs: [{ term: 'Tegoed', text: 'Het benodigde tegoed staat in je e-wallet.' }],
    notes: [
      'Overweeg je een andere aanbieder? Bespreek dit eerst met ons: onze begeleiding is niet bij iedere aanbieder mogelijk.',
    ],
  },
  'pakket-boeken': {
    intro:
      'Het moment om te boeken komt dichterbij. Zodra Nusuk de pakketten opent, laten we je weten welk pakket je kunt kiezen om met ons mee te reizen.',
    how: [
      'Wacht op ons bericht dat de pakketten beschikbaar zijn.',
      'Selecteer op Nusuk het pakket dat je met ons hebt besproken.',
      'Controleer de reisdata en de namen van iedereen die meegaat.',
      'Betaal vanuit je e-wallet en bewaar de bevestiging van Nusuk.',
    ],
  },
  'bevestiging-doorgeven': {
    intro:
      'Is je boeking bevestigd? Dan ben je een mooie stap verder in de voorbereiding op je hadj. Controleer je reisschema op Nusuk en bewaar je bevestiging. We vragen je later om die met ons te delen.',
    how: [
      'Open je boeking op Nusuk en controleer alle namen en reisdata.',
      'Download je boekingsbevestiging en bewaar deze goed.',
      'Je krijgt later een e-mail van ons om je overige gegevens en je Nusuk-bevestiging aan te vullen.',
    ],
    notes: [
      'Klopt een naam of datum niet? Neem meteen contact met ons op, dan kijken we samen naar een oplossing.',
    ],
  },
};
