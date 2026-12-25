/**
 * Card #817: a login belongs to exactly one app. The Rihlaah login is shared by
 * this platform, by admin and by every company without its own app; begeleiders
 * and pilgrims of a company with its own app have a login of that app. The
 * backend keeps `users.login_app_id` equal to the app of the row's login: NULL
 * for a Rihlaah login, the app id for an app login.
 */

/** `app_id` of provision-account for a Rihlaah login. */
export const RIHLAAH_LOGIN_APP_ID = 'rihlaah';

export interface LoginAppRow {
  /** Required: every guard must select the column. */
  login_app_id: string | null;
}

/**
 * Only the Rihlaah login works on the platform. A row of an app login never
 * counts here, whatever roles it says it has, and neither does a row whose
 * column was not selected.
 */
export function isPlatformLoginRow(row: LoginAppRow): boolean {
  return row.login_app_id === null;
}
