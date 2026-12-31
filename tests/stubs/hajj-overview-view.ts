import type {
  HajjOverviewFlight,
  HajjOverviewPackage,
  HajjOverviewStay,
  HajjPackagesOverview,
} from '@/lib/types/hajj-packages-overview';

// Packages 103 and 201 of the Celebrity Hajj price list, as the public view carries them.

function stay(city: string, hotelName: string, from: string, to: string): HajjOverviewStay {
  return {
    city,
    hotelName,
    stars: null,
    imageUrl: null,
    distanceToMosqueMeters: null,
    checkInDate: from,
    checkOutDate: to,
  };
}

function flight(airline: string, overrides: Partial<HajjOverviewFlight>): HajjOverviewFlight {
  return {
    airline,
    airlineIata: null,
    airlineImageUrl: null,
    flightPrice: null,
    note: null,
    outbound: null,
    return: null,
    prices: {},
    ...overrides,
  };
}

const EGYPTAIR_103 = flight('EgyptAir', {
  outbound: {
    departureCity: 'Amsterdam',
    departureIata: 'AMS',
    departureTime: '15:40',
    arrivalCity: 'Medina',
    arrivalIata: 'MED',
    arrivalTime: '04:20',
    arrivalDayOffset: 1,
  },
  return: {
    departureCity: 'Jeddah',
    departureIata: null,
    departureTime: '07:20',
    arrivalCity: 'Amsterdam',
    arrivalIata: 'AMS',
    arrivalTime: null,
    arrivalDayOffset: 0,
  },
  prices: { '4-persoons': 49096.87, '3-persoons': 55980.24, '2-persoons': 63168.3 },
});

export const PACKAGE_103: HajjOverviewPackage = {
  id: 'p-103',
  name: 'Pakket 103',
  category: 'Luxe',
  startDate: '2027-05-07',
  endDate: '2027-05-21',
  stays: [
    stay('Medina', 'Millennium Al Aqeeq Hotel', '2027-05-07', '2027-05-10'),
    stay('Mekka', 'Anjum Hotel Makkah', '2027-05-10', '2027-05-21'),
  ],
  flights: [EGYPTAIR_103],
};

export const PACKAGE_201: HajjOverviewPackage = {
  id: 'p-201',
  name: 'Pakket 201',
  category: 'Premium',
  startDate: '2027-05-05',
  endDate: '2027-05-23',
  stays: [
    stay('Medina', 'Novotel Madinah', '2027-05-05', '2027-05-09'),
    stay('Mekka', 'Voco Makkah by IHG', '2027-05-09', '2027-05-23'),
  ],
  flights: [
    flight('Emirates', {
      flightPrice: 6208,
      note: 'Onder voorbehoud',
      prices: { '4-persoons': 37903.18, '2-persoons': 52936.62 },
    }),
    flight('EgyptAir', { flightPrice: 4803.5, prices: { '4-persoons': 36503.74 } }),
  ],
};

export const OVERVIEW: HajjPackagesOverview = {
  currency: 'SAR',
  roomTypes: ['4-persoons', '3-persoons', '2-persoons'],
  items: [PACKAGE_103, PACKAGE_201],
};
