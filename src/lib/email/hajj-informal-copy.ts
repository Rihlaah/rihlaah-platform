// The Celebrity Hajj pages speak Dutch with "je" (src/lib/hajj/informal-copy.ts), so the mails that
// belong to them do too. Keyed by the key in the `email` catalog whose "u" text it replaces.

const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

const INFORMAL_HAJJ_MAIL_NL: Readonly<Record<string, string>> = {
  'layout.help': 'Hulp nodig? We staan altijd voor je klaar!',
  'hajjRegistration.subject': 'Je vooraanmelding voor {seasonLabel} ({registrationNumber})',
  'hajjRegistration.preview':
    'Je vooraanmelding voor {seasonLabel} is ontvangen ({registrationNumber})',
  'hajjRegistration.thanks':
    'Bedankt voor je vooraanmelding bij {companyName}. We hebben je aanmelding goed ontvangen.',
  'hajjRegistration.later':
    'Je krijgt later een e-mail van {companyName} om je overige gegevens aan te vullen.',
  'hajjRegistration.steps':
    'Op onze pagina zie je stap voor stap hoe de inschrijving op Nusuk verder gaat.',
  'hajjRegistration.question': 'Heb je een vraag? Beantwoord dan deze e-mail.',
  'hajjRegistration.answersTitle': 'Je antwoorden',
  'hajjPackageRequest.subject':
    'Geef je pakketgegevens door voor {seasonLabel} ({registrationNumber})',
  'hajjPackageRequest.reminderSubject':
    'Herinnering: geef je pakketgegevens door voor {seasonLabel} ({registrationNumber})',
  'hajjPackageRequest.preview': 'Geef je Nusuk-pakket en de gegevens van je reisgezelschap door.',
  'hajjPackageRequest.headerTitle': 'Je pakketgegevens',
  'hajjPackageRequest.intro':
    '{companyName} vraagt je om je pakketgegevens door te geven voor {seasonLabel}.',
  'hajjPackageRequest.reminderIntro':
    'Je hebt je pakketgegevens voor {seasonLabel} nog niet doorgegeven. {companyName} herinnert je hieraan.',
  'hajjPackageRequest.what':
    'Via de knop hieronder geef je door welk pakket je op Nusuk hebt gekocht, de gegevens van je reisgezelschap en je documenten.',
  'hajjPackageRequest.noPackage':
    'Heb je geen pakket gekocht? Dan kun je dat op dezelfde pagina aangeven.',
  'hajjPackageRequest.question': 'Heb je een vraag? Beantwoord dan deze e-mail.',
  'hajjAllocation.subject': 'Je bent ingedeeld op {tripName}',
  'hajjAllocation.preview': '{companyName} heeft je ingedeeld op de reis {tripName}.',
  'hajjAllocation.headerTitle': 'Je bent ingedeeld',
  'hajjAllocation.intro': '{companyName} heeft je aanmelding ingedeeld op de reis {tripName}.',
  'hajjAllocation.question': 'Heb je een vraag? Beantwoord dan deze e-mail.',
};

export const INFORMAL_HAJJ_MAIL_KEYS: readonly string[] = Object.keys(INFORMAL_HAJJ_MAIL_NL);

/** The "je" text of a catalog key with its {placeholders} filled, or null when it has none. */
export function informalHajjMailCopyOf(
  key: string,
  values: Record<string, string | number> = {},
): string | null {
  const text = INFORMAL_HAJJ_MAIL_NL[key];
  if (text === undefined) {
    return null;
  }
  return text.replace(PLACEHOLDER, (whole, name: string) => String(values[name] ?? whole));
}
