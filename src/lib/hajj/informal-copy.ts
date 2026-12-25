// Card #703: the Celebrity Holidays Hajj skin speaks Dutch in the informal "je" voice. That skin is an
// organisation's own template: it is not translated and always renders Dutch. Its voice for the shared
// form, guide and photo-tool controls lives here, keyed by the catalog key (`hajj.public.<key>`) whose
// formal "u" text the generic page shows. The generic skin never reads this table.

// A client bundle imports this file: it stays free of the Dutch catalog helpers.
const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

const INFORMAL_NL: Readonly<Record<string, string>> = {
  'landing.closedHelp': 'Heb je een vraag? Neem gerust contact op met {name}.',
  'landing.notOpenHelp': 'Je kunt de stappen hieronder alvast bekijken en je voorbereiden.',
  'api.draftExpired':
    'Je foto’s zijn niet meer bij ons bekend. Voeg de foto’s opnieuw toe en probeer het nog eens.',
  'api.duplicate':
    'Je hebt je al geregistreerd. Wil je je registratie wijzigen? Neem dan contact met ons op.',
  'validation.firstNameRequired': 'Vul je voornaam in zoals in je paspoort.',
  'validation.lastNameRequired': 'Vul je achternaam in zoals in je paspoort.',
  'validation.emailRequired': 'Vul je e-mailadres in.',
  'validation.phoneRequired': 'Vul je telefoonnummer in.',
  'validation.passportInvalid': 'Vul je paspoortnummer in (letters en cijfers).',
  'validation.companionMaximum': 'Je kunt met maximaal {maximum} medereizigers aanmelden.',
  'validation.companionNone': 'Voor dit seizoen meld je alleen jezelf aan.',
  'validation.consentRequired': 'Geef toestemming om je aanmelding te versturen.',
  'validation.photoMissing': 'Voeg je pasfoto toe.',
  'validation.passportMissing': 'Voeg de foto van je paspoort toe.',
  'validation.registeredForRequired': 'Kies voor wie je deze aanmelding doet.',
  'validation.passportAgain': 'Voeg de foto van je paspoort opnieuw toe.',
  'validation.photoAgain': 'Voeg je pasfoto opnieuw toe.',
  'nusuk.messages.pdf': 'Een pdf werkt niet bij Nusuk. Maak een foto van je paspoort.',
  'nusuk.messages.backgroundWarning':
    'Je achtergrond lijkt niet wit of effen; Nusuk kan de foto weigeren.',
  'registration.errors.network':
    'Er is geen verbinding. Controleer je internet en probeer het opnieuw.',
  'registration.notices.photosReset':
    'Je eerder toegevoegde foto was verlopen. Voeg hem opnieuw toe.',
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
  'registration.another.confirmClear': 'Wil je alle ingevulde gegevens van deze aanmelding wissen?',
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
  'photo.choose.help.pasfoto':
    'Kies een foto van jezelf. JPG, PNG of HEIC, minimaal {size} pixels.',
  'photo.choose.help.passport':
    'Kies een foto van de gegevenspagina van je paspoort. Een pdf werkt niet.',
  'photo.choose.guidance.pasfoto.1': 'Kijk recht in de camera, met je schouders in beeld.',
  'photo.choose.guidance.pasfoto.3':
    'Zorg dat je gezicht helemaal zichtbaar is, zonder zonnebril of pet. Een hoofddoek mag, zolang je gezicht vrij blijft.',
  'photo.choose.guidance.passport.1': 'Leg je paspoort geopend op een vlakke, effen ondergrond.',
  'photo.choose.guidance.passport.2':
    'Fotografeer de pagina met je foto en de twee coderegels onderaan.',
  'photo.crop.pasfotoTitle': 'Zet je gezicht in het midden',
  'photo.crop.passportAlt': 'Foto van je paspoort',
  'photo.crop.previewLabel': 'Voorbeeld van je pasfoto',
  'photo.crop.previewCaption': 'Zo wordt je pasfoto ({size})',
  'photo.review.altPasfoto': 'Je pasfoto',
  'photo.review.altPassport': 'Je paspoortfoto',
  'devicePhotos.intro':
    'Deze foto’s blijven op dit apparaat; we ontvangen ze niet. Met ‘Deze foto gebruiken’ sla je het bestand ook op je apparaat op.',
  'devicePhotos.notKept':
    'Deze browser kan je foto’s hier niet bewaren na het herladen van de pagina. De bestanden die je al op je apparaat hebt opgeslagen, blijven wel staan.',
  'devicePhotos.own.title': 'Je eigen foto’s',
  'devicePhotos.own.note': 'Je aanmelding bij {name} verandert hierdoor niet.',
  'devicePhotos.companion.intro': 'Niet verplicht: je mag dit blok overslaan.',
  'devicePhotos.companion.confirmRemove': 'Wil je medereiziger {number} en de foto’s verwijderen?',
  'devicePhotos.alt.ownPasfoto': 'Je pasfoto',
  'devicePhotos.alt.ownPassport': 'Je paspoortkopie',
  'devicePhotos.clear.confirm':
    'Wil je de foto’s op deze pagina wissen? Bestanden die al op je apparaat zijn opgeslagen, blijven staan.',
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
