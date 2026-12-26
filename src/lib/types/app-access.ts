// Cards #825 to #827: app access of pilgrims per trip. The rule itself is in the database
// (app_access_state); these are the answers the platform shows.

/** When pilgrims of a trip get into the app; `off` is per trip only, never a default. */
/** What an organization can choose for new trips. */
export type DefaultAppAccessMode = 'after_deposit' | 'days_before';
export type AppAccessMode = DefaultAppAccessMode | 'off';

export type AppStatus = 'no_access' | 'invited' | 'activated' | 'opened';

/** Why there is no access. `mail_pending`: the access is there, the start mail is on its way. */
export type NoAccessReason =
  | 'deposit_open'
  | 'profile_open'
  | 'too_early'
  | 'off'
  | 'booking_cancelled'
  | 'ended'
  | 'switched_off'
  | 'mail_pending';

/** One pilgrim on one trip. */
export interface PilgrimAppStatus {
  tripId: string;
  pilgrimId: string;
  /** The account in this company; null while there is none. */
  userId: string | null;
  status: AppStatus;
  reason: NoAccessReason | null;
  /** Only with `too_early`. */
  accessFrom: string | null;
  invitedAt: string | null;
  openedAt: string | null;
  /** The account holder, for a pilgrim without an account of their own. */
  viaName: string | null;
}

/** What a setting would do to a trip, before it is saved. */
export interface AppAccessPreview {
  /** Accounts that get a start mail. */
  mailAccounts: number;
  losingPilgrims: number;
  /** Had access before and get it back, without a mail. */
  regainingPilgrims: number;
}
