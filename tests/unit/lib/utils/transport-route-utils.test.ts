import { describe, expect, it } from 'vitest';

import { renamedTransportRoutes, renameHotelInRoute } from '@/lib/utils/transport-route-utils';

const OLD_HOTEL = 'Sofitel Tetouane';
const NEW_HOTEL = 'Test Hotel';
const AIRPORT = 'Jeddah - King Abdulaziz International Airport';

describe('renameHotelInRoute', () => {
  it('renames the hotel when it is the destination of a leg', () => {
    expect(renameHotelInRoute(`${AIRPORT} > ${OLD_HOTEL}`, OLD_HOTEL, NEW_HOTEL)).toBe(
      `${AIRPORT} > ${NEW_HOTEL}`,
    );
  });

  it('renames the hotel when it is the origin of a leg', () => {
    expect(renameHotelInRoute(`${OLD_HOTEL} > Station Tetouane`, OLD_HOTEL, NEW_HOTEL)).toBe(
      `${NEW_HOTEL} > Station Tetouane`,
    );
  });

  it('renames only the matching end of a route between two accommodations', () => {
    expect(renameHotelInRoute(`Hilton Mekka > ${OLD_HOTEL}`, OLD_HOTEL, NEW_HOTEL)).toBe(
      `Hilton Mekka > ${NEW_HOTEL}`,
    );
  });

  it('renames every segment that names the hotel', () => {
    expect(renameHotelInRoute(`${OLD_HOTEL} > ${OLD_HOTEL}`, OLD_HOTEL, NEW_HOTEL)).toBe(
      `${NEW_HOTEL} > ${NEW_HOTEL}`,
    );
  });

  it('leaves routes that do not mention the hotel untouched', () => {
    const route = 'Station Tetouane > Station Casablanca';
    expect(renameHotelInRoute(route, OLD_HOTEL, NEW_HOTEL)).toBe(route);
  });

  it('does not rewrite a segment that merely contains the hotel name', () => {
    const route = 'Hilton Garden Inn > Station Tetouane';
    expect(renameHotelInRoute(route, 'Hilton', NEW_HOTEL)).toBe(route);
  });

  it('keeps custom separator spacing from hand-edited routes', () => {
    expect(renameHotelInRoute(`${OLD_HOTEL}>Station Tetouane`, OLD_HOTEL, NEW_HOTEL)).toBe(
      `${NEW_HOTEL}>Station Tetouane`,
    );
  });

  it('is a no-op when either hotel name is empty or unchanged', () => {
    const route = `${AIRPORT} > ${OLD_HOTEL}`;
    expect(renameHotelInRoute(route, '', NEW_HOTEL)).toBe(route);
    expect(renameHotelInRoute(route, OLD_HOTEL, '   ')).toBe(route);
    expect(renameHotelInRoute(route, OLD_HOTEL, OLD_HOTEL)).toBe(route);
  });
});

describe('renamedTransportRoutes', () => {
  const rows = [
    { id: 'arrival', route_name: `${AIRPORT} > ${OLD_HOTEL}` },
    { id: 'departure', route_name: `${OLD_HOTEL} > Station Tetouane` },
    { id: 'train', route_name: 'Station Tetouane > Station Casablanca' },
  ];

  it('returns only the rows whose route changed, with the new text', () => {
    expect(renamedTransportRoutes(rows, [[OLD_HOTEL, NEW_HOTEL]])).toEqual([
      { id: 'arrival', route_name: `${AIRPORT} > ${NEW_HOTEL}` },
      { id: 'departure', route_name: `${NEW_HOTEL} > Station Tetouane` },
    ]);
  });

  it('returns an empty list when no route names the hotel', () => {
    expect(renamedTransportRoutes(rows, [['Hilton Mekka', NEW_HOTEL]])).toEqual([]);
  });
});
