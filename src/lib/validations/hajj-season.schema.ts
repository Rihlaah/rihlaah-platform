import { z } from 'zod';

import { dutchText } from '@/lib/i18n/dutch-text';
import { documentRequirementOf } from '@/lib/services/hajj/document-requirement';
import { HAJJ_FEATURE_QUESTIONS, NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';

import {
  createHajjSeasonContentSchema,
  EMPTY_HAJJ_SEASON_CONTENT,
} from './hajj-season-content.schema';

import type { Translate } from '@/lib/i18n/translate';

// Card #683: the season form of an organisation. One schema for the form and for the API routes.
// Card #703: the messages come from the translator (`hajj.seasonForm.validation`); the form builds
// the schema with the reader's language, the routes with the language of the request, and
// `hajjSeasonInputSchema` is the Dutch one. The registration window is typed as Amsterdam civil time
// ("2027-04-10T18:00"); turning it into an instant is the job of the season mapper. Not in here on
// purpose: organisation, slug, status, min_age and content.

/** What an organizer can choose for a photo: it is never required (card #861). */
export const HAJJ_SEASON_REQUIREMENTS = ['optional', 'hidden'] as const;
export type HajjSeasonRequirement = (typeof HAJJ_SEASON_REQUIREMENTS)[number];

// `required` is still accepted from an older client and stored as optional.
function documentRequirement(message: string) {
  return z
    .enum(['required', ...HAJJ_SEASON_REQUIREMENTS], { message })
    .transform(documentRequirementOf);
}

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

const optionalDateTime = (message: string) =>
  z.preprocess(
    blankToNull,
    z.string({ message }).trim().refine(isRealDateTime, { message }).nullable(),
  );

const optionalHttpsUrl = (message: string) =>
  z.preprocess(
    blankToNull,
    z
      .string({ message })
      .trim()
      .max(URL_MAX_LENGTH, message)
      .refine(isHttpsUrl, { message })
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
const optionalWhatsappNumber = (message: string) =>
  z.preprocess(
    blankToNull,
    z
      .string({ message })
      .trim()
      .regex(WHATSAPP_PATTERN, message)
      .transform((value) => value.replace(SEPARATORS, ''))
      .nullable(),
  );

const partnerNames = (message: string) =>
  z
    .array(z.string({ message }).trim().max(PARTNER_NAME_MAX_LENGTH))
    .transform((names) => names.filter((name) => name !== ''));

function wholeNumberBetween(minimum: number, maximum: number, message: string) {
  return z.coerce.number({ message }).int(message).min(minimum, message).max(maximum, message);
}

interface RangeFields {
  expectedStartDate?: string;
  expectedEndDate?: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
}

function rangeIssues(
  fields: RangeFields,
  translate: Translate,
): Array<{ path: string; message: string }> {
  const issues: Array<{ path: string; message: string }> = [];
  const { expectedStartDate: start, expectedEndDate: end } = fields;
  if (start && end && end < start) {
    issues.push({ path: 'expectedEndDate', message: translate('endBeforeStart') });
  }
  const { registrationOpensAt: opens, registrationClosesAt: closes } = fields;
  if (opens && closes && closes <= opens) {
    issues.push({ path: 'registrationClosesAt', message: translate('closesBeforeOpens') });
  }
  return issues;
}

const RANGE_LIMITS = {
  hijri: { min: HAJJ_HIJRI_YEAR_MIN, max: HAJJ_HIJRI_YEAR_MAX },
  persons: { min: HAJJ_MAX_PERSONS_MIN, max: HAJJ_MAX_PERSONS_MAX },
};

/**
 * The season schema with its messages from `translate` (the `hajj.seasonForm.validation` translator).
 */
export function createHajjSeasonInputSchema(translate: Translate) {
  const label = translate('label');
  const requirement = documentRequirement(translate('requirement'));
  const httpsMessage = translate('https');
  const dateTimeMessage = translate('dateTime');
  return z
    .strictObject({
      label: z
        .string({ message: label })
        .trim()
        .min(1, label)
        .max(LABEL_MAX_LENGTH, translate('labelMax', { max: LABEL_MAX_LENGTH })),
      hijriYear: wholeNumberBetween(
        HAJJ_HIJRI_YEAR_MIN,
        HAJJ_HIJRI_YEAR_MAX,
        translate('hijriYear', RANGE_LIMITS.hijri),
      ),
      expectedStartDate: requiredDate(translate('start')),
      expectedEndDate: requiredDate(translate('end')),
      registrationOpensAt: optionalDateTime(dateTimeMessage),
      registrationClosesAt: optionalDateTime(dateTimeMessage),
      whatsappNumber: optionalWhatsappNumber(translate('whatsapp')),
      communityUrl: optionalHttpsUrl(httpsMessage),
      saudiPartnerNames: partnerNames(translate('partnerName')),
      privacyUrl: optionalHttpsUrl(httpsMessage),
      passportCopyRequirement: requirement,
      photoRequirement: requirement,
      maxPersons: wholeNumberBetween(
        HAJJ_MAX_PERSONS_MIN,
        HAJJ_MAX_PERSONS_MAX,
        translate('maxPersons', RANGE_LIMITS.persons),
      ),
      // Card #763: absent = all off, so an older client keeps working.
      features: z
        .strictObject({
          dates: z.boolean(),
          other: z.boolean(),
          updates: z.boolean(),
          device: z.boolean(),
          team: z.boolean(),
          // Absent = off: a page that was loaded before this switch still saves.
          packages: z.boolean().default(false),
          questions: z.array(z.enum(HAJJ_FEATURE_QUESTIONS)),
        })
        .default(NO_HAJJ_FEATURES),
      // The organiser's own guides, reviews, days and questions; absent = none.
      content: createHajjSeasonContentSchema(translate).default(EMPTY_HAJJ_SEASON_CONTENT),
    })
    .superRefine((fields, context) => {
      for (const issue of rangeIssues(fields, translate)) {
        context.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
      }
    });
}

export const hajjSeasonInputSchema = createHajjSeasonInputSchema(
  dutchText('hajj.seasonForm.validation'),
);

export type HajjSeasonInput = z.output<typeof hajjSeasonInputSchema>;
