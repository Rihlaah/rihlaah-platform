/**
 * Central query-key factory for TanStack Query.
 *
 * Key design:
 * - Entity-first, hierarchical: invalidating an entity root (e.g. `['trips']`)
 *   invalidates every list, detail, and sub-resource under it.
 * - Multi-tenant: org-scoped keys embed the organization id so an org switch
 *   never serves another organization's cache.
 * - List keys embed their filters so search/pagination each get their own
 *   cache entry (use `placeholderData: keepPreviousData` for pagination).
 *
 * Mutations must invalidate at entity-root granularity per the map in
 * `src/hooks/queries/README.md` — correctness over surgical precision.
 */

/** Stale-time tiers (ms). Pick per query; `standard` is the provider default. */
export const staleTimes = {
  /** 5 minutes. Login/org-switch invalidates explicitly; safe to keep long. */
  session: 300_000,
  /** 5 minutes. Admin-edited reference data: plans, limits, settings, branding. */
  static: 300_000,
  /** User-edited entities; mutations invalidate these anyway. */
  standard: 60_000,
  /**
   * Data also written server-side (public booking flow, webhooks, cron,
   * edge functions) — client mutations cannot invalidate those writes, so
   * freshness must be time-based. Combine with `refetchOnMount: 'always'`.
   */
  volatile: 30_000,
} as const;

type Filters = Record<string, unknown>;

export const queryKeys = {
  session: {
    root: ['session'] as const,
    user: (organizationId: string | null) => ['session', 'user', organizationId] as const,
    organizations: (authUserId: string) => ['session', 'organizations', authUserId] as const,
  },

  trips: {
    root: ['trips'] as const,
    list: (organizationId: string) => ['trips', organizationId, 'list'] as const,
    activeCount: (organizationId: string) => ['trips', organizationId, 'count-active'] as const,
    copyable: (organizationId: string) => ['trips', organizationId, 'copyable'] as const,
    detail: (tripId: string) => ['trips', 'detail', tripId] as const,
    schedule: (tripId: string) => ['trips', 'detail', tripId, 'schedule'] as const,
    occupancy: (tripId: string) => ['trips', 'detail', tripId, 'occupancy'] as const,
    medicalNeeds: (tripId: string) => ['trips', 'detail', tripId, 'medical-needs'] as const,
    extras: (tripId: string) => ['trips', 'detail', tripId, 'extras'] as const,
    appStatuses: (tripId: string) => ['trips', 'detail', tripId, 'app-statuses'] as const,
  },

  groups: {
    root: ['groups'] as const,
    byTrip: (tripId: string) => ['groups', tripId] as const,
    detail: (groupId: string) => ['groups', 'detail', groupId] as const,
  },

  rooms: {
    // Umbrella for room_type_counts + room_availability + room_assignments
    // + unassigned reasons: they change together, so they invalidate together.
    root: ['rooms'] as const,
    byAccommodation: (accommodationId: string) => ['rooms', accommodationId] as const,
  },

  pilgrims: {
    root: ['pilgrims'] as const,
    list: (organizationId: string, filters?: Filters) =>
      ['pilgrims', organizationId, 'list', filters ?? {}] as const,
    detail: (pilgrimId: string) => ['pilgrims', 'detail', pilgrimId] as const,
    notes: (pilgrimId: string) => ['pilgrims', 'detail', pilgrimId, 'notes'] as const,
    documents: (pilgrimId: string) => ['pilgrims', 'detail', pilgrimId, 'documents'] as const,
    relationships: (pilgrimId: string) =>
      ['pilgrims', 'detail', pilgrimId, 'relationships'] as const,
    trips: (pilgrimId: string) => ['pilgrims', 'detail', pilgrimId, 'trips'] as const,
    bookings: (pilgrimId: string) => ['pilgrims', 'detail', pilgrimId, 'bookings'] as const,
  },

  guides: {
    root: ['guides'] as const,
    list: (organizationId: string) => ['guides', organizationId, 'list'] as const,
    options: (organizationId: string) => ['guides', organizationId, 'options'] as const,
    detail: (guideId: string) => ['guides', 'detail', guideId] as const,
    documents: (guideId: string) => ['guides', 'detail', guideId, 'documents'] as const,
    trips: (guideId: string) => ['guides', 'detail', guideId, 'trips'] as const,
  },

  bookings: {
    root: ['bookings'] as const,
    list: (organizationId: string, filters?: Filters) =>
      ['bookings', organizationId, 'list', filters ?? {}] as const,
    detail: (bookingId: string) => ['bookings', 'detail', bookingId] as const,
    notes: (bookingId: string) => ['bookings', 'detail', bookingId, 'notes'] as const,
    invoices: (bookingId: string) => ['bookings', 'detail', bookingId, 'invoices'] as const,
    payments: (bookingId: string) => ['bookings', 'detail', bookingId, 'payments'] as const,
    extras: (bookingId: string) => ['bookings', 'detail', bookingId, 'extras'] as const,
    linkable: (bookingId: string, query: string) =>
      ['bookings', 'detail', bookingId, 'linkable', query] as const,
  },

  organizations: {
    root: ['organizations'] as const,
    detail: (organizationId: string) => ['organizations', 'detail', organizationId] as const,
    ownApp: (organizationId: string) => ['organizations', 'own-app', organizationId] as const,
  },

  organizers: {
    root: ['organizers'] as const,
    byOrganization: (organizationId: string) => ['organizers', organizationId] as const,
    detail: (organizerId: string) => ['organizers', 'detail', organizerId] as const,
  },

  subscriptions: {
    root: ['subscriptions'] as const,
    byOrganization: (organizationId: string) =>
      ['subscriptions', 'organization', organizationId] as const,
  },

  plans: {
    root: ['plans'] as const,
    detail: (planId: string) => ['plans', 'detail', planId] as const,
    limits: (organizationId: string) => ['plans', 'limits', organizationId] as const,
  },

  alerts: {
    root: ['alerts'] as const,
    list: (organizationId: string, filters?: Filters) =>
      ['alerts', organizationId, filters ?? {}] as const,
  },

  feedback: {
    root: ['feedback'] as const,
    list: (organizationId: string, filters?: Filters) =>
      ['feedback', organizationId, 'list', filters ?? {}] as const,
    detail: (submissionId: string) => ['feedback', 'detail', submissionId] as const,
  },

  discountCodes: {
    root: ['discount-codes'] as const,
    list: (organizationId: string) => ['discount-codes', organizationId] as const,
  },

  stats: {
    root: ['stats'] as const,
    organizer: (organizationId: string, filters?: Filters) =>
      ['stats', 'organizer', organizationId, filters ?? {}] as const,
    bookingAnalytics: (organizationId: string, filters?: Filters) =>
      ['stats', 'booking-analytics', organizationId, filters ?? {}] as const,
  },

  settings: {
    root: ['settings'] as const,
    trip: (organizationId: string) => ['settings', 'trip', organizationId] as const,
    newTrip: (organizationId: string) => ['settings', 'trip', organizationId, 'new-trip'] as const,
    orgBooking: (organizationId: string) => ['settings', 'org-booking', organizationId] as const,
  },

  airports: {
    root: ['airports'] as const,
    active: () => ['airports', 'active'] as const,
  },

  airlines: {
    root: ['airlines'] as const,
    active: () => ['airlines', 'active'] as const,
  },

  cities: {
    root: ['cities'] as const,
    active: () => ['cities', 'active'] as const,
  },

  accommodations: {
    root: ['accommodations'] as const,
    active: () => ['accommodations', 'active'] as const,
  },

  visaBoard: {
    root: ['visaBoard'] as const,
    byOrganization: (organizationId: string) => ['visaBoard', organizationId] as const,
    byPilgrim: (pilgrimId: string) => ['visaBoard', 'pilgrim', pilgrimId] as const,
  },

  pilgrimVisas: {
    root: ['pilgrimVisas'] as const,
    byPilgrim: (pilgrimId: string) => ['pilgrimVisas', pilgrimId] as const,
  },

  hajjDashboard: {
    root: ['hajjDashboard'] as const,
    list: (organizationId: string, filters?: Filters) =>
      ['hajjDashboard', organizationId, 'list', filters ?? {}] as const,
    detail: (organizationId: string, registrationId: string) =>
      ['hajjDashboard', organizationId, 'detail', registrationId] as const,
    traveller: (tripId: string, pilgrimId: string) =>
      ['hajjDashboard', 'traveller', tripId, pilgrimId] as const,
    tripConversions: (tripId: string) => ['hajjDashboard', 'tripConversions', tripId] as const,

    // Card #687, the analytics of one season and period.
    analytics: (organizationId: string, filters?: Filters) =>
      ['hajjDashboard', organizationId, 'analytics', filters ?? {}] as const,

    // Card #860, the potentials of the organisation and one of them.
    potentials: (organizationId: string) =>
      ['hajjDashboard', organizationId, 'potentials'] as const,
    potentialList: (organizationId: string, filters?: Filters) =>
      ['hajjDashboard', organizationId, 'potentials', filters ?? {}] as const,
    potentialDetail: (organizationId: string, potentialId: string) =>
      ['hajjDashboard', organizationId, 'potential', potentialId] as const,

    // Card #683, season management of the organisation.
    seasonList: (organizationId: string) =>
      ['hajjDashboard', organizationId, 'seasons', 'list'] as const,
    seasonDetail: (organizationId: string, seasonId: string) =>
      ['hajjDashboard', organizationId, 'seasons', 'detail', seasonId] as const,

    // Card #765, the packages of one season.
    packageList: (organizationId: string, seasonId: string) =>
      ['hajjDashboard', organizationId, 'seasons', 'packages', seasonId] as const,
    packageOverview: (organizationId: string, seasonId: string, packageId: string) =>
      ['hajjDashboard', organizationId, 'seasons', 'overview', seasonId, packageId] as const,
  },

  // Card #756: whether Rihlaah hosts public booking and Hajj pages for the organization.
  publicPages: {
    byOrganization: (organizationId: string) => ['publicPages', organizationId] as const,
  },

  weather: {
    root: ['weather'] as const,
    byLocation: (location: string) => ['weather', location] as const,
  },
} as const;
