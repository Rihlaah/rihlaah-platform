import { z } from 'zod';

// Card #683: the season form of an organisation. One schema for the form and for the API routes,
// every message is Dutch. The registration window is typed as Amsterdam civil time
// ("2027-04-10T18:00"); turning it into an instant is the job of the season mapper. Not in here on
// purpose: organisation, slug, status, min_age and content.

export const HAJJ_SEASON_REQUIREMENTS = ['required', 'optional', 'hidden'] as const;
export type HajjSeasonRequirement = (typeof HAJJ_SEASON_REQUIREMENTS)[number];

export const HAJJ_HIJRI_YEAR_MIN = 1440;
export const HAJJ_HIJRI_YEAR_MAX = 1600;
export const HAJJ_MAX_PERSONS_MIN = 1;
export const HAJJ_MAX_PERSONS_MAX = 50;
export const HAJJ_MAX_PERSONS_DEFAULT = 10;

const LABEL_MAX_LENGTH = 100;
const PARTNER_NAME_MAX_LENGTH = 100;
const URL_MAX_LENGTH = 2000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_PATTERN = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/;
const WHATSAPP_PATTERN = /^\+?[0-9][0-9\s()-]{6,24}$/;
const SEPARATORS = /[\s()-]/g;
const HTTPS_PROTOCOL = 'https:';

const LABEL_MESSAGE = 'Vul de naam van het seizoen in.';
const HIJRI_MESSAGE = `Vul een Hijri-jaar tussen ${HAJJ_HIJRI_YEAR_MIN} en ${HAJJ_HIJRI_YEAR_MAX} in.`;
const START_MESSAGE = 'Vul de verwachte begindatum in.';
const END_MESSAGE = 'Vul de verwachte einddatum in.';
const END_BEFORE_START_MESSAGE = 'De einddatum kan niet voor de begindatum liggen.';
const DATE_TIME_MESSAGE = 'Vul een geldige datum en tijd in.';
const CLOSES_BEFORE_OPENS_MESSAGE = 'De aanmelding moet sluiten na het moment van openen.';
const WHATSAPP_MESSAGE = 'Vul een telefoonnummer in, bijvoorbeeld +31612345678.';
const HTTPS_MESSAGE = 'Vul een link in die begint met https://.';
const REQUIREMENT_MESSAGE = 'Kies verplicht, optioneel of niet vragen.';
const MAX_PERSONS_MESSAGE = `Vul een aantal personen tussen ${HAJJ_MAX_PERSONS_MIN} en ${HAJJ_MAX_PERSONS_MAX} in.`;

function isRealDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function isRealDateTime(value: string): boolean {
  const match = DATE_TIME_PATTERN.exec(value);
  return match !== null && isRealDate(match[1]);
}

function blankToNull(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? null : value;
}

const requiredDate = (message: string) =>
  z.string({ message }).trim().refine(isRealDate, { message });

const optionalDateTime = z.preprocess(
  blankToNull,
  z
    .string({ message: DATE_TIME_MESSAGE })
    .trim()
    .refine(isRealDateTime, { message: DATE_TIME_MESSAGE })
    .nullable(),
);

const optionalHttpsUrl = z.preprocess(
  blankToNull,
  z
    .string({ message: HTTPS_MESSAGE })
    .trim()
    .max(URL_MAX_LENGTH, HTTPS_MESSAGE)
    .refine(isHttpsUrl, { message: HTTPS_MESSAGE })
    .nullable(),
);

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === HTTPS_PROTOCOL;
  } catch {
    return false;
  }
}

// What the public page needs is the digits (it strips every other character itself); the number is
// stored in international form without separators: "+31 6 1234-5678" becomes "+31612345678".
const optionalWhatsappNumber = z.preprocess(
  blankToNull,
  z
    .string({ message: WHATSAPP_MESSAGE })
    .trim()
    .regex(WHATSAPP_PATTERN, WHATSAPP_MESSAGE)
    .transform((value) => value.replace(SEPARATORS, ''))
    .nullable(),
);

const partnerNames = z
  .array(z.string({ message: 'Vul een naam in.' }).trim().max(PARTNER_NAME_MAX_LENGTH))
  .transform((names) => names.filter((name) => name !== ''));

const requirement = z.enum(HAJJ_SEASON_REQUIREMENTS, { message: REQUIREMENT_MESSAGE });

function wholeNumberBetween(minimum: number, maximum: number, message: string) {
  return z.coerce.number({ message }).int(message).min(minimum, message).max(maximum, message);
}

interface RangeFields {
  expectedStartDate?: string;
  expectedEndDate?: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
}

function rangeIssues(fields: RangeFields): Array<{ path: string; message: string }> {
  const issues: Array<{ path: string; message: string }> = [];
  const { expectedStartDate: start, expectedEndDate: end } = fields;
  if (start && end && end < start) {
    issues.push({ path: 'expectedEndDate', message: END_BEFORE_START_MESSAGE });
  }
  const { registrationOpensAt: opens, registrationClosesAt: closes } = fields;
  if (opens && closes && closes <= opens) {
    issues.push({ path: 'registrationClosesAt', message: CLOSES_BEFORE_OPENS_MESSAGE });
  }
  return issues;
}

export const hajjSeasonInputSchema = z
  .strictObject({
    label: z
      .string({ message: LABEL_MESSAGE })
      .trim()
      .min(1, LABEL_MESSAGE)
      .max(LABEL_MAX_LENGTH, `De naam mag maximaal ${LABEL_MAX_LENGTH} tekens bevatten.`),
    hijriYear: wholeNumberBetween(HAJJ_HIJRI_YEAR_MIN, HAJJ_HIJRI_YEAR_MAX, HIJRI_MESSAGE),
    expectedStartDate: requiredDate(START_MESSAGE),
    expectedEndDate: requiredDate(END_MESSAGE),
    registrationOpensAt: optionalDateTime,
    registrationClosesAt: optionalDateTime,
    whatsappNumber: optionalWhatsappNumber,
    communityUrl: optionalHttpsUrl,
    saudiPartnerNames: partnerNames,
    privacyUrl: optionalHttpsUrl,
    passportCopyRequirement: requirement,
    photoRequirement: requirement,
    maxPersons: wholeNumberBetween(HAJJ_MAX_PERSONS_MIN, HAJJ_MAX_PERSONS_MAX, MAX_PERSONS_MESSAGE),
  })
  .superRefine((fields, context) => {
    for (const issue of rangeIssues(fields)) {
      context.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
    }
  });

export type HajjSeasonInput = z.output<typeof hajjSeasonInputSchema>;
