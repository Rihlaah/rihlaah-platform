// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { ORG_ID, segment, siteRequest, siteTables } from './site-fixtures';

// Card #756: GET /trips and GET /trips/{tripSlug} read only the key's
// organization, only open trips, and answer explicit public fields.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  findOpenTripRows: vi.fn(),
  findMinPricePerTrip: vi.fn(),
  findTripBySlug: vi.fn(),
  findTripSettings: vi.fn(),
  findOrganizationBookingSettings: vi.fn(),
  findAccommodations: vi.fn(),
  findOfferedRoomTypes: vi.fn(),
  findItinerary: vi.fn(),
  findFlightsPerTrip: vi.fn(),
  fetchProcessorMethodSettings: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/repositories/sites/site-trip-repository', () => ({
  findOpenTripRows: mocks.findOpenTripRows,
  findMinPricePerTrip: mocks.findMinPricePerTrip,
  findTripBySlug: mocks.findTripBySlug,
  findTripSettings: mocks.findTripSettings,
  findOrganizationBookingSettings: mocks.findOrganizationBookingSettings,
  findAccommodations: mocks.findAccommodations,
  findOfferedRoomTypes: mocks.findOfferedRoomTypes,
}));
vi.mock('@/lib/repositories/sites/site-itinerary-repository', () => ({
  findItinerary: mocks.findItinerary,
  findFlightsPerTrip: mocks.findFlightsPerTrip,
}));
vi.mock('@/lib/services/payments/fetch-processor-method-settings', () => ({
  fetchProcessorMethodSettings: mocks.fetchProcessorMethodSettings,
}));

const { GET: listTrips } = await import('@/app/api/sites/v1/trips/route');
const { GET: getTrip } = await import('@/app/api/sites/v1/trips/[tripSlug]/route');

const FUTURE = '2099-03-01';
const FUTURE_END = '2099-03-15';

function openSettings(overrides: Record<string, unknown> = {}) {
  return {
    modal_config_override: null,
    longinfo_override: '<p>{{reisnaam}} info</p>',
    faq: [{ vraag: 'Visum?', antwoord: '<b>Ja</b>' }],
    persons_config_override: null,
    deposit_enabled: true,
    deposit_percentage: 25,
    roomtypes_config_override: null,
    extras_config_override: [
      {
        code: 'visa',
        name: 'Visum',
        unit_price: 150.5,
        price_type: 'per_person',
        secret: 'x',
        image_url: 'https://cdn.example/visa.jpg',
        text_field_1: 'Regel een',
        text_field_2: '',
        category: 'Documenten',
      },
      { code: 'old', name: 'Oud', unit_price: 10, is_active: false },
    ],
    payment_providers: { ideal: true, cash: true },
    enable_booking_url: true,
    trip_is_bookable: true,
    is_sold_out: false,
    ...overrides,
  };
}

const TRIP = {
  id: 'trip-1',
  slug: 'umrah-maart',
  trip_name: 'Umrah maart',
  trip_code: 'INTERNAL-CODE',
  start_date: FUTURE,
  end_date: FUTURE_END,
  description: 'Twee weken',
};

beforeEach(() => {
  mocks.db = createFakeDb(siteTables());
  for (const mock of Object.values(mocks)) {
    if (typeof mock === 'function' && 'mockReset' in mock) {
      mock.mockReset();
    }
  }
  mocks.findMinPricePerTrip.mockResolvedValue(new Map([['trip-1', 1299.99]]));
  mocks.findTripBySlug.mockResolvedValue(TRIP);
  mocks.findTripSettings.mockResolvedValue(openSettings());
  mocks.findOrganizationBookingSettings.mockResolvedValue(null);
  mocks.findFlightsPerTrip.mockResolvedValue(new Map());
  mocks.findAccommodations.mockResolvedValue([
    {
      id: 'acc-1',
      city: 'Makkah',
      hotel_name: 'Hotel',
      check_in_date: FUTURE,
      check_out_date: FUTURE_END,
      check_in_time: null,
      check_out_time: null,
      time_zone: 'Asia/Riyadh',
    },
  ]);
  mocks.findOfferedRoomTypes.mockResolvedValue([
    {
      id: '55555555-5555-4555-8555-555555555555',
      accommodation_id: 'acc-1',
      room_type: 'Double',
      price_per_person: 1499,
      is_bookable: true,
      places: 2,
      price_label: null,
      description_1: 'Ruim',
      description_2: null,
      description_3: null,
    },
  ]);
  mocks.findItinerary.mockResolvedValue({
    flights: [
      {
        flight_type: 'heen',
        leg_order: 1,
        connection_type: 'direct',
        airline: 'Saudia',
        flight_number: 'SV 1',
        departure_date: FUTURE,
        departure_time: '10:00:00',
        departure_time_zone: 'Europe/Amsterdam',
        departure_airport: 'AMS',
        arrival_time: '18:00:00',
        arrival_time_zone: 'Asia/Riyadh',
        arrival_airport: 'JED',
        departure_airport_ref: { city: 'Amsterdam', iata_code: 'AMS' },
        arrival_airport_ref: { city: 'Jeddah', iata_code: 'JED' },
        airline_ref: { iata_code: 'SV', image_url: 'https://cdn.test/sv.png' },
      },
    ],
    transport: [],
    activities: [
      {
        name: 'Umrah',
        description: null,
        activity_type: null,
        date: FUTURE,
        time: null,
        time_zone: null,
      },
    ],
  });
  mocks.fetchProcessorMethodSettings.mockResolvedValue({
    payment_processor: 'mollie',
    mollie_profile_id: 'pfl_1',
    mollie_can_receive_payments: true,
    mollie_methods: { ideal: 'activated' },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function openTrip(idOverrides: Record<string, unknown>, modalConfigOverride: unknown) {
  return {
    ...TRIP,
    ...idOverrides,
    trip_booking_settings: {
      enable_booking_url: true,
      trip_is_bookable: true,
      is_sold_out: false,
      modal_config_override: modalConfigOverride,
    },
  };
}

function outboundLeg() {
  return {
    flight_type: 'heen',
    leg_order: 1,
    connection_type: 'direct',
    airline: 'Saudia',
    departure_date: FUTURE,
    departure_airport_ref: { city: 'Amsterdam', iata_code: 'AMS' },
    arrival_airport_ref: { city: 'Jeddah', iata_code: 'JED' },
    airline_ref: { iata_code: 'SV', image_url: 'https://cdn.test/sv.png' },
  };
}

describe('GET /api/sites/v1/trips', () => {
  it('lists the open trips with a slug of the key organization only', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      {
        ...TRIP,
        trip_booking_settings: {
          enable_booking_url: true,
          trip_is_bookable: true,
          is_sold_out: true,
        },
      },
      {
        ...TRIP,
        id: 'no-slug',
        slug: null,
        trip_booking_settings: {
          enable_booking_url: true,
          trip_is_bookable: true,
          is_sold_out: false,
        },
      },
      {
        ...TRIP,
        id: 'departed',
        start_date: '2001-01-01',
        trip_booking_settings: {
          enable_booking_url: true,
          trip_is_bookable: true,
          is_sold_out: false,
        },
      },
    ]);

    const response = await listTrips(siteRequest('/trips'), segment({}));

    expect(mocks.findOpenTripRows).toHaveBeenCalledWith(ORG_ID, {
      includePast: false,
      includeClosed: false,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      trips: [
        {
          id: 'trip-1',
          slug: 'umrah-maart',
          name: 'Umrah maart',
          start_date: FUTURE,
          end_date: FUTURE_END,
          duration_days: 15,
          description: 'Twee weken',
          cover_image_urls: [],
          cover_image_url: null,
          gallery_image_urls: [],
          video_url: null,
          from_price_cents: 129999,
          is_sold_out: true,
          booking_open: true,
          has_departed: false,
          promotion_label: null,
          texts: [],
          flights: { outbound: null, return: null },
        },
      ],
    });
  });

  describe('with include_past / include_closed', () => {
    const switches = (enable: boolean, bookable: boolean) => ({
      enable_booking_url: enable,
      trip_is_bookable: bookable,
      is_sold_out: false,
    });
    const rows = () => [
      { ...TRIP, id: 'open', slug: 'open', trip_booking_settings: switches(true, true) },
      {
        ...TRIP,
        id: 'past',
        slug: 'past',
        start_date: '2001-01-01',
        end_date: '2001-01-10',
        trip_booking_settings: switches(true, true),
      },
      { ...TRIP, id: 'closed', slug: 'closed', trip_booking_settings: switches(true, false) },
      {
        ...TRIP,
        id: 'past-closed',
        slug: 'past-closed',
        start_date: '2001-02-01',
        end_date: '2001-02-10',
        trip_booking_settings: switches(false, false),
      },
    ];
    const slugsOf = async (path: string) => {
      const response = await listTrips(siteRequest(path), segment({}));
      expect(response.status).toBe(200);
      return ((await response.json()) as { trips: { slug: string }[] }).trips.map((t) => t.slug);
    };

    it('lists only the open trips that have not departed without the parameters, ignoring unknown ones', async () => {
      mocks.findOpenTripRows.mockResolvedValue(rows());

      expect(await slugsOf('/trips?utm_source=x')).toEqual(['open']);
    });

    it('adds the departed trips with include_past=true and marks them', async () => {
      mocks.findOpenTripRows.mockResolvedValue(rows());

      expect(await slugsOf('/trips?include_past=true')).toEqual(['open', 'past']);
      expect(mocks.findOpenTripRows).toHaveBeenCalledWith(ORG_ID, {
        includePast: true,
        includeClosed: false,
      });
      const response = await listTrips(siteRequest('/trips?include_past=true'), segment({}));
      const trips = ((await response.json()) as { trips: Record<string, unknown>[] }).trips;
      expect(trips.map((t) => [t.slug, t.has_departed, t.booking_open])).toEqual([
        ['open', false, true],
        ['past', true, false],
      ]);
    });

    it('lists a departed trip whose bookable switch backend #579 turned off (UC-PLAT-875)', async () => {
      mocks.findOpenTripRows.mockResolvedValue([
        ...rows(),
        {
          ...TRIP,
          id: 'departed',
          slug: 'departed',
          start_date: '2001-03-01',
          end_date: '2001-03-10',
          trip_booking_settings: switches(true, false),
        },
      ]);

      expect(await slugsOf('/trips?include_past=true')).toEqual(['open', 'past', 'departed']);
      expect(await slugsOf('/trips')).toEqual(['open']);
      const response = await listTrips(siteRequest('/trips?include_past=true'), segment({}));
      const trips = ((await response.json()) as { trips: Record<string, unknown>[] }).trips;
      expect(trips.find((t) => t.slug === 'departed')).toMatchObject({
        has_departed: true,
        booking_open: false,
      });
    });

    it('adds the trips that are not bookable with include_closed=true and marks them', async () => {
      mocks.findOpenTripRows.mockResolvedValue(rows());

      expect(await slugsOf('/trips?include_closed=true')).toEqual(['open', 'closed']);
      const response = await listTrips(siteRequest('/trips?include_closed=true'), segment({}));
      const trips = ((await response.json()) as { trips: Record<string, unknown>[] }).trips;
      expect(trips.map((t) => [t.slug, t.booking_open])).toEqual([
        ['open', true],
        ['closed', false],
      ]);
    });

    it('lists every trip with a slug when both are true', async () => {
      mocks.findOpenTripRows.mockResolvedValue(rows());

      expect(await slugsOf('/trips?include_past=true&include_closed=true')).toEqual([
        'open',
        'past',
        'closed',
        'past-closed',
      ]);
    });

    it('answers 400 VALIDATION_FAILED for a value other than true or false', async () => {
      const response = await listTrips(siteRequest('/trips?include_past=yes'), segment({}));

      expect(response.status).toBe(400);
      expect(mocks.findOpenTripRows).not.toHaveBeenCalled();
    });
  });

  it('adds the promotion label and the flight summaries to every trip', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      openTrip({}, { promotion_label: 'Vroegboekkorting' }),
      openTrip({ id: 'trip-2', slug: 'trip-2' }, null),
      openTrip({ id: 'trip-3', slug: 'trip-3' }, { promotion_label: ' ' }),
    ]);
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: { promotion_label: 'Organisatie actie' },
    });
    mocks.findFlightsPerTrip.mockResolvedValue(
      new Map([['trip-1', [outboundLeg(), { ...outboundLeg(), flight_type: 'terug' }]]]),
    );

    const body = await (await listTrips(siteRequest('/trips'), segment({}))).json();

    expect(mocks.findFlightsPerTrip).toHaveBeenCalledWith(['trip-1', 'trip-2', 'trip-3']);
    expect(
      body.trips.map((trip: { promotion_label: string | null }) => trip.promotion_label),
    ).toEqual(['Vroegboekkorting', 'Organisatie actie', null]);
    expect(body.trips[0].flights.outbound).toMatchObject({
      departure_city: 'Amsterdam',
      airline_iata: 'SV',
      airline_image_url: 'https://cdn.test/sv.png',
      connection_type: 'direct',
    });
    expect(body.trips[0].flights.return).not.toBeNull();
    expect(body.trips[1].flights).toEqual({ outbound: null, return: null });
  });

  it('gives each trip its cover photos from its own override, else from the organisation', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      openTrip(
        { id: 'own', slug: 'own' },
        { header_image_urls: ['a.jpg', 'b.jpg'], header_image_url: 'a.jpg' },
      ),
      openTrip({ id: 'old', slug: 'old' }, { header_image_url: 'old.jpg' }),
      openTrip({ id: 'inherits', slug: 'inherits' }, null),
      openTrip({ id: 'empty', slug: 'empty' }, {}),
    ]);
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: { header_image_urls: ['org-1.jpg', 'org-2.jpg'] },
    });

    const { trips } = await (await listTrips(siteRequest('/trips'), segment({}))).json();

    expect(
      trips.map((trip: { slug: string; cover_image_urls: string[]; cover_image_url: string }) => [
        trip.slug,
        trip.cover_image_urls,
        trip.cover_image_url,
      ]),
    ).toEqual([
      ['own', ['a.jpg', 'b.jpg'], 'a.jpg'],
      ['old', ['old.jpg'], 'old.jpg'],
      ['inherits', ['org-1.jpg', 'org-2.jpg'], 'org-1.jpg'],
      ['empty', [], null],
    ]);
  });

  it('gives each trip its gallery photos from its own override, else from the organisation', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      openTrip({ id: 'own', slug: 'own' }, { gallery_image_urls: ['g1.jpg', '', 'g2.jpg'] }),
      openTrip({ id: 'inherits', slug: 'inherits' }, null),
      openTrip({ id: 'empty', slug: 'empty' }, {}),
    ]);
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: { gallery_image_urls: ['org-g.jpg'] },
    });

    const { trips } = await (await listTrips(siteRequest('/trips'), segment({}))).json();

    expect(
      trips.map((trip: { slug: string; gallery_image_urls: string[] }) => [
        trip.slug,
        trip.gallery_image_urls,
      ]),
    ).toEqual([
      ['own', ['g1.jpg', 'g2.jpg']],
      ['inherits', ['org-g.jpg']],
      ['empty', []],
    ]);
  });

  it('gives each trip its own video link, else the one of the organisation, normalised', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      openTrip({ id: 'own', slug: 'own' }, { video_url: 'https://youtu.be/dQw4w9WgXcQ?si=x' }),
      openTrip({ id: 'inherits', slug: 'inherits' }, null),
      openTrip({ id: 'broken', slug: 'broken' }, { video_url: 'javascript:alert(1)' }),
      openTrip({ id: 'empty', slug: 'empty' }, { video_url: '' }),
    ]);
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: { video_url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA' },
    });

    const { trips } = await (await listTrips(siteRequest('/trips'), segment({}))).json();

    expect(
      trips.map((trip: { slug: string; video_url: string | null }) => [trip.slug, trip.video_url]),
    ).toEqual([
      ['own', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
      ['inherits', 'https://www.youtube.com/watch?v=AAAAAAAAAAA'],
      ['broken', null],
      ['empty', null],
    ]);
  });

  it('gives each trip its labelled texts: the organisation defaults merged per label', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      openTrip(
        { id: 'own', slug: 'own' },
        { text_items: [{ label: 'periode', value: 'December' }] },
      ),
      openTrip({ id: 'inherits', slug: 'inherits' }, null),
    ]);
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: {
        text_items: [
          { label: 'Periode', value: 'Org' },
          { label: 'Beoordeling', value: '700+' },
        ],
      },
    });

    const { trips } = await (await listTrips(siteRequest('/trips'), segment({}))).json();

    expect(trips.map((trip: { slug: string; texts: unknown }) => [trip.slug, trip.texts])).toEqual([
      [
        'own',
        [
          { label: 'Periode', value: 'December' },
          { label: 'Beoordeling', value: '700+' },
        ],
      ],
      [
        'inherits',
        [
          { label: 'Periode', value: 'Org' },
          { label: 'Beoordeling', value: '700+' },
        ],
      ],
    ]);
  });

  it('answers no cover photos when neither the trip nor the organisation has any', async () => {
    mocks.findOpenTripRows.mockResolvedValue([openTrip({}, null)]);

    const { trips } = await (await listTrips(siteRequest('/trips'), segment({}))).json();

    expect(trips[0].cover_image_urls).toEqual([]);
    expect(trips[0].cover_image_url).toBeNull();
  });

  it('reads the organisation once for the whole list, not once per trip', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      openTrip({ id: 'one', slug: 'one' }, null),
      openTrip({ id: 'two', slug: 'two' }, null),
      openTrip({ id: 'three', slug: 'three' }, null),
    ]);

    await listTrips(siteRequest('/trips'), segment({}));

    expect(mocks.findOrganizationBookingSettings).toHaveBeenCalledTimes(1);
    expect(mocks.findOrganizationBookingSettings).toHaveBeenCalledWith(ORG_ID);
  });

  it('adds the cover photo of the trip, else of the organization', async () => {
    mocks.findOpenTripRows.mockResolvedValue([
      openTrip({}, { header_image_url: 'https://cdn.test/trip.webp' }),
      openTrip({ id: 'trip-2', slug: 'trip-2' }, null),
      openTrip({ id: 'trip-3', slug: 'trip-3' }, { header_image_url: ' ' }),
    ]);
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: { header_image_url: 'https://cdn.test/org-modal.webp' },
      branding_header_image_url: 'https://cdn.test/org-header.webp',
    });

    const body = await (await listTrips(siteRequest('/trips'), segment({}))).json();

    expect(
      body.trips.map((trip: { cover_image_url: string | null }) => trip.cover_image_url),
    ).toEqual([
      'https://cdn.test/trip.webp',
      'https://cdn.test/org-modal.webp',
      'https://cdn.test/org-header.webp',
    ]);
  });

  it('answers a database fault as 500, not as an empty list', async () => {
    const { SiteReadError } = await import('@/lib/repositories/sites/site-read-result');
    mocks.findOpenTripRows.mockRejectedValue(new SiteReadError('open trips'));

    const response = await listTrips(siteRequest('/trips'), segment({}));

    expect(response.status).toBe(500);
    expect((await response.json()).code).toBe('INTERNAL');
  });
});

describe('GET /api/sites/v1/trips/{tripSlug}', () => {
  function getDetail(slug = 'umrah-maart') {
    return getTrip(siteRequest(`/trips/${slug}`), segment({ tripSlug: slug }));
  }

  it('looks the slug up exactly within the key organization', async () => {
    await getDetail();

    expect(mocks.findTripBySlug).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      slug: 'umrah-maart',
    });
  });

  it.each([
    ['an unknown slug or another organisation', () => mocks.findTripBySlug.mockResolvedValue(null)],
    ['a trip without a settings row', () => mocks.findTripSettings.mockResolvedValue(null)],
    [
      'a trip with the booking URL off',
      () => mocks.findTripSettings.mockResolvedValue(openSettings({ enable_booking_url: false })),
    ],
    [
      'a trip that is not bookable',
      () => mocks.findTripSettings.mockResolvedValue(openSettings({ trip_is_bookable: false })),
    ],
    [
      'a departed trip',
      () => mocks.findTripBySlug.mockResolvedValue({ ...TRIP, start_date: '2001-01-01' }),
    ],
  ])('answers 404 NOT_FOUND for %s', async (_label, arrange) => {
    arrange();

    const response = await getDetail();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: 'NOT_FOUND', error: 'Not found.' });
  });

  it('answers the public trip detail in cents, without internal fields', async () => {
    const body = await (await getDetail()).json();

    expect(body.trip).toEqual({
      id: 'trip-1',
      slug: 'umrah-maart',
      name: 'Umrah maart',
      start_date: FUTURE,
      end_date: FUTURE_END,
      duration_days: 15,
      description: 'Twee weken',
      cover_image_urls: [],
      cover_image_url: null,
      texts: [],
      video_url: null,
      is_sold_out: false,
    });
    expect(body.gallery_image_urls).toEqual([]);
    expect(body.room_types).toEqual([
      {
        room_type_count_id: '55555555-5555-4555-8555-555555555555',
        name: 'Double',
        price_per_person_cents: 149900,
        places: 2,
        description_1: 'Ruim',
        description_2: null,
        description_3: null,
        image_url: null,
      },
    ]);
    expect(body.extras).toEqual([
      {
        code: 'visa',
        name: 'Visum',
        description: null,
        image_url: 'https://cdn.example/visa.jpg',
        description_1: 'Regel een',
        description_2: null,
        description_3: null,
        category: 'Documenten',
        price_type: 'per_person',
        unit_price_cents: 15050,
        max_quantity: null,
        is_default_selected: false,
      },
    ]);
    expect(body.deposit).toEqual({ enabled: true, percentage: 25 });
    expect(body.payment_methods).toEqual(['ideal', 'cash']);
    expect(body.faq).toEqual([{ question: 'Visum?', answer_html: '<b>Ja</b>', category: null }]);
    expect(body.long_info_html).toBe('<p>Umrah maart info</p>');
    expect(body.person_types.map((type: { name: string }) => type.name)).toEqual([
      'Volwassenen',
      'Kinderen',
      "Baby's",
    ]);
    expect(body.itinerary.flights[0]).toMatchObject({
      direction: 'outbound',
      arrival_city: 'Jeddah',
      airline_iata: 'SV',
      airline_image_url: 'https://cdn.test/sv.png',
    });
    expect(JSON.stringify(body)).not.toMatch(/INTERNAL-CODE|accommodation_id|secret|acc-1/);
  });

  it('answers the cover photo of the trip, else the header image of the organization', async () => {
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      branding_header_image_url: 'https://cdn.test/org-header.webp',
    });

    expect((await (await getDetail()).json()).trip.cover_image_url).toBe(
      'https://cdn.test/org-header.webp',
    );

    mocks.findTripSettings.mockResolvedValue(
      openSettings({ modal_config_override: { header_image_url: 'https://cdn.test/trip.webp' } }),
    );

    expect((await (await getDetail()).json()).trip.cover_image_url).toBe(
      'https://cdn.test/trip.webp',
    );
  });

  it('gives an extra without photo or text lines null for the new fields', async () => {
    mocks.findTripSettings.mockResolvedValue(
      openSettings({
        extras_config_override: [
          { code: 'bare', name: 'Kaal', unit_price: 5, image_url: '', text_field_1: '' },
        ],
      }),
    );

    const body = await (await getDetail()).json();

    expect(body.extras[0]).toMatchObject({
      code: 'bare',
      image_url: null,
      description_1: null,
      description_2: null,
      description_3: null,
      category: null,
    });
  });

  it('answers the cover photos and gallery photos of the trip override', async () => {
    mocks.findTripSettings.mockResolvedValue(
      openSettings({
        modal_config_override: {
          header_image_urls: ['a.jpg', 'b.jpg'],
          header_image_url: 'a.jpg',
          gallery_image_urls: ['g1.jpg', 'g2.jpg', 'g3.jpg'],
        },
      }),
    );

    const body = await (await getDetail()).json();

    expect(body.trip.cover_image_urls).toEqual(['a.jpg', 'b.jpg']);
    expect(body.trip.cover_image_url).toBe('a.jpg');
    expect(body.gallery_image_urls).toEqual(['g1.jpg', 'g2.jpg', 'g3.jpg']);
  });

  it('answers the video link of the trip override, normalised, else null', async () => {
    mocks.findTripSettings.mockResolvedValue(
      openSettings({ modal_config_override: { video_url: 'https://youtu.be/dQw4w9WgXcQ' } }),
    );
    expect((await (await getDetail()).json()).trip.video_url).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );

    mocks.findTripSettings.mockResolvedValue(
      openSettings({ modal_config_override: { video_url: 'https://evil.example/x' } }),
    );
    expect((await (await getDetail()).json()).trip.video_url).toBeNull();
  });

  it('counts a trip with only the old single cover as a list of one', async () => {
    mocks.findTripSettings.mockResolvedValue(
      openSettings({ modal_config_override: { header_image_url: 'old.jpg' } }),
    );

    const body = await (await getDetail()).json();

    expect(body.trip.cover_image_urls).toEqual(['old.jpg']);
    expect(body.trip.cover_image_url).toBe('old.jpg');
  });

  it('answers the labelled texts of the trip, merged with the organisation defaults', async () => {
    mocks.findTripSettings.mockResolvedValue(
      openSettings({
        modal_config_override: { text_items: [{ label: 'Hotel Mekka', value: 'Address' }] },
      }),
    );
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: { text_items: [{ label: 'Beoordeling', value: '700+' }] },
    });

    const body = await (await getDetail()).json();

    expect(body.trip.texts).toEqual([
      { label: 'Beoordeling', value: '700+' },
      { label: 'Hotel Mekka', value: 'Address' },
    ]);
  });

  it('answers no texts when nothing is set', async () => {
    const body = await (await getDetail()).json();

    expect(body.trip.texts).toEqual([]);
  });

  it('falls back to the organisation modal config for covers and gallery', async () => {
    mocks.findTripSettings.mockResolvedValue(openSettings({ modal_config_override: null }));
    mocks.findOrganizationBookingSettings.mockResolvedValue({
      modal_config: { header_image_urls: ['org.jpg'], gallery_image_urls: ['org-g.jpg'] },
    });

    const body = await (await getDetail()).json();

    expect(body.trip.cover_image_urls).toEqual(['org.jpg']);
    expect(body.gallery_image_urls).toEqual(['org-g.jpg']);
  });

  it('answers the group of a FAQ question, null when it has none', async () => {
    mocks.findTripSettings.mockResolvedValue(
      openSettings({
        faq: [
          {
            order: 1,
            question: 'Wie begeleidt?',
            answer: 'Een begeleider',
            category: ' Begeleiding ',
          },
          { order: 2, question: 'Visum?', answer: 'Ja' },
        ],
      }),
    );

    const body = await (await getDetail()).json();

    expect(body.faq).toEqual([
      { question: 'Wie begeleidt?', answer_html: 'Een begeleider', category: 'Begeleiding' },
      { question: 'Visum?', answer_html: 'Ja', category: null },
    ]);
  });

  it('gives a flight without an airline row airline_iata and airline_image_url null', async () => {
    const itinerary = await mocks.findItinerary('trip-1');
    mocks.findItinerary.mockResolvedValue({
      ...itinerary,
      flights: [
        { ...itinerary.flights[0], airline_ref: null },
        { ...itinerary.flights[0], airline_ref: { iata_code: null, image_url: null } },
      ],
    });

    const body = await (await getDetail()).json();

    expect(
      body.itinerary.flights.map((flight: { airline_iata: null }) => flight.airline_iata),
    ).toEqual([null, null]);
    expect(
      body.itinerary.flights.map((flight: { airline_image_url: null }) => flight.airline_image_url),
    ).toEqual([null, null]);
  });
});

describe('GET /api/sites/v1/trips/{tripSlug} with an upgrade hotel (card #802)', () => {
  it('gives the standard hotel of the stay only and asks only its rooms', async () => {
    mocks.findAccommodations.mockResolvedValue([
      { id: 'acc-1', city: 'Makkah', hotel_name: 'Hotel', upgrade_of_id: null },
      { id: 'acc-2', city: 'Makkah', hotel_name: 'Upgrade hotel', upgrade_of_id: 'acc-1' },
    ]);

    const request = siteRequest('/trips/umrah-maart');
    const response = await getTrip(request, segment({ tripSlug: 'umrah-maart' }));
    const body = await response.json();

    expect(body.accommodations).toHaveLength(1);
    expect(mocks.findOfferedRoomTypes).toHaveBeenCalledWith(['acc-1']);
  });
});

describe('GET /api/sites/v1/trips/{tripSlug} hotel nights (card #854)', () => {
  const STAY = {
    id: 'acc-1',
    city: 'Makkah',
    hotel_name: 'Hotel',
    check_in_date: '2099-03-02',
    check_out_date: '2099-03-08',
    check_in_time: '16:00:00',
    check_out_time: '12:00:00',
    time_zone: 'Asia/Riyadh',
  };

  async function stayOf(overrides: Record<string, unknown>) {
    mocks.findAccommodations.mockResolvedValue([{ ...STAY, ...overrides }]);
    const request = siteRequest('/trips/umrah-maart');
    const response = await getTrip(request, segment({ tripSlug: 'umrah-maart' }));
    expect(response.status).toBe(200);
    return (await response.json()).accommodations[0];
  }

  it('returns the first night and counts the nights from it, keeping the other fields', async () => {
    expect(await stayOf({ first_night_date: '2099-03-01' })).toEqual({
      city: 'Makkah',
      hotel_name: 'Hotel',
      check_in_date: '2099-03-02',
      first_night_date: '2099-03-01',
      check_out_date: '2099-03-08',
      nights: 7,
      check_in_time: '16:00:00',
      check_out_time: '12:00:00',
      time_zone: 'Asia/Riyadh',
    });
  });

  it.each([
    ['a stay whose first night is not set', { first_night_date: null }],
    ['a stay row without the column', {}],
  ])('returns null and counts from the arrival date for %s', async (_label, overrides) => {
    expect(await stayOf(overrides)).toMatchObject({ first_night_date: null, nights: 6 });
  });

  it.each([
    ['check-out date', { first_night_date: '2099-03-01', check_out_date: null }],
    ['first night and arrival date', { first_night_date: null, check_in_date: null }],
  ])('answers no night count for a stay without a %s', async (_label, overrides) => {
    expect(await stayOf(overrides)).toMatchObject({ nights: null });
  });
});
