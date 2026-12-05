import { z } from 'zod';

// Card #683 (round 2): the short public Hajj pre-registration. Only the main booker, plus the
// number of co-travellers; their details come with a later profile step. Field shapes only; the
// rules that depend on the season live in hajj-registration-rules.ts. Shared by the form in guide
// step 1 and the public route. Every message is Dutch, also for a wrong type.

export const HAJJ_GENDERS = ['male', 'female'] as const;
// The main booker is person 0 of a registration and of its draft folder.
export const HAJJ_MAIN_BOOKER_PERSON_KEY = 0;
// A season allows at most 50 persons (hajj_seasons.max_persons check); its own maximum narrows this.
export const HAJJ_MAX_COMPANIONS = 49;

const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 254;
const PATH_MAX_LENGTH = 300;
const HONEYPOT_MAX_LENGTH = 500;
const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{5,19}$/;
const PASSPORT_NUMBER_PATTERN = /^[A-Za-z0-9]{5,20}$/;
const DRAFT_TOKEN_PATTERN = /^[0-9a-f]{48}$/;

export const HAJJ_EMAIL_MESSAGE = 'Vul een geldig e-mailadres in.';
export const HAJJ_PHONE_MESSAGE = 'Vul een geldig telefoonnummer in, bijvoorbeeld 0612345678.';
const PASSPORT_MESSAGE = 'Vul uw paspoortnummer in (letters en cijfers).';
const COMPANION_MESSAGE = 'Vul het aantal medereizigers in als heel getal.';
const TECHNICAL_MESSAGE = 'Deze gegevens zijn niet goed doorgekomen. Probeer het opnieuw.';

function requiredText(message: string) {
  return z
    .string({ message })
    .trim()
    .min(1, message)
    .max(NAME_MAX_LENGTH, 'Deze tekst is te lang.');
}

const requiredEmail = z
  .string({ message: 'Vul uw e-mailadres in.' })
  .trim()
  .toLowerCase()
  .min(1, 'Vul uw e-mailadres in.')
  .max(EMAIL_MAX_LENGTH, HAJJ_EMAIL_MESSAGE)
  .email(HAJJ_EMAIL_MESSAGE);

const requiredPhone = z
  .string({ message: 'Vul uw telefoonnummer in.' })
  .trim()
  .min(1, 'Vul uw telefoonnummer in.')
  .regex(PHONE_PATTERN, HAJJ_PHONE_MESSAGE);

// Stored as Nusuk shows it: upper case, without spaces.
const passportNumber = z
  .string({ message: PASSPORT_MESSAGE })
  .transform((value) => value.replace(/\s/g, '').toUpperCase())
  .pipe(z.string().regex(PASSPORT_NUMBER_PATTERN, PASSPORT_MESSAGE));

const companionCount = z
  .number({ message: COMPANION_MESSAGE })
  .int(COMPANION_MESSAGE)
  .min(0, COMPANION_MESSAGE)
  .max(HAJJ_MAX_COMPANIONS, `U kunt met maximaal ${HAJJ_MAX_COMPANIONS} medereizigers aanmelden.`);

const documentPath = z
  .string({ message: TECHNICAL_MESSAGE })
  .max(PATH_MAX_LENGTH, TECHNICAL_MESSAGE)
  .nullable()
  .optional();

export const hajjRegistrationSchema = z.object(
  {
    first_name: requiredText('Vul uw voornaam in zoals in uw paspoort.'),
    last_name: requiredText('Vul uw achternaam in zoals in uw paspoort.'),
    gender: z.enum(HAJJ_GENDERS, { message: 'Kies man of vrouw.' }),
    email: requiredEmail,
    phone: requiredPhone,
    passport_number: passportNumber,
    companion_count: companionCount,
    passport_path: documentPath,
    photo_path: documentPath,
    consent: z.literal(true, { message: 'Geef toestemming om uw aanmelding te versturen.' }),
    draft_id: z
      .string({ message: TECHNICAL_MESSAGE })
      .uuid(TECHNICAL_MESSAGE)
      .nullable()
      .optional(),
    draft_token: z
      .string({ message: TECHNICAL_MESSAGE })
      .regex(DRAFT_TOKEN_PATTERN, TECHNICAL_MESSAGE)
      .nullable()
      .optional(),
    website: z.string({ message: TECHNICAL_MESSAGE }).max(HONEYPOT_MAX_LENGTH).optional(),
  },
  { message: TECHNICAL_MESSAGE },
);

export type HajjGender = (typeof HAJJ_GENDERS)[number];
export type HajjRegistrationInput = z.infer<typeof hajjRegistrationSchema>;
