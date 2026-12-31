import { describe, expect, it } from 'vitest';

import { overviewSectionView } from '@/lib/services/hajj-overview/overview-section-view';

import { OVERVIEW, PACKAGE_103 } from '../../../../stubs/hajj-overview-view';

// The texts of the packages overview on the public page.

const translate = (key: string, values?: Record<string, unknown>) =>
  values ? `${key}(${Object.values(values).join(',')})` : key;

function viewOf(overview = OVERVIEW, year: string | null = '2027') {
  return overviewSectionView(overview, { translate, locale: 'nl', year });
}

describe('overviewSectionView', () => {
  it('has one column per city, in the order they first appear', () => {
    const view = viewOf();

    expect(view.cities).toEqual(['Medina', 'Mekka']);
    expect(view.items[0].hotels).toEqual(['Millennium Al Aqeeq Hotel', 'Anjum Hotel Makkah']);
  });

  it('splits the word Pakket off the name and gives the category its tone', () => {
    const [first] = viewOf().items;
    const other = viewOf({
      ...OVERVIEW,
      items: [{ ...PACKAGE_103, name: 'VIP', category: 'Goud' }],
    });

    expect([first.prefix, first.label]).toEqual(['Pakket ', '103']);
    expect(first.pill).toEqual({ tone: 'luxe', text: 'Luxe' });
    expect([other.items[0].prefix, other.items[0].label]).toEqual(['', 'VIP']);
    expect(other.items[0].pill).toEqual({ tone: 'standaard', text: 'Goud' });
  });

  it('writes the dates without the year of the title', () => {
    const [first] = viewOf().items;

    expect(first.period).toBe('7–21 mei');
    expect(first.stays[0]).toEqual({
      city: 'Medina',
      hotel: 'Millennium Al Aqeeq Hotel',
      dates: '7–10 mei',
    });
    expect(viewOf(OVERVIEW, null).items[0].period).toBe('7–21 mei 2027');
  });

  it('shows the lowest price per room type, "from" when the airlines differ', () => {
    const [first, second] = viewOf().items;

    expect(first.prices[0]).toEqual({
      room: '4-persoons',
      roomName: 'rooms.quad.short',
      text: '49.096,87',
      value: 49096.87,
      from: false,
    });
    expect(second.prices[0]).toMatchObject({ text: '36.503,74', from: true });
    expect(second.prices[1]).toMatchObject({ text: null, value: null, from: false });
  });

  it('gives one price column per airline, with the flight price, when there are several', () => {
    const [first, second] = viewOf().items;

    expect(first.columns).toEqual([{ heading: 'price', flightPrice: null }]);
    expect(second.columns).toEqual([
      { heading: 'airlinePrice(Emirates)', flightPrice: 'flightPrice(6.208)' },
      { heading: 'airlinePrice(EgyptAir)', flightPrice: 'flightPrice(4.803,50)' },
    ]);
    expect(second.rows[2]).toEqual({
      room: '2-persoons',
      label: 'rooms.double.long',
      cells: ['52.936,62', null],
    });
  });

  it('writes each way of a flight, with the day of arrival', () => {
    const [first, second] = viewOf().items;

    expect(first.times[0].legs).toEqual([
      { label: 'outbound', from: 'AMS 15:40', to: 'MED 04:20', plus: '+1' },
      { label: 'return', from: 'Jeddah 07:20', to: 'AMS', plus: null },
    ]);
    expect(second.times[0]).toEqual({ airline: 'Emirates', note: 'Onder voorbehoud', legs: [] });
  });

  it('shows a dash for what a package does not have', () => {
    const bare = { ...PACKAGE_103, startDate: null, endDate: null, category: null, flights: [] };
    const hotelsElsewhere = { ...PACKAGE_103, id: 'x', stays: [] };
    const view = viewOf({ ...OVERVIEW, items: [bare, hotelsElsewhere] });

    expect(view.items[0]).toMatchObject({ period: '–', pill: null, airlines: [], times: [] });
    expect(view.items[1].hotels).toEqual([]);
    expect(viewOf({ ...OVERVIEW, items: [PACKAGE_103, hotelsElsewhere] }).items[1].hotels).toEqual([
      '–',
      '–',
    ]);
  });
});
