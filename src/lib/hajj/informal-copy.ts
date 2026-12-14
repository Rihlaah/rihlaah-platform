// Card #703: the Celebrity Holidays Hajj skin speaks Dutch in the informal "je" voice. That skin is an
// organisation's own template: it is not translated and always renders Dutch. Its voice for the shared
// form, guide and photo-tool controls lives here, keyed by the catalog key (`hajj.public.<key>`) whose
// formal "u" text the generic page shows. The generic skin never reads this table.

// A client bundle imports this file: it stays free of the Dutch catalog helpers.
const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

const INFORMAL_NL: Readonly<Record<string, string>> = {
  'landing.closedHelp': 'Heb je een vraag? Neem gerust contact op met {name}.',
  'landing.notOpenHelp': 'Je kunt de stappen hieronder alvast bekijken en je voorbereiden.',
  'registration.intro':
    'Vul je naam in zoals in je paspoort. Alle vragen zijn verplicht, tenzij er optioneel bij staat.',
  'registration.photosExpired':
    'Je ingevulde gegevens staan nog klaar, maar je foto’s zijn verlopen. Voeg ze opnieuw toe.',
  'registration.fields.firstName.placeholder': 'Je voornaam',
  'registration.fields.lastName.placeholder': 'Je achternaam',
  'registration.fields.email.placeholder': 'Je e-mailadres',
  'registration.fields.phone.placeholder': 'Je telefoonnummer',
  'registration.fields.passportNumber.placeholder': 'Je paspoortnummer',
  'registration.fields.passportNumber.hint': 'Zoals het in je paspoort staat.',
  'registration.companions.hint':
    'Wie gaan er met je mee? Vul het aantal medereizigers in, zonder jezelf mee te tellen. Gegevens van je medereizigers lever je later aan. Je ontvangt hierover een mail.',
  'registration.clearData.note':
    'Tot je de aanmelding verstuurt, bewaren we je ingevulde gegevens alleen op dit apparaat.',
  'registration.clearData.confirm':
    'Wil je alle ingevulde gegevens en de foto’s op dit apparaat wissen?',
  'registration.confirmation.title': 'Je bent aangemeld',
  'registration.confirmation.number': 'Je aanmeldnummer',
  'registration.confirmation.email': 'Je ontvangt een bevestiging per e-mail.',
  'registration.confirmation.later':
    'Je krijgt later een e-mail van {name} om je overige gegevens aan te vullen.',
  'registration.documents.title': 'Je foto’s voor Nusuk',
  'registration.documents.intro':
    'Maak hier je eigen pasfoto en paspoortkopie klaar in het formaat dat Nusuk vraagt.',
  'registration.documents.laterHint':
    'Heb je deze nu niet bij de hand? Dan kun je hem later aan {name} geven.',
  'registration.documents.imageAlt.pasfoto': 'Je pasfoto',
  'registration.documents.imageAlt.passport': 'Je paspoortkopie',
  'guide.where.title': 'Waar sta je in je voorbereiding?',
  'guide.card.nusukCalls': 'Op Nusuk heet dit',
  'guide.card.howTitle': 'Zo ga je verder',
  'guide.card.needsTitle': 'Dit heb je nodig',
  'guide.reminder.text': 'Heb je je al aangemeld bij {name}? Zo kunnen we je op de hoogte houden.',
  'guide.registered.title': 'Je bent aangemeld.',
  'guide.registered.number': 'Je aanmeldnummer is',
  'guide.registered.email': 'Je ontvangt een bevestiging per e-mail.',
};

/** The informal Dutch text of a catalog key with its {placeholders} filled, or null when it has none. */
export function informalCopyOf(
  key: string,
  values: Record<string, string | number> = {},
): string | null {
  const text = INFORMAL_NL[key];
  if (text === undefined) {
    return null;
  }
  return text.replace(PLACEHOLDER, (whole, name: string) => String(values[name] ?? whole));
}

export const INFORMAL_COPY_KEYS: readonly string[] = Object.keys(INFORMAL_NL);
