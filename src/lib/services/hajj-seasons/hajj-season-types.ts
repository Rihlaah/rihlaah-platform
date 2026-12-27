import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';
import type { HajjSeasonContentInput } from '@/lib/validations/hajj-season-content.schema';

// Card #683: what the browser receives from the season API. Client-safe: no row columns, only
// the values the form shows and the facts the list needs.

export type HajjSeasonStatus = 'draft' | 'published' | 'archived';

/** The season form as text, the way inputs hold it. */
export interface HajjSeasonFormValues {
  label: string;
  hijriYear: string;
  expectedStartDate: string;
  expectedEndDate: string;
  /** Amsterdam civil time, "2027-04-10T18:00"; empty = no limit. */
  registrationOpensAt: string;
  registrationClosesAt: string;
  whatsappNumber: string;
  communityUrl: string;
  saudiPartnerNames: string[];
  privacyUrl: string;
  passportCopyRequirement: string;
  photoRequirement: string;
  maxPersons: string;
  features: HajjSeasonFeatures;
  /** Guides, reviews, days and questions; empty lists = none (days: the default days). */
  content: HajjSeasonContentInput;
}

/** Where the public page of a season lives. Absolute addresses are null when they cannot be known. */
export interface HajjSeasonAddresses {
  rihlaahPath: string;
  rihlaahUrl: string | null;
  ownUrl: string | null;
}

export interface HajjSeasonListItem {
  id: string;
  slug: string;
  /** The label with the month of the expected start ("Hadj mei 2027"). */
  name: string;
  hijriYear: number;
  status: HajjSeasonStatus;
  startDate: string;
  endDate: string;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  registrationCount: number;
  addresses: HajjSeasonAddresses;
}

export interface HajjSeasonDetail {
  id: string;
  slug: string;
  name: string;
  status: HajjSeasonStatus;
  values: HajjSeasonFormValues;
  addresses: HajjSeasonAddresses;
  registrationCount: number;
  /** How many people asked for a mail about the prices and did not get it yet (card #764). */
  waitingForPrices: number;
}

/** What one request of "stuur mail" did; `waiting` counts the failed ones too. */
export interface HajjPriceMailResult {
  sent: number;
  failed: number;
  waiting: number;
}
