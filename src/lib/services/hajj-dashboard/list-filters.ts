// Cards #770, #830 and #764: what the list shows. The page URL, the list API and the export use the
// same parameter, so the three always show the same registrations.

/** How far the details (step 2) are; a registration without a reported package has none. */
export const HAJJ_DETAILS_STATES = ['not_requested', 'requested', 'submitted', 'complete'] as const;

export type HajjDetailsState = (typeof HAJJ_DETAILS_STATES)[number];

/** The tabs above the list, in their order. The database knows the same names. */
export const HAJJ_LIST_TABS = [
  'active',
  'all',
  'new',
  'waiting',
  'package_bought',
  'ready',
  'converted',
  'no_package',
  'cancelled',
] as const;

export type HajjListTab = (typeof HAJJ_LIST_TABS)[number];

/** Who still has to be asked for the package or for the details; not a tab. */
export type HajjAskView = 'ask_package' | 'ask_details';

export type HajjListView = HajjListTab | HajjAskView;

const ASK_VIEWS: readonly HajjAskView[] = ['ask_package', 'ask_details'];

export const DEFAULT_LIST_VIEW: HajjListTab = 'active';

export interface HajjListFilter {
  view: HajjListView;
}

export function parseDetailsState(value: unknown): HajjDetailsState | null {
  return HAJJ_DETAILS_STATES.find((state) => state === value) ?? null;
}

export function parseListView(value: unknown): HajjListView | null {
  return [...HAJJ_LIST_TABS, ...ASK_VIEWS].find((view) => view === value) ?? null;
}

export function readListFilter(params: URLSearchParams): HajjListFilter {
  return { view: parseListView(params.get('status')) ?? DEFAULT_LIST_VIEW };
}

export function writeListFilter(params: URLSearchParams, filter: Partial<HajjListFilter>): void {
  if (filter.view && filter.view !== DEFAULT_LIST_VIEW) {
    params.set('status', filter.view);
  }
}
