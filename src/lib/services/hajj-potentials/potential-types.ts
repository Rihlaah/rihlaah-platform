import type { HajjDashboardSeason } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjCustomQuestion } from '@/lib/types/hajj';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';

// Card #860: a "potential" is what one visitor typed in the public Hajj form before sending it.
// These are the shapes the browser receives: never a storage path, a draft id or the token hash.

export const HAJJ_POTENTIALS_PAGE_SIZE = 50;

export const HAJJ_POTENTIAL_STATUSES = ['new', 'incomplete', 'handled'] as const;
export type HajjPotentialStatus = (typeof HAJJ_POTENTIAL_STATUSES)[number];

/** The pills above the list. */
export const HAJJ_POTENTIAL_TABS = ['all', ...HAJJ_POTENTIAL_STATUSES] as const;
export type HajjPotentialTab = (typeof HAJJ_POTENTIAL_TABS)[number];

export function parsePotentialStatus(value: unknown): HajjPotentialStatus | null {
  return HAJJ_POTENTIAL_STATUSES.find((status) => status === value) ?? null;
}

/** The field names of the registration payload; every one may be missing or half typed. */
export interface HajjPotentialFields {
  first_name?: string | null;
  last_name?: string | null;
  gender?: string | null;
  email?: string | null;
  phone?: string | null;
  passport_number?: string | null;
  companion_count?: number | null;
  consent?: boolean | null;
  registered_for?: string | null;
  contact_relation?: string | null;
  contact_first_name?: string | null;
  contact_last_name?: string | null;
  nusuk_status?: string | null;
  wheelchair?: string | null;
  nationality?: string | null;
  passport_expiry_date?: string | null;
  call_me?: boolean | null;
  news_mail?: boolean | null;
  news_wa?: boolean | null;
  custom_answers?: Record<string, string | boolean> | null;
}

export type HajjPotentialField = keyof HajjPotentialFields;

export interface HajjPotentialQuestionRules {
  features: HajjSeasonFeatures;
  customQuestions: readonly HajjCustomQuestion[];
}

export interface HajjPotentialSeason extends HajjPotentialQuestionRules {
  id: string;
  slug: string;
  name: string;
  maxPersons: number;
}

export interface HajjPotentialListRow {
  id: string;
  status: HajjPotentialStatus;
  /** Empty when no name was typed yet. */
  name: string;
  email: string;
  phone: string;
  filled: number;
  needed: number;
  hasPhoto: boolean;
  hasPassportCopy: boolean;
  commentCount: number;
  createdAt: string;
  lastActivityAt: string;
}

export type HajjPotentialCounts = Record<HajjPotentialTab, number>;

export interface HajjPotentialListResult {
  seasons: HajjDashboardSeason[];
  season: HajjDashboardSeason | null;
  rows: HajjPotentialListRow[];
  total: number;
  counts: HajjPotentialCounts;
  /** 1-based. */
  page: number;
  pageSize: number;
}

export interface HajjPotentialComment {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface HajjPotentialDetail {
  id: string;
  status: HajjPotentialStatus;
  season: HajjPotentialSeason;
  /** What the customer typed. */
  typed: HajjPotentialFields;
  /** What the organiser changed; it wins over `typed`. */
  corrections: HajjPotentialFields;
  hasPhoto: boolean;
  hasPassportCopy: boolean;
  createdAt: string;
  lastActivityAt: string;
  customerUpdatedAt: string | null;
  comments: HajjPotentialComment[];
}
