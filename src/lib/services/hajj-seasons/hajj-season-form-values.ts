import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import { HAJJ_MAX_PERSONS_DEFAULT } from '@/lib/validations/hajj-season.schema';
import { EMPTY_HAJJ_SEASON_CONTENT } from '@/lib/validations/hajj-season-content.schema';

import type { HajjSeasonFormValues } from './hajj-season-types';

// Card #683: a new season starts empty, except for the number of persons, which has the default of
// the database, and the two documents, which are optional (card #861).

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
  passportCopyRequirement: 'optional',
  photoRequirement: 'optional',
  maxPersons: String(HAJJ_MAX_PERSONS_DEFAULT),
  features: NO_HAJJ_FEATURES,
  content: EMPTY_HAJJ_SEASON_CONTENT,
};
