// Card #768: the "je" voice of the Celebrity Hajj skin for the package page, keyed below
// `hajj.public.package` like the catalog whose "u" text every other skin shows. Always Dutch.

export const INFORMAL_PACKAGE_NL: Readonly<Record<string, string>> = {
  title: 'Je pakket en reizigers',
  intro:
    'Laat ons weten of je een pakket hebt gekocht. De gegevens van de reizigers komen pas daarna.',
  loading: 'Je gegevens worden geladen…',
  'invalid.body':
    'De link is ongeldig of verlopen. Gebruik de link uit de meest recente e-mail die je van {organization} ontving.',
  'unreachable.title': 'Je gegevens zijn niet geladen',
  'unreachable.body': 'Controleer je internetverbinding en probeer het opnieuw.',
  'converted.title': 'Je bent ingedeeld op {trip}',
  'converted.titleWithoutTrip': 'Je bent ingedeeld op je reis',
  'converted.body': 'Je gegevens kun je hier niet meer wijzigen.',
  'choice.legend': 'Wat wil je doorgeven?',
  'choice.boughtHint': 'Kies je pakket en het aantal personen.',
  'confirm.title': 'Weet je zeker dat je geen pakket hebt gekocht?',
  'confirm.body':
    '{organization} krijgt hiervan bericht. Via deze link kun je dit later nog wijzigen.',
  'noPackage.title': 'Je hebt doorgegeven dat je geen pakket hebt gekocht',
  'noPackage.body':
    'Heb je toch een pakket gekocht? Kies dan hierboven ‘Ik heb een pakket gekocht’.',
  'selection.title': 'Je pakket',
  'selection.legend': 'Welk pakket heb je gekocht?',
  'selection.persons': 'Met hoeveel personen reis je, jezelf meegerekend?',
  'nowOrLater.title': 'Bedankt, je pakket is doorgegeven',
  'nowOrLater.question':
    'Wil je nu doorgaan met het aanleveren van je gegevens, of wil je dat later doen?',
  'nowOrLater.laterBody': 'We informeren je zodra we je gegevens nodig hebben.',
  'reported.wrong':
    'Klopt je pakket of het aantal personen niet? Neem contact op met {organization}.',
  'nusuk.title': 'Je boeking in Nusuk',
  'main.title': 'Je gegevens',
  'main.nusukEmail': 'E-mailadres van je Nusuk-account',
  'address.title': 'Je adres',
  'emergency.relationship': 'Wat is deze persoon van je?',
  'travellers.hint':
    'Voeg iedereen toe die met je meereist. Je kunt met maximaal {max} personen reizen, jezelf meegerekend.',
  'travellers.full': 'Je hebt het maximale aantal personen bereikt.',
  'fields.relationship': 'Relatie tot jou',
  'travellers.noEmailHint':
    'Deze reiziger wordt dan aan je account gekoppeld: je ziet zijn of haar reis in de app.',
  'travellers.childEmailHint': 'Zonder e-mailadres wordt het kind aan je account gekoppeld.',
  'documents.received':
    'Al ontvangen. Voeg alleen een nieuw bestand toe als je het wilt vervangen.',
  passportWarning:
    'Dit paspoort is niet lang genoeg geldig: het moet nog minstens zes maanden geldig zijn na de verwachte startdatum van de reis. Je kunt je gegevens wel opslaan.',
  saveHint: 'Je kunt opslaan als nog niet alles compleet is.',
  submitHint:
    'Nog niet klaar? Sla tussentijds op en ga later via deze link verder. Je kunt ook indienen als nog niet alles compleet is.',
  kept: 'Je gegevens zijn bewaard, maar nog niet ingediend.',
  saved: 'Je gegevens zijn opgeslagen.',
  saveFailed: 'Opslaan is niet gelukt. Controleer je internetverbinding en probeer het opnieuw.',
  'summary.title': 'Je doorgegeven gegevens',
  'summary.you': 'Jij',
  'summary.linked': 'Gekoppeld aan je account',
  'missing.complete': 'Alles is compleet. Je hoeft niets meer te doen.',
  'missing.readyToSubmit': 'Alles is ingevuld. Je hoeft je gegevens alleen nog in te dienen.',
  'missing.updatesOnSave': 'Deze lijst wordt bijgewerkt als je opslaat.',
  'missing.package': 'Je pakket',
  'missing.nusukEmail': 'Het e-mailadres van je Nusuk-account',
  'validation.packageRequired': 'Kies het pakket dat je hebt gekocht.',
  'validation.personCountInvalid': 'Vul in met hoeveel personen je reist, jezelf meegerekend.',
  'validation.emailTaken':
    'Dit e-mailadres is al gebruikt, door jezelf of door een andere reiziger. Gebruik voor elke reiziger een eigen e-mailadres.',
};

export function informalPackageCopyOf(
  key: string,
  values: Record<string, string | number> = {},
): string | null {
  if (!Object.hasOwn(INFORMAL_PACKAGE_NL, key)) {
    return null;
  }
  return INFORMAL_PACKAGE_NL[key]!.replace(/\{([a-z]+)\}/gi, (match, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : match,
  );
}
