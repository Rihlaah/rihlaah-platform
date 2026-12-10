import { HAJJ_MAX_PERSONS_DEFAULT } from '@/lib/validations/hajj-season.schema';

import type { HajjSeasonFormValues } from './hajj-season-types';

// Card #683: a new season starts empty, except for the two document requirements and the number
// of persons, which have the defaults of the database.

export const EMPTY_SEASON_FORM_VALUES: HajjSeasonFormValues = {
  label: '',
  hijriYear: '',
  expectedStartDate: '',
  expectedEndDate: '',
  registrationOpensAt: '',
  registrationClosesAt: '',
  whatsappNumber: '',
  communityUrl: '',
  saudiPartnerNames: [],
  privacyUrl: '',
  passportCopyRequirement: 'required',
  photoRequirement: 'required',
  maxPersons: String(HAJJ_MAX_PERSONS_DEFAULT),
};

export const REQUIREMENT_OPTIONS = [
  { value: 'required', label: 'Verplicht' },
  { value: 'optional', label: 'Optioneel' },
  { value: 'hidden', label: 'Niet vragen' },
];
