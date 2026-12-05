import { formatDutchDate } from '@/lib/services/hajj/hajj-season-dates';
import { ageOnDate, isRealCalendarDate } from '@/lib/utils/calendar-date';
import { isPassportValidForTrip, requiredPassportExpiryDate } from '@/lib/utils/passport-validity';
import { personLabel } from '@/lib/validations/hajj-registration-rules';

// Card #683: the non-blocking warnings of a Hajj registration (contract §3). The passport rule is
// the platform's passport_valid_for_trip_start twin (valid strictly after trip start + 6 months),
// measured from the season's expected start date. Shown in the form, returned with 201, mailed.

export type HajjWarningKind = 'passport' | 'age';

export interface HajjRegistrationWarning {
  person_key: number;
  kind: HajjWarningKind;
  message: string;
}

export interface HajjWarningSeason {
  expectedStartDate: string;
  minAge: number | null;
}

interface WarningPerson {
  person_key: number;
  first_name?: string | null;
  date_of_birth?: string | null;
  passport_expiry_date?: string | null;
}

const ISO_DATE_LENGTH = 10;

/** The last day a passport may expire on and still fail: valid means strictly after it. */
export function requiredPassportExpiryIso(expectedStartDate: string): string {
  return requiredPassportExpiryDate(expectedStartDate).toISOString().slice(0, ISO_DATE_LENGTH);
}

export function hasShortPassport(passportExpiryDate: string, expectedStartDate: string): boolean {
  if (!isRealCalendarDate(passportExpiryDate)) {
    return false;
  }
  return !isPassportValidForTrip({ passportExpiryDate, tripStartDate: expectedStartDate });
}

export function isBelowMinimumAge(dateOfBirth: string, season: HajjWarningSeason): boolean {
  if (season.minAge === null || !isRealCalendarDate(dateOfBirth)) {
    return false;
  }
  const age = ageOnDate(dateOfBirth, season.expectedStartDate);
  return age !== null && age < season.minAge;
}

function passportMessage(subject: string, expectedStartDate: string): string {
  const required = formatDutchDate(requiredPassportExpiryIso(expectedStartDate));
  return `Het paspoort van ${subject} is niet lang genoeg geldig. Nusuk vraagt een paspoort dat geldig is tot na ${required} (6 maanden na aankomst). Vraag op tijd een nieuw paspoort aan.`;
}

function ageMessage(subject: string, season: HajjWarningSeason): string {
  return `${subject} is op ${formatDutchDate(season.expectedStartDate)} jonger dan ${season.minAge} jaar. Wij nemen contact met u op.`;
}

function warningsOfPerson(
  person: WarningPerson,
  index: number,
  season: HajjWarningSeason,
): HajjRegistrationWarning[] {
  const subject = personLabel(person, index);
  const warnings: HajjRegistrationWarning[] = [];
  if (
    person.passport_expiry_date &&
    hasShortPassport(person.passport_expiry_date, season.expectedStartDate)
  ) {
    warnings.push({
      person_key: person.person_key,
      kind: 'passport',
      message: passportMessage(subject, season.expectedStartDate),
    });
  }
  if (person.date_of_birth && isBelowMinimumAge(person.date_of_birth, season)) {
    warnings.push({
      person_key: person.person_key,
      kind: 'age',
      message: ageMessage(subject, season),
    });
  }
  return warnings;
}

/** Every warning of a registration, in person order. */
export function computeRegistrationWarnings(
  persons: readonly WarningPerson[],
  season: HajjWarningSeason,
): HajjRegistrationWarning[] {
  return persons.flatMap((person, index) => warningsOfPerson(person, index, season));
}
