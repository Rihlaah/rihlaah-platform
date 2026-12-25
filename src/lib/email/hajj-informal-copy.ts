// The Celebrity Hajj pages speak Dutch with "je" (src/lib/hajj/informal-copy.ts), so the mails that
// belong to them do too. Keyed by the key in the `email` catalog whose "u" text it replaces.

const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

const INFORMAL_HAJJ_MAIL_NL: Readonly<Record<string, string>> = {
  'layout.help': 'Hulp nodig? We staan altijd voor je klaar!',
  'layout.notSpam':
    'Staat deze e-mail in je spam? Markeer hem als "Geen spam", zodat je onze volgende e-mails wel ontvangt.',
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
    'Heb je een pakket van {companyName} gekocht? ({registrationNumber})',
  'hajjPackageRequest.reminderSubject':
    'Herinnering: heb je een pakket van {companyName} gekocht? ({registrationNumber})',
  'hajjPackageRequest.preview': 'Laat ons weten of je een Nusuk-pakket hebt gekocht.',
  'hajjPackageRequest.headerTitle': 'Je pakket',
  'hajjPackageRequest.intro': 'Heb je voor {seasonLabel} een pakket van {companyName} gekocht?',
  'hajjPackageRequest.reminderIntro':
    'We hebben nog geen antwoord van je ontvangen. Heb je voor {seasonLabel} een pakket van {companyName} gekocht?',
  'hajjPackageRequest.what':
    'Via de knop hieronder geef je dit door. Heb je een pakket gekocht? Dan vragen we alleen welk pakket het is en met hoeveel personen je reist.',
  'hajjPackageRequest.extra':
    'Heb je geen pakket gekocht? Geef dat dan ook door, dan ontvang je geen herinnering.',
  'hajjDetailsRequest.subject':
    'Geef de gegevens van je reizigers door voor {seasonLabel} ({registrationNumber})',
  'hajjDetailsRequest.reminderSubject':
    'Herinnering: geef de gegevens van je reizigers door voor {seasonLabel} ({registrationNumber})',
  'hajjDetailsRequest.preview':
    'Geef de gegevens van je reizigers en de bevestiging uit Nusuk door.',
  'hajjDetailsRequest.headerTitle': 'Je reizigers',
  'hajjDetailsRequest.intro':
    '{companyName} vraagt je om de gegevens van alle reizigers en de bevestiging uit Nusuk voor {seasonLabel}.',
  'hajjDetailsRequest.reminderIntro':
    'Je hebt de gegevens van je reizigers voor {seasonLabel} nog niet verstuurd. {companyName} herinnert je hieraan.',
  'hajjDetailsRequest.what':
    'Houd bij de hand: het paspoort en een pasfoto van elke reiziger, je Nusuk-boekingsnummer en de bevestiging uit Nusuk.',
  'hajjDetailsRequest.extra': 'Je kunt tussendoor opslaan en later via dezelfde link verdergaan.',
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
