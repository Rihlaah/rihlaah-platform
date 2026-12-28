// Card #819: the app a login belongs to, as public.login_account_pages() answers it. Only logins
// of another app than Rihlaah are described by this: for a Rihlaah login nothing changes.

export interface AppOfLogin {
  appId: string;
  appName: string;
  /** Prefix of the account pages; null: no link and no mail, never the Rihlaah pages. */
  accountPagesUrl: string | null;
  androidStoreUrl: string | null;
  iosStoreUrl: string | null;
  linkScheme: string | null;
  apiHost: string | null;
}
